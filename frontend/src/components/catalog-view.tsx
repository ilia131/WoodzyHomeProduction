import { QueryInput, QueryForm, QuerySelect, QuerySubmit } from "./query-form";
import type { Field } from "@/features/operations";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { categories, categoryChildren, first, number, popularSearches, products, queryParams, recentSearches, suggestedCategories } from "@/lib/catalog";
import type { Category, Query } from "@/lib/types";
import { Crumbs, Heading, Picture, ProductGrid } from "./storefront";

const sorts: [string, string][] = [["", "پیش‌فرض"], ["-newest", "تازه‌ترین"], ["price", "کمترین قیمت"], ["-price", "بیشترین قیمت"], ["-score", "محبوب‌ترین"]];

export async function CatalogView({ path, query, selected, search = false }: { path: string; query: Query; selected?: Category; search?: boolean }) {
  const selectedQuery = selected ? { ...query, category: selected.slug } : query;
  const [groups, list, children, suggestions, terms, recent] = await Promise.all([selected ? [] : categories(), products(selectedQuery, search), selected ? categoryChildren(selected.slug) : [], search ? suggestedCategories() : [], search ? popularSearches() : [], search ? recentSearches() : []]);
  const filterFields: Field[] = [
    { name: "ordering", label: "مرتب‌سازی", type: "select", options: sorts },
    { name: "min_price", label: "حداقل قیمت", type: "number", min: 0, max: Number.MAX_SAFE_INTEGER },
    { name: "max_price", label: "حداکثر قیمت", type: "number", min: 0, max: Number.MAX_SAFE_INTEGER },
    { name: "in_stock", label: "فقط کالاهای موجود", type: "checkbox" },
  ];
  if (!selected) filterFields.push({ name: "category", label: "دسته‌بندی", type: "select", options: groups.map(group => [group.slug, group.name]) });
  const phrase = first(query.q);
  const title = search ? "نتایج جست‌وجو" : selected?.name ?? "همه محصولات";
  const params = queryParams(selectedQuery);
  const page = Math.max(1, parseInt(params.get("page") ?? "1", 10) || 1);
  const pageHref = (position: number) => {
    const copy = new URLSearchParams(params);
    copy.set("page", String(position));
    return path + "?" + copy.toString();
  };

  return <div className={`container catalog-page ${search ? "search-page" : selected ? "category-page" : "all-products-page"}`}>
    <Crumbs trail={selected ? [["دسته‌بندی‌ها", "/categories"], [title]] : [[title]]}/>
    <section className={`catalog-hero ${selected ? "category-hero" : ""}`}>
      <div><h1>{title}</h1><p>{search ? "نام محصول یا دسته‌بندی دلخواهتان را وارد کنید." : selected?.description || "مبلمان، میز، صندلی و جزئیات دکور را برای خانه‌تان مرور کنید."}</p>
      {search && <QueryForm action="/search" className="search-form" role="search"
        fields={[{ name: "q", label: "عبارت جست‌وجو", minLength: 2, maxLength: 120, required: true }]}>
        <label className="field"><Search size={19}/><QueryInput name="q" aria-label="عبارت جست‌وجو" defaultValue={phrase} required placeholder="مثلاً صندلی چوبی"/></label>
        <QuerySubmit>جست‌وجو</QuerySubmit>
      </QueryForm>}
      {children.length > 0 && <div className="chips">{children.map(c => <Link key={c.id} href={"/categories/" + encodeURIComponent(c.slug)}>{c.name}</Link>)}</div>}</div>
      {selected && <Picture src={selected.image} alt=""/>}
    </section>
    <QueryForm action={path} id="catalog-filter" className="catalog-filters" fields={filterFields} external={<>
      <div className="catalog-toolbar"><span>{search && phrase ? `«${phrase}» · ` : ""}{number.format(list.count)} محصول</span>
      <label>مرتب‌سازی <QuerySelect form="catalog-filter" name="ordering" aria-label="مرتب‌سازی" defaultValue={first(query.ordering)}>{sorts.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</QuerySelect></label></div>
      <div className="catalog-layout">
        <aside className="filter-panel">
          <h2><SlidersHorizontal size={18}/> فیلتر محصولات</h2>
          {!selected && <label>دسته‌بندی<QuerySelect form="catalog-filter" name="category" aria-label="دسته‌بندی" defaultValue={first(query.category)}><option value="">همه دسته‌ها</option>{groups.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}</QuerySelect></label>}
          <label>حداقل قیمت ({process.env.STORE_CURRENCY === "IRT" ? "تومان" : "ریال"})<QueryInput aria-label="حداقل قیمت" form="catalog-filter" name="min_price" type="number" min="0" defaultValue={first(query.min_price)} placeholder="بدون محدودیت"/></label>
          <label>حداکثر قیمت ({process.env.STORE_CURRENCY === "IRT" ? "تومان" : "ریال"})<QueryInput aria-label="حداکثر قیمت" form="catalog-filter" name="max_price" type="number" min="0" defaultValue={first(query.max_price)} placeholder="بدون محدودیت"/></label>
          <label className="stock"><QueryInput form="catalog-filter" name="in_stock" type="checkbox" value="true" defaultChecked={first(query.in_stock) === "true"}/> فقط کالاهای موجود</label>
          <QuerySubmit form="catalog-filter">اعمال فیلتر و مرتب‌سازی</QuerySubmit><Link href={search && phrase ? "/search?q=" + encodeURIComponent(phrase) : path} className="inline-link">پاک‌کردن فیلترها</Link>
        </aside>
        <div id="catalog-results"><ProductGrid items={list.results}/>
          {(list.next || list.previous) && <nav className="pagination" aria-label="صفحه‌بندی">{list.previous && <Link href={pageHref(page - 1)}>صفحه قبل</Link>}<span aria-current="page">{number.format(page)}</span>{list.next && <Link href={pageHref(page + 1)}>صفحه بعد</Link>}</nav>}
        </div>
      </div>
    </>}>{search && <input name="q" type="hidden" value={phrase}/>}</QueryForm>
    {search && recent.length > 0 && <section className="search-related"><Heading title="جست‌وجوهای اخیر شما"/><div className="chips">{recent.map(({ term }) => <Link key={term} href={"/search?q=" + encodeURIComponent(term)}>{term}</Link>)}</div></section>}
    {search && terms.length > 0 && <section className="search-related"><Heading title="جست‌وجوهای محبوب"/><div className="chips">{terms.map(({ term }) => <Link key={term} href={"/search?q=" + encodeURIComponent(term)}>{term}</Link>)}</div></section>}
    {search && suggestions.length > 0 && <section className="search-related"><Heading title="دسته‌های مرتبط"/><div className="chips">{suggestions.map(c => <Link key={c.id} href={"/categories/" + encodeURIComponent(c.slug)}>{c.name}</Link>)}</div></section>}
  </div>;
}
