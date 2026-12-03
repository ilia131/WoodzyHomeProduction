"use server";

import { markDashboardChanged } from "@/lib/dashboard-revision";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { authorized, BackendError } from "@/lib/private-api";
import { apiFormError, type FormResult } from "@/lib/form-validation";
import { operations, type OperationKey } from "@/features/operations";

const routes = /^\/(?:account\/(?:auth|recovery|dashboard|profile|orders|activity)|checkout\/(?:cart|details|payment|result)|admin\/(?:overview|products|editor|categories|inventory|orders|customers|payments|settings))(?:\?[^#]*)?$/;
export async function mutate(op: OperationKey, id: string, returnTo: string, form: FormData): Promise<FormResult> {
  if (!Object.hasOwn(operations, op) || !routes.test(returnTo) || (id && !/^\d{1,16}$/.test(id))) redirect("/");
  if (process.env.WOODZY_TEST_PAYMENTS !== "1" &&
    (op === "simulate" || (op === "payment" && form.get("provider") === "mock"))) {
    return apiFormError(503);
  }
  const operation: (typeof operations)[OperationKey] = operations[op];
  const integers = "integers" in operation ? operation.integers : [];
  const booleans = "booleans" in operation ? operation.booleans : [];
  const multipart = "multipart" in operation && operation.multipart;
  const json: Record<string, unknown> = {};
  const fileForm = new FormData();
  let destination: string | undefined;
  try {
    for (const field of operation.fields) {
      const raw = form.get(field);
      if (raw instanceof File) {
        if (raw.size > 5 * 1024 * 1024) throw new BackendError(400);
        if (multipart && raw.size > 0) fileForm.set(field, raw);
      } else if (booleans.includes(field)) {
        json[field] = raw === "true" || raw === "on";
        if (multipart) fileForm.set(field, String(json[field]));
      } else if (raw !== null) {
        json[field] = integers.includes(field) && raw !== "" ? Number(raw) : raw;
        if (multipart) fileForm.set(field, raw);
      }
    }
    const result = await authorized(operation.path(id), operation.method, operation.method === "DELETE" ? undefined : multipart ? fileForm : json);
    if (["profile", "addAddress", "editAddress", "removeAddress", "order", "cancelOrder", "payment", "simulate", "addReview", "editReview", "removeReview"].includes(op)) await markDashboardChanged();
    if ("result" in operation) destination = operation.result(result);
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) return { destination: "/login?next=" + encodeURIComponent(returnTo) };
    return error instanceof BackendError ? apiFormError(error.status, error.details) : apiFormError(503);
  }
  const path = new URL(returnTo, "https://woodzy.invalid");
  path.searchParams.set("feedback", "saved");
  revalidatePath(path.pathname);
  return { destination: destination ?? path.pathname + path.search };
}
