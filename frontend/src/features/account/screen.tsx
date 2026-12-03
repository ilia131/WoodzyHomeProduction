import { Dashboard } from "@/features/dashboard/dashboard";
import { dashboardRevision } from "@/lib/dashboard-revision";
import { orderColumns, paymentColumns } from "@/features/dashboard/columns";
import Link from "next/link";
import { RecoveryForms, StoreFeedback } from "@/components/store-forms";
import { CredentialsForm, RouteGate } from "@/features/auth/customer-auth";
import { ApiTable, DataTable, MutationForm, Panel, ServiceIssue, value } from "@/components/workspace";
import type { Field } from "@/features/operations";
import { addressFields } from "@/features/addresses/fields";
import { readPage } from "@/lib/pagination";
import { authorized, list, type Row } from "@/lib/private-api";
import { first, number } from "@/lib/catalog";
import type { Query } from "@/lib/types";

export const accountNav = [["recovery", "بازیابی گذرواژه"], ["dashboard", "داشبورد"], ["profile", "پروفایل و آدرس‌ها"], ["orders", "سفارش‌ها"], ["activity", "پرداخت‌ها و دیدگاه‌ها"]] as const;

export function AuthForms({ query }: { query: Query }) {
  return <RouteGate guest destination={first(query.next)}>
    <Panel title="ورود"><CredentialsForm mode="login" next={first(query.next)}/>
      <Link href="/forgot-password">گذرواژه را فراموش کرده‌اید؟</Link></Panel>
    <Panel title="ثبت‌نام"><CredentialsForm mode="register" next={first(query.next)}/></Panel>
  </RouteGate>;
}
export async function Recovery({ query }: { query: Query }) {
  let loggedIn = false;
  try { await authorized("auth/me/"); loggedIn = true; } catch {}
  return <Panel title="گذرواژه حساب"><StoreFeedback result={first(query.store)}/><RecoveryForms authenticated={loggedIn}/>{loggedIn ? <MutationForm operation="password" returnTo="/account/recovery" label="تغییر گذرواژه" fields={[
    { name: "old_password", label: "گذرواژه فعلی", type: "password", required: true },
    { name: "password", label: "گذرواژه جدید", type: "password", required: true, minLength: 8 },
    { name: "confirmation", label: "تکرار گذرواژه", type: "password", required: true, matches: "password" },
  ]}/> : <Link href="/login" className="inline-link">ورود به حساب</Link>}</Panel>;
}
export async function Profile({ query }: { query: Query }) {
  const page = readPage(query);
  const [person, addresses] = await Promise.all([authorized("auth/me/"), list("addresses/?page=" + page)]);
  return <><Panel title="مشخصات حساب"><p dir="ltr">{person.phone}</p><MutationForm operation="profile" returnTo="/account/profile" label="ذخیره مشخصات" fields={[
    { name: "first_name", label: "نام", value: person.first_name }, { name: "last_name", label: "نام خانوادگی", value: person.last_name },
    { name: "email", label: "ایمیل", type: "email", value: person.email },
  ]}/></Panel><Panel title="آدرس‌ها">
    {addresses.rows.map(a => <details key={String(a.id) + ":" + String(a.updated_at)}><summary>{String(a.label || a.city)} · {String(a.address_line)} {Boolean(a.is_default) && " (پیش‌فرض)"}</summary>
      <MutationForm operation="editAddress" id={String(a.id)} returnTo="/account/profile" label="ذخیره آدرس" fields={addressFields(a)}/>
      <MutationForm operation="removeAddress" id={String(a.id)} returnTo="/account/profile" label="حذف آدرس"/></details>)}
    {(addresses.previous || addresses.next) && <nav className="pagination" aria-label="صفحه‌بندی آدرس‌ها">
      {addresses.previous && <Link href={"?page=" + (page - 1)}>صفحه قبل</Link>}
      {addresses.next && <Link href={"?page=" + (page + 1)}>صفحه بعد</Link>}
    </nav>}<h3 id="addresses">آدرس جدید</h3><MutationForm operation="addAddress" returnTo="/account/profile" label="ثبت آدرس" fields={addressFields()}/>
  </Panel></>;
}
export async function Orders({ query }: { query: Query }) {
  const id = first(query.id);
  if (!/^\d+$/.test(id)) return <Panel title="سفارش‌های من"><ApiTable endpoint="orders/" columns={orderColumns} page={readPage(query)} route="/account/orders" actions={order => <Link className="inline-link" href={"/account/orders?id=" + order.id}>جزئیات</Link>}/></Panel>;
  const order = await authorized("orders/" + id + "/");
  return <Panel title={"سفارش " + order.order_number}>
    <DataTable rows={[order]} columns={orderColumns}/><h3>اقلام سفارش</h3><DataTable rows={order.items} columns={[["product_title","محصول"],["quantity","تعداد"],["line_total","جمع"]]}/>
    <p>{value(order,"shipping_address_snapshot.city")} · {value(order,"shipping_address_snapshot.address_line")}</p>
    {order.status === "pending_payment" && <div className="actions"><Link className="button" href={"/checkout/payment?order=" + id}>پرداخت</Link><MutationForm operation="cancelOrder" id={id} returnTo={"/account/orders?id=" + id} label="لغو سفارش"/></div>}
  </Panel>;
}
const reviewFields = (r: Row = {}): Field[] => [{ name: "title", label: "عنوان", maxLength: 160, value: String(r.title ?? ""), required: true },
  { name: "rating", label: "امتیاز", type: "select", required: true, options: [1,2,3,4,5].map(n => [String(n), number.format(n)]), value: Number(r.rating || 5) },
  { name: "comment", label: "دیدگاه", type: "textarea", value: String(r.comment ?? ""), required: true }];
export async function Activity({ query }: { query: Query }) {
  const productId = first(query.product);
  return <><Panel title="پرداخت‌ها"><ApiTable endpoint="payments/" columns={paymentColumns} page={readPage(query)} route="/account/activity" actions={row => <Link href={"/checkout/result?id=" + row.id}>جزئیات</Link>}/></Panel>
    <Panel title="دیدگاه‌های من">
      <ApiTable endpoint="dashboard/reviews/" columns={[["title","عنوان"],["rating","امتیاز"],["is_approved","تأیید شده"]]} actions={row => <details><summary>ویرایش</summary><MutationForm operation="editReview" id={String(row.id)} returnTo="/account/activity" label="ذخیره" fields={reviewFields(row)}/><MutationForm operation="removeReview" id={String(row.id)} returnTo="/account/activity" label="حذف"/></details>}/>
      {/^[1-9]\d*$/.test(productId) && <MutationForm operation="addReview" id={productId} returnTo="/account/activity" fields={reviewFields()} label="ثبت دیدگاه"/>}
    </Panel></>;
}
export async function customerSection(section: string, query: Query) {
  try {
    switch (section) {
      case "auth": return <AuthForms query={query}/>;
      case "recovery": return await Recovery({ query });
      case "dashboard": return <Dashboard version={await dashboardRevision()}/>;
      case "profile": return await Profile({ query });
      case "orders": return await Orders({ query });
      case "activity": return await Activity({ query });
    }
  } catch (error) { return <ServiceIssue error={error}/>; }
}
