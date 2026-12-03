"use server";

import { djangoRequest as api } from "@/infrastructure/api/server-api";
import { apiFormError, type FormResult } from "@/lib/form-validation";
import { cookies } from "next/headers";
import { clearSession, refreshSession, revokeSession, saveSession, sessionCookie } from "@/lib/session";

export type User = { id: number; phone: string; first_name: string; last_name: string; email: string; is_staff: boolean };
const admin = () => process.env.WOODZY_APP === "admin";
const post = (path: string, body: object) => api(path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export async function currentUser(): Promise<{ user: User | null; rotated: boolean }> {
  const jar = await cookies();
  if (!jar.has(sessionCookie("access")) && !jar.has(sessionCookie("refresh"))) return { user: null, rotated: false };
  const profile = () => api("auth/me/", { headers: { Authorization: "Bearer " + jar.get(sessionCookie("access"))?.value } });
  let rotated = false;
  let response = jar.has(sessionCookie("access")) ? await profile() : null;
  if (!response || response.status === 401) {
    if (!await refreshSession()) {
      await clearSession();
      return { user: null, rotated: false };
    }
    rotated = true;
    response = await profile();
  }
  if (response.status === 401 || response.status === 403) {
    await clearSession();
    return { user: null, rotated: false };
  }
  if (!response.ok) throw new Error("Profile unavailable");
  const user: User = await response.json();
  if (admin() && user.is_staff !== true) {
    await endSession();
    return { user: null, rotated: false };
  }
  return { user, rotated };
}

export async function startSession(phone: string, password: string) {
  if (typeof phone !== "string" || typeof password !== "string" || !phone.trim() || !password || phone.length > 32 || password.length > 128) {
    return { error: "شماره موبایل و گذرواژه را بررسی کنید." };
  }
  const response = await post("auth/login/", { phone: phone.trim(), password });
  if (!response.ok) return { error: response.status === 429 ? "درخواست‌های ورود زیاد است." :
    response.status >= 500 ? "ورود موقتاً در دسترس نیست." : "شماره موبایل یا گذرواژه معتبر نیست." };
  if (!await saveSession(await response.json())) return { error: "نشست ایجاد نشد." };
  const { user } = await currentUser();
  return user ? { user } : { error: "دسترسی به این برنامه تأیید نشد." };
}

export async function createAccount(form: FormData): Promise<FormResult & { registered?: boolean }> {
  if (admin()) return { error: "ثبت حساب در پنل مدیریت مجاز نیست." };
  const password = String(form.get("password") ?? "");
  if (password !== form.get("confirmation")) return { error: "تکرار گذرواژه یکسان نیست." };
  const data = Object.fromEntries(["phone", "password", "first_name", "last_name", "email"]
    .map(key => [key, String(form.get(key) ?? "")]));
  const response = await post("auth/register/", data);
  if (response.ok) return { registered: true };
  if (response.status === 429) return { error: "درخواست‌های ثبت‌نام زیاد است." };
  if (response.status >= 500) return { error: "ثبت‌نام موقتاً در دسترس نیست." };
  const body: unknown = await response.json().catch(() => null);
  return apiFormError(response.status, body);
}

export async function endSession() {
  let revoked = true;
  try { await revokeSession(); } catch { revoked = false; }
  await clearSession();
  return revoked;
}
