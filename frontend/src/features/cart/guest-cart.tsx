"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { validateField } from "@/lib/form-validation";
import type { Field } from "@/features/operations";
import { ValidatedForm } from "@/components/validated-form";
import { useSaveCartLineMutation } from "@/features/cart/api";
import { ApiError } from "@/infrastructure/api/browser-api";
import { useAppDispatch, useAppSelector } from "@/state/provider";
import { refreshSession, selectAuthInitialized, selectIsAuthenticated } from "@/features/auth/state";
import { removeLine, setLine, type GuestLine } from "./state";

const quantityField: Field = { name: "quantity", label: "تعداد", type: "number", min: 1, max: 99, required: true };

export function AddToCart({ line, inStock }: { line: Omit<GuestLine, "quantity">; inStock: boolean }) {
  const dispatch = useAppDispatch();
  const { mutateAsync: saveCartLine } = useSaveCartLineMutation();
  const router = useRouter();
  const ready = useAppSelector(selectAuthInitialized);
  const authenticated = useAppSelector(selectIsAuthenticated);
  const cart = useAppSelector(state => state.guestCart);
  return <ValidatedForm label="افزودن به سبد خرید" disabled={!inStock || !ready || !cart.ready}
    fields={[{ ...quantityField, value: 1 }]} successClassName="store-toast"
    submit={async form => {
      const quantity = Number(form.get("quantity"));
      if (!authenticated) {
        if (!cart.lines.some(item => item.id === line.id) && cart.lines.length >= 100) {
          return { error: "سبد به ظرفیت خود رسیده است." };
        }
        dispatch(setLine({ ...line, quantity }));
      } else {
        try {
          await saveCartLine({ id: line.id, quantity });
          router.refresh();
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) await dispatch(refreshSession());
          return { error: error instanceof ApiError ? error.message : new ApiError("NETWORK").message };
        }
      }
      return { success: "محصول در سبد خرید ثبت شد" };
    }}/>;

}

const number = new Intl.NumberFormat("fa-IR");

function GuestQuantity({ line, onValidityChange }: { line: GuestLine; onValidityChange: (invalid: boolean) => void }) {
  const dispatch = useAppDispatch();
  const id = useId();
  const [invalidDraft, setInvalidDraft] = useState<{ value: string; message: string }>();
  return <div><label>تعداد <input type="number" min={1} max={99} step={1}
    value={invalidDraft?.value ?? line.quantity} aria-invalid={!!invalidDraft || undefined}
    aria-describedby={invalidDraft ? id : undefined} onChange={event => {
      const { value, validity } = event.currentTarget;
      const data = new FormData();
      data.set("quantity", value);
      const message = validateField(quantityField, data, validity.badInput);
      setInvalidDraft(message ? { value, message } : undefined);
      onValidityChange(Boolean(message));
      if (!message) dispatch(setLine({ ...line, quantity: Number(value) }));
    }}/></label>{invalidDraft && <span id={id} role="alert" className="field-error">{invalidDraft.message}</span>}</div>;
}

export function GuestCart({ children }: { children: ReactNode }) {
  const ready = useAppSelector(selectAuthInitialized);
  const authenticated = useAppSelector(selectIsAuthenticated);
  const cart = useAppSelector(state => state.guestCart);
  const dispatch = useAppDispatch();
  const [invalidLines, setInvalidLines] = useState<Record<number, boolean>>({});
  const sessionError = useAppSelector(state => state.auth.sessionUnavailable ? state.auth.error : null);
  if (!ready && sessionError) return <p role="alert">{sessionError} <button className="chips-button" onClick={() => void dispatch(refreshSession())}>تلاش دوباره</button></p>;
  if (!ready || !cart.ready) return <p role="status">در حال آماده‌سازی سبد…</p>;
  return <>
    {cart.lines.length > 0 && <section className="workspace-panel"><h2>کالاهای سبد مهمان</h2>
      <p>{authenticated ? "کالاهای باقی‌مانده هنگام ادامه خرید دوباره بررسی می‌شوند." : "قیمت و موجودی هنگام ادامه خرید از فروشگاه بررسی می‌شود."}</p>
      <ul className="guest-lines">{cart.lines.map(line => <li key={line.id}>
        <Link href={"/products/" + encodeURIComponent(line.slug)}>{line.title}</Link>
        <GuestQuantity line={line} onValidityChange={invalid => setInvalidLines(previous => ({ ...previous, [line.id]: invalid }))}/>
        <button className="chips-button" onClick={() => {
          setInvalidLines(previous => ({ ...previous, [line.id]: false }));
          dispatch(removeLine(line.id));
        }}>حذف کالا</button>
      </li>)}</ul>
      {cart.lines.every(line => line.unitPriceToman !== undefined)
        ? <p>جمع تقریبی سبد مهمان: {number.format(cart.lines.reduce((total, line) => total + (line.unitPriceToman ?? 0) * line.quantity, 0))} تومان</p>
        : <p>جمع سبد پس از تأیید قیمت کالاها در مرحلهٔ بعد مشخص می‌شود.</p>}
      <CheckoutButton disabled={cart.lines.some(line => invalidLines[line.id])}/>
    </section>}
    {authenticated ? children : cart.lines.length === 0 && <p className="empty">سبد خرید خالی است.</p>}
    <Link href="/products">مرور محصولات</Link>
  </>;
}

export function CheckoutButton({ disabled = false }: { disabled?: boolean }) {
  const authenticated = useAppSelector(selectIsAuthenticated);
  if (disabled) return <button className="button" type="button" disabled>ادامه خرید</button>;
  return <Link className="button" href={authenticated ? "/checkout" : "/login?next=/checkout"}>ادامه خرید</Link>;
}

export function ReconcileCart({ children }: { children: ReactNode }) {
  const cart = useAppSelector(state => state.guestCart);
  const dispatch = useAppDispatch();
  const { mutateAsync: saveCartLine } = useSaveCartLineMutation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function merge() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      for (const line of cart.lines) {
        try {
          await saveCartLine({ id: line.id, quantity: line.quantity, merge: true });
          dispatch(removeLine(line.id));
        } catch { setError(true); }
      }
      router.refresh();
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (!cart.ready || busy) return <p role="status">در حال بررسی سبد خرید…</p>;
  if (cart.lines.length) return <section className="workspace-panel">
    <h2>انتقال سبد مهمان</h2><p>پیش از ثبت سفارش، کالاهای سبد مهمان را به حساب اضافه کنید.</p>
    {error && <p role="alert">برخی کالاها منتقل نشدند. در سبد مهمان تعداد و موجودی آن‌ها را بررسی کنید.</p>}
    <button className="button" onClick={() => void merge()}>انتقال کالاها و ادامه</button>
    <Link href="/checkout/cart">ویرایش سبد مهمان</Link>
  </section>;
  return children;
}
