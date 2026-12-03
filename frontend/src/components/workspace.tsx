export { Panel } from "@/shared/ui/panel";
import { DataTable, type Columns } from "@/shared/ui/data-table";
export { DataTable, value } from "@/shared/ui/data-table";
import Link from "next/link";
import { RenewSessionButton } from "@/features/auth/customer-auth";
import type { ReactNode } from "react";
import { ActionForm } from "./validated-form";
import { mutate } from "@/app/account-actions";
import { Crumbs, LinkButton } from "./storefront";
import type { Field, OperationKey } from "@/features/operations";
import { BackendError, list, type Row } from "@/lib/private-api";
import { first, number } from "@/lib/catalog";
import type { Query } from "@/lib/types";

export type Nav = readonly (readonly [slug: string, label: string])[];
export function Feedback({ query }: { query: Query }) {
  const messages: Record<string, string> = { saved: "تغییرات ثبت شد.", registered: "حساب ساخته شد. اکنون وارد شوید.", "400": "اطلاعات فرم پذیرفته نشد. مقادیر را بررسی کنید.", "403": "مجوز انجام این عملیات را ندارید.", "404": "مورد درخواستی در دسترس نیست.", "409": "عملیات با وضعیت فعلی سازگار نیست. اطلاعات را دوباره بررسی کنید.", "429": "تعداد درخواست‌ها بیش از حد مجاز است.", "503": "این سرویس اکنون در دسترس نیست.", unavailable: "اتصال به سرویس برقرار نشد." };
  const key = first(query.feedback);
  return key ? <p className="workspace-feedback" role="status">{messages[key] ?? "درخواست انجام نشد."}</p> : null;
}
export function Workspace({ root, section, title, nav, children, query }: { root: string; section: string; title: string; nav: Nav; children: ReactNode; query: Query }) {
  return <div className="container workspace"><Crumbs trail={[[title]]}/><div className="workspace-heading"><h1>{title}</h1></div>
    <div className="workspace-layout"><nav className="workspace-nav" aria-label="بخش‌های مرتبط">{nav.map(([slug, text]) => <Link key={slug} aria-current={section === slug ? "page" : undefined} href={root + "/" + slug}>{text}</Link>)}</nav>
    <div className="workspace-content"><Feedback query={query}/>{children}</div></div>
  </div>;
}
export function ServiceIssue({ error }: { error: unknown }) {
  if (error instanceof BackendError && error.status === 401) return <div className="empty">برای دسترسی به اطلاعات حساب <Link href="/login" className="inline-link">وارد شوید</Link>. <RenewSessionButton/></div>;
  if (error instanceof BackendError && error.status === 403) return <p className="empty">حساب شما مجوز مشاهدهٔ این بخش را ندارد.</p>;
  if (error instanceof BackendError && error.status === 404) return <p className="empty">اطلاعات درخواستی پیدا نشد.</p>;
  return <p className="empty">اتصال به سرویس برقرار نشد. کمی بعد دوباره تلاش کنید.</p>;
}
export async function ApiTable({ endpoint, columns, actions, page = 1, route }: { endpoint: string; columns: Columns; actions?: (row: Row) => ReactNode; page?: number; route?: string }) {
  try {
    const { rows, next, previous } = await list(endpoint + (route ? (endpoint.includes("?") ? "&" : "?") + "page=" + page : ""));
    return <><DataTable rows={rows} columns={columns} actions={actions}/>{route && (next || previous) && <nav className="pagination" aria-label="صفحه‌بندی"><span>{number.format(page)}</span>{previous && <Link href={route + (route.includes("?") ? "&" : "?") + "page=" + (page - 1)}>صفحه قبل</Link>}{next && <Link href={route + (route.includes("?") ? "&" : "?") + "page=" + (page + 1)}>صفحه بعد</Link>}</nav>}</>;
  } catch (error) { return <ServiceIssue error={error}/>; }
}
export function MutationForm({ operation, id = "", returnTo, fields = [], label }: { operation: OperationKey; id?: string; returnTo: string; fields?: Field[]; label: string }) {
  return <ActionForm action={mutate.bind(null, operation, id, returnTo)} fields={fields} label={label}
    className={fields.some(field => field.type !== "hidden") ? "workspace-form" : "inline-form"}/>;
}
export function ConnectionRequired() {
  return <div className="empty">برای استفاده از امکانات حساب، فروشگاه باید به بک‌اند متصل باشد.<div><LinkButton href="/products" secondary>مرور محصولات</LinkButton></div></div>;
}
