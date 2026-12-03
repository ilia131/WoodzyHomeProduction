"use client";

import { createContext, useContext, useId, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Field } from "@/features/operations";
import { validateFields } from "@/lib/form-validation";

const QueryState = createContext({ errors: {} as Record<string, string>, pending: false });

function useQueryField(name: string) {
  const id = useId();
  const error = useContext(QueryState).errors[name];
  return {
    attributes: { name, "aria-invalid": error ? true : undefined, "aria-describedby": error ? id : undefined },
    feedback: error && <span className="field-error" id={id} role="alert">{error}</span>,
  };
}

export function QueryInput(props: ComponentProps<"input"> & { name: string }) {
  const { attributes, feedback } = useQueryField(props.name);
  return <><input {...props} {...attributes}/>{feedback}</>;
}

export function QuerySelect(props: ComponentProps<"select"> & { name: string }) {
  const { attributes, feedback } = useQueryField(props.name);
  return <><select {...props} {...attributes}/>{feedback}</>;
}

export function QuerySubmit({ children, className = "button", form, ariaLabel }: {
  children: ReactNode; className?: string; form?: string; ariaLabel?: string;
}) {
  const { pending } = useContext(QueryState);
  return <button type="submit" form={form} className={className} aria-label={ariaLabel} disabled={pending}>
    {pending ? (ariaLabel ? "…" : "در حال جست‌وجو…") : children}
  </button>;
}

export function QueryForm({ action, fields, children, external, id, className, role, onBlur, onKeyDown }: {
  action: string; fields: Field[]; children?: ReactNode; external?: ReactNode;
  id?: string; className?: string; role?: string;
  onBlur?: React.FocusEventHandler<HTMLFormElement>; onKeyDown?: React.KeyboardEventHandler<HTMLFormElement>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  function validate(form: HTMLFormElement) {
    const data = new FormData(form);
    const failures = validateFields(form, data, fields);
    const min = data.get("min_price");
    const max = data.get("max_price");
    if (!failures.min_price && !failures.max_price && min && max && Number(min) > Number(max)) {
      failures.max_price = "حداکثر قیمت باید برابر یا بیشتر از حداقل قیمت باشد.";
    }
    return { failures, data };
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const { failures, data } = validate(event.currentTarget);
    setErrors(failures);
    const first = Object.keys(failures)[0];
    if (first) {
      const control = event.currentTarget.elements.namedItem(first);
      if (control instanceof HTMLElement) control.focus();
      return;
    }
    const params = new URLSearchParams();
    for (const [name, value] of data) if (typeof value === "string") params.append(name, value.trim());
    startTransition(() => router.push(action + "?" + params));
  }
  function onInput(event: FormEvent<HTMLElement>) {
    const control = event.target;
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement) || !control.form || !Object.keys(errors).length) return;
    if (external && control.form.id !== id) return;
    const { failures } = validate(control.form);
    setErrors(Object.fromEntries(Object.keys(errors).filter(name => failures[name]).map(name => [name, failures[name]])));
  }
  const form = <form action={action} id={id} className={external ? undefined : className} role={role} noValidate
    aria-busy={pending} onBlur={onBlur} onKeyDown={onKeyDown} onSubmit={onSubmit} onInput={external ? undefined : onInput}>{children}</form>;
  return <QueryState.Provider value={{ errors, pending }}>
    {external ? <div className={className} onInput={onInput}>{form}{external}</div> : form}
  </QueryState.Provider>;
}
