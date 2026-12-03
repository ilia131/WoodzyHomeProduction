"use server";

import { djangoRequest as api } from "@/infrastructure/api/server-api";
import { redirect } from "next/navigation";
import { demo } from "@/lib/catalog";
import { apiFormError, type FormResult } from "@/lib/form-validation";
import { authorized, BackendError } from "@/lib/private-api";

const flows = {
  recovery: ["auth/password/recovery/", ["phone", "email"], "/account/recovery", false],
  reset: ["auth/password/recovery/confirm/", ["phone", "token", "password"], "/account/recovery", false],
  enroll: ["auth/password/recovery/email/", ["email", "password"], "/account/recovery", true],
  verify: ["auth/password/recovery/email/confirm/", ["token"], "/account/recovery", true],
  contact: ["store/contact/", ["name", "email", "message"], "/about", false],
  newsletter: ["store/newsletter/", ["email", "action"], "/", false],
  newsletterCode: ["store/newsletter/confirm/", ["token"], "/", false],
} as const;

export async function submitStoreForm(flow: keyof typeof flows, form: FormData): Promise<FormResult> {
  if (!Object.hasOwn(flows, flow)) redirect("/");
  const [endpoint, fields, path, privateForm] = flows[flow];
  const anchor = flow === "contact" ? "#contact" : path === "/" ? "#newsletter" : "";
  const payload = Object.fromEntries(fields.map(name => [name, String(form.get(name) ?? "")]));
  if (demo) return apiFormError(503);
  try {
    if (privateForm) {
      await authorized(endpoint, "POST", payload);
    } else {
      const response = await api(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) return apiFormError(response.status, await response.json().catch(() => undefined));
    }
  } catch (error) {
    return error instanceof BackendError ? apiFormError(error.status, error.details) : apiFormError(503);
  }
  const destination = flow === "recovery" || flow === "reset" ? "/reset-password" : path;
  return { destination: destination + "?store=" + encodeURIComponent(flow) + anchor };
}
