import { createSlice, type PayloadAction, type ThunkAction, type UnknownAction } from "@reduxjs/toolkit";
import type { QueryClient } from "@tanstack/react-query";
import type { FormResult } from "@/lib/form-validation";
import { queryKeys } from "@/infrastructure/query/keys";
import { createAccount, currentUser, endSession, startSession, type User } from "@/app/session-actions";
import type { RootState } from "@/state/store";

type Thunk<T> = ThunkAction<Promise<T>, RootState, QueryClient, UnknownAction>;
type AuthState = { user: User | null; isAuthenticated: boolean; isLoading: boolean; isInitialized: boolean; error: string | null; sessionUnavailable: boolean; checkedAt: number };
const initialState: AuthState = { user: null, isAuthenticated: false, isLoading: false, isInitialized: false, error: null, sessionUnavailable: false, checkedAt: 0 };
// A missing cookie can establish a guest, but a present cookie never establishes identity.
export const initialAuthState = (sessionPending: boolean): AuthState => ({
  ...initialState, isInitialized: !sessionPending,
});

const auth = createSlice({
  name: "auth", initialState,
  reducers: {
    loading(state) { state.isLoading = true; state.error = null; },
    finish(state, { payload }: PayloadAction<{ user: User | null; error?: string; checkedAt?: number }>) {
      state.user = payload.user;
      state.isAuthenticated = payload.user !== null;
      state.isInitialized = true;
      state.isLoading = false;
      state.error = payload.error ?? null;
      state.sessionUnavailable = false;
      state.checkedAt = payload.checkedAt ?? 0;
    },
    unavailable(state, { payload }: PayloadAction<{ checkedAt: number; error: string }>) {
      state.isLoading = false;
      state.sessionUnavailable = true;
      state.checkedAt = payload.checkedAt;
      state.error = payload.error;
    },
  },
});

export const authReducer = auth.reducer;

export const selectIsAuthenticated = (state: RootState) => state.auth.isAuthenticated;
export const selectCurrentUser = (state: RootState) => state.auth.user;
export const selectAuthLoading = (state: RootState) => state.auth.isLoading;
export const selectAuthInitialized = (state: RootState) => state.auth.isInitialized;

async function withSessionLock<T>(request: () => Promise<T>): Promise<T> {
  return typeof navigator !== "undefined" && navigator.locks
    ? await navigator.locks.request("woodzy-session", { signal: AbortSignal.timeout(20_000) }, request)
    : request();
}

const visibilityTtl = 60_000;
const unavailableRetryDelay = 10_000;

export const refreshSession = (source: "manual" | "mount" | "visibility" = "manual"): Thunk<"unchanged" | "rotated" | undefined> => async (dispatch, getState, queryClient) => {
  const state = getState().auth;
  if (state.isLoading || (source === "mount" && state.isInitialized)) return;
  if (source === "visibility") {
    if (!state.isAuthenticated && !state.sessionUnavailable) return;
    const delay = state.sessionUnavailable ? unavailableRetryDelay : visibilityTtl;
    if (Date.now() - state.checkedAt < delay) return;
  }

  dispatch(auth.actions.loading());
  try {
    const result = await withSessionLock(currentUser);
    if (state.user && state.user.id !== result.user?.id) queryClient.removeQueries({ queryKey: queryKeys.account });
    dispatch(auth.actions.finish({ user: result.user, checkedAt: Date.now() }));
    if (result.rotated || (source === "manual" && result.user)) void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    if (result.user) return result.rotated ? "rotated" : "unchanged";
  } catch {
    dispatch(auth.actions.unavailable({ checkedAt: Date.now(), error: "بررسی نشست موقتاً در دسترس نیست." }));
  }
};
export const initializeAuth = () => refreshSession("mount");

export const loginUser = (phone: string, password: string): Thunk<FormResult> => async (dispatch, getState, queryClient) => {
  if (getState().auth.isLoading) return {};
  dispatch(auth.actions.loading());
  try {
    const result = await withSessionLock(() => startSession(phone, password));
    if (result.user) queryClient.removeQueries({ queryKey: queryKeys.account });
    dispatch(auth.actions.finish({ user: result.user ?? null, error: result.error, checkedAt: Date.now() }));
    return { error: result.error };
  } catch {
    dispatch(auth.actions.finish({ user: null, error: "ورود موقتاً در دسترس نیست." }));
    return { error: "ورود موقتاً در دسترس نیست." };
  }
};

export const registerUser = (form: FormData): Thunk<FormResult & { registered?: boolean }> => async (dispatch, getState) => {
  if (getState().auth.isLoading) return {};
  dispatch(auth.actions.loading());
  try {
    const result = await createAccount(form);
    dispatch(auth.actions.finish({ user: null, error: result.error }));
    return result;
  } catch {
    dispatch(auth.actions.finish({ user: null, error: "ثبت‌نام موقتاً در دسترس نیست." }));
    return { error: "ثبت‌نام موقتاً در دسترس نیست." };
  }
};

export const logoutUser = (): Thunk<boolean> => async (dispatch, getState, queryClient) => {
  if (getState().auth.isLoading) return false;
  dispatch(auth.actions.loading());
  let revoked = false;
  try { revoked = await withSessionLock(endSession); }
  catch {
    dispatch(auth.actions.finish({ user: getState().auth.user, error: "خروج در دسترس نیست. دوباره تلاش کنید." }));
    return false;
  }
  queryClient.removeQueries({ queryKey: queryKeys.account });
  dispatch(auth.actions.finish({ user: null, error: revoked ? undefined : "نشست محلی پایان یافت؛ لغو نشست در سرور تأیید نشد." }));
  return true;
};
