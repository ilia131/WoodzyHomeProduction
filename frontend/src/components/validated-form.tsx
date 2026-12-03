"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { Field } from "@/features/operations";
import { imageTypes, validateFields, type FormResult } from "@/lib/form-validation";

const FieldErrors = createContext<Record<string, string>>({});

export function FieldInput({ field }: { field: Field }) {
  const id = useId();
  const error = useContext(FieldErrors)[field.name];
  const v = field.value;
  const phoneHint = field.type === "tel" ? id + "-hint" : undefined;
  const props = { name: field.name, required: field.required, "aria-invalid": error ? true : undefined,
    "aria-describedby": [phoneHint, error ? id : undefined].filter(Boolean).join(" ") || undefined };
  const feedback = error && <span id={id} className="field-error" role="alert">{error}</span>;
  const options = field.options ?? [];
  if (field.type === "hidden") return <input type="hidden" name={field.name} value={String(v ?? "")}/>;
  if (field.type === "checkbox") return <div><label className="checkbox-field"><input {...props} type="checkbox" defaultChecked={Boolean(v)}/>{field.label}</label>{feedback}</div>;
  if (field.type === "radio") return <fieldset><legend>{field.label}</legend>{options.map(([value, label]) =>
    <label key={value}><input {...props} type="radio" value={value} defaultChecked={String(v ?? "") === value}/>{label}</label>)}{feedback}</fieldset>;
  return <div><label>{field.label}{field.type === "select" ?
    <select {...props} aria-label={field.label} defaultValue={String(v ?? "")}>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select> :
    field.type === "textarea" ? <textarea {...props} aria-label={field.label} defaultValue={String(v ?? "")} rows={4}/> :
    <input {...props} aria-label={field.label} type={field.reveal ? "text" : field.type ?? "text"} autoComplete={field.autoComplete}
      defaultValue={field.type === "file" ? undefined : String(v ?? "")} min={field.min} max={field.max}
      step={field.type === "number" ? (field.step ?? (field.name.includes("price") ? "0.01" : "1")) : undefined}
      accept={field.type === "file" ? imageTypes : undefined}/>}</label>
    {phoneHint && <small id={phoneHint}>شمارهٔ ایران را با <bdi dir="ltr">09</bdi> یا <bdi dir="ltr">+98</bdi> وارد کنید. برای کشورهای دیگر، <bdi dir="ltr">+</bdi> و پیش‌شمارهٔ کشور را ابتدای شماره بنویسید.</small>}
    {feedback}</div>;
}

export function ValidatedForm({ fields, afterFields, label, className, submit, disabled = false, icon, pressed, successClassName }: {
  fields: Field[]; afterFields?: ReactNode; label: string; className?: string;
  icon?: ReactNode; pressed?: boolean; successClassName?: string;
  submit: (data: FormData) => Promise<FormResult | void>; disabled?: boolean;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const pending = submitting || navigating;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string>();
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(undefined), 5000);
    return () => clearTimeout(timeout);
  }, [message]);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || pending || disabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const failures = validateFields(form, data, fields);
    setErrors(failures);
    setApiError(undefined);
    setMessage(undefined);
    const first = Object.keys(failures)[0];
    if (first) {
      form.querySelector<HTMLElement>('[name="' + first + '"]')?.focus();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await submit(data);
      setApiError(result?.error);
      setErrors(result?.fields ?? {});
      setMessage(result?.success);
      if (result?.destination) {
        const { destination } = result;
        startNavigation(() => router.replace(destination));
      }
    } catch {
      setApiError("ارتباط با سرویس برقرار نشد. دوباره تلاش کنید.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }
  return <FieldErrors.Provider value={errors}>
    <form className={className} method="post" noValidate aria-busy={pending} onSubmit={onSubmit} onChange={event => {
      const name = (event.target as EventTarget & { name?: string }).name;
      const relevant = fields.filter(field => errors[field.name] &&
        (field.name === name || (field.matches && field.matches === name) ||
          (field.name === "discount_price" && name === "price") ||
          (field.name === "min_viewed_products" && name === "seed_limit")));
      if (relevant.length) {
        const next = { ...errors };
        for (const field of relevant) delete next[field.name];
        setErrors({ ...next, ...validateFields(event.currentTarget, new FormData(event.currentTarget), relevant) });
      }
      setApiError(undefined);
      setMessage(undefined);
    }}>
      {apiError && <p className="workspace-feedback" role="alert">{apiError}</p>}
      {message && <p className={successClassName ?? "workspace-feedback"} role="status">{message}</p>}
      {fields.map(field => <FieldInput key={field.name} field={field}/>)}
      {afterFields}
      <button type="submit" className={icon ? "icon-button" : "button"} disabled={pending || disabled}
        aria-pressed={pressed} aria-label={icon ? label : undefined}>{icon ?? (pending ? "در حال ارسال…" : label)}</button>
    </form>
  </FieldErrors.Provider>;
}

export function ActionForm({ action, ...props }: Omit<Parameters<typeof ValidatedForm>[0], "submit"> & {
  action: (data: FormData) => Promise<FormResult | void>;
}) {
  return <ValidatedForm {...props} submit={action}/>;
}
