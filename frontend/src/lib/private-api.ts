import { djangoRequest as api } from "@/infrastructure/api/server-api";
import { cookies } from "next/headers";
import { sessionCookie } from "./session";
import { demo } from "./catalog";

export class BackendError extends Error {
  constructor(readonly status: number, readonly details?: unknown) { super("Backend response " + status); }
}
export async function authorized(path: string, method = "GET", body?: FormData | Record<string, unknown>, signal?: AbortSignal) {
  const access = (await cookies()).get(sessionCookie("access"))?.value;
  if (!access || demo) throw new BackendError(401);
  const headers = new Headers({ Authorization: "Bearer " + access });
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await api(path, { method, headers, signal, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new BackendError(response.status, method === "GET" ? undefined : await response.json().catch(() => undefined));
  return response.status === 204 ? null : response.json();
}
export type Row = Record<string, unknown>;
export async function list(path: string): Promise<{ rows: Row[]; next: boolean; previous: boolean }> {
  const collection = await authorized(path);
  if (Array.isArray(collection)) return { rows: collection, next: false, previous: false };
  return { rows: collection?.results ?? [], next: Boolean(collection?.next), previous: Boolean(collection?.previous) };
}
