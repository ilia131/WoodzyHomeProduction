import type { Field } from "@/features/operations";

const lengths: Record<string, number> = {
  phone: 32, recipient_phone: 32, postal_code: 24, first_name: 150, last_name: 150,
  email: 254, password: 128, old_password: 128, confirmation: 128,
  label: 60, recipient_name: 150, province: 100, city: 100, address_line: 500,
  sku: 64, short_description: 500, comment: 4000, message: 3000,
  meta_title: 200, meta_description: 500, meta_keywords: 400, focus_keyword: 200,
  secondary_keywords: 400, og_title: 200, og_description: 500, alt_text: 220,
  main_image_alt_text: 220, canonical_url: 200,
};

const imageFormats: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const imageTypes = [...new Set(Object.values(imageFormats))].join(",");
export const imageLimit = 5 * 1024 * 1024;

function decimalDigits(value: string) {
  return value.replace(/\p{Nd}/gu, digit => {
    const point = digit.codePointAt(0)!;
    let start = point;
    while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
    return String((point - start) % 10);
  });
}

export function validPhone(value: string) {
  const compact = decimalDigits(value).replace(/[\s()-]/g, "");
  const international = compact.replace(/^09(?=[0-9]{9}$)/, "+989").replace(/^00/, "+");
  return /^\+[1-9][0-9]{7,14}$/.test(international) &&
    (!international.startsWith("+98") || /^\+989[0-9]{9}$/.test(international));
}

const pricePattern = /^(?:\d{1,14}(?:\.\d{0,2})?|\.\d{1,2})$/;

function priceInCents(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(2, "0"));
}

function validEmail(value: string) {
  const separator = value.lastIndexOf("@");
  const local = value.slice(0, separator);
  const domain = value.slice(separator + 1);
  const atom = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/i;
  if (separator < 1 || local.length > 64) return false;
  if (!local.split(".").every(part => atom.test(part)) && !/^"[^"\r\n]+"$/.test(local)) return false;
  if (domain === "localhost" || /^\[[0-9a-f:.]+\]$/i.test(domain)) return true;
  const labels = domain.replace(/\.$/, "").split(".");
  return labels.length > 1 && labels.every(label => /^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(label));
}

export function validateField(field: Field, data: FormData, badInput = false): string | undefined {
  if (field.type === "hidden") return;
  const raw = data.get(field.name);
  const value = typeof raw === "string" ? raw : "";
  const trimmed = field.type === "password" ? value : value.trim();
  const file = raw && typeof raw !== "string" && raw.name ? raw : null;
  if (badInput) return "یک عدد معتبر وارد کنید.";
  if (field.required && !trimmed && !file) return field.type === "select" || field.type === "checkbox" || field.type === "radio" || field.type === "file"
    ? field.label + " را انتخاب کنید." : field.label + " را وارد کنید.";
  if (field.type === "file" && file) {
    const extension = file.name.toLowerCase().match(/\.([a-z]+)$/)?.[1];
    if (!extension || imageFormats[extension] !== file.type) return "تصویر باید JPEG، PNG یا WebP باشد.";
    if (file.size === 0 || file.size > imageLimit) return "اندازهٔ تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد.";
  }
  if (!trimmed) return;
  const maxLength = field.maxLength ?? lengths[field.name];
  if (maxLength !== undefined && Array.from(trimmed).length > maxLength) return "حداکثر " + maxLength + " نویسه وارد کنید.";
  if (field.minLength && Array.from(trimmed).length < field.minLength) return "حداقل " + field.minLength + " نویسه وارد کنید.";
  if (field.matches && value !== data.get(field.matches)) return "تکرار گذرواژه یکسان نیست.";
  if (field.type === "email" && !validEmail(trimmed)) return "یک نشانی ایمیل معتبر وارد کنید.";
  if (field.type === "tel" && !validPhone(trimmed)) return "شماره موبایل ایران یا شماره بین‌المللی معتبر وارد کنید.";
  if (field.name === "postal_code" && !/^\d{10}$/.test(decimalDigits(trimmed).replace(/[\s-]/g, ""))) return "کد پستی ۱۰ رقمی وارد کنید.";
  if (field.name === "slug" && !/^[\p{L}\p{N}_-]+$/u.test(trimmed)) return "از حروف، اعداد، خط تیره یا زیرخط استفاده کنید.";
  if (field.type === "url" && (!/^https?:\/\//i.test(trimmed) || !URL.canParse(trimmed))) return "یک نشانی معتبر با http یا https وارد کنید.";
  if ((field.type === "select" || field.type === "radio") && !field.options?.some(([id]) => id === value)) return "یکی از گزینه‌های معتبر را انتخاب کنید.";
  if (field.type === "checkbox" && value !== "on" && value !== "true") return "مقدار انتخاب معتبر نیست.";
  if (field.type === "number") {
    const price = field.name === "price" || field.name === "discount_price";
    const amount = Number(value);
    if (price ? !pricePattern.test(trimmed) : field.step === "any" ? !Number.isFinite(amount) : !Number.isSafeInteger(amount)) {
      if (price) return "قیمت را با حداکثر ۱۴ رقم صحیح و ۲ رقم اعشار وارد کنید.";
      return field.step === "any" ? "یک عدد معتبر وارد کنید." : "یک عدد صحیح وارد کنید.";
    }
    const min = field.min ?? -2147483648;
    const max = field.max ?? (price ? 99999999999999.99 : 2147483647);
    if (amount < min) return "مقدار باید دست‌کم " + min + " باشد.";
    if (amount > max) return "مقدار باید حداکثر " + max + " باشد.";
    if (field.name === "delta" && amount === 0) return "تغییر موجودی باید غیرصفر باشد.";
    const seedLimit = data.get("seed_limit");
    if (field.name === "min_viewed_products" && seedLimit && amount > Number(seedLimit)) {
      return "حداقل محصول دیده‌شده باید حداکثر برابر حد پیشنهاد اولیه باشد.";
    }
    const original = data.get("price");
    if (field.name === "discount_price" && typeof original === "string" && pricePattern.test(original) &&
        priceInCents(trimmed) >= priceInCents(original)) return "قیمت تخفیف باید کمتر از قیمت اصلی باشد.";
  }
}

export function validateFields(form: HTMLFormElement, data: FormData, fields: Field[]) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const control = form.elements.namedItem(field.name);
    const message = validateField(field, data, control instanceof HTMLInputElement && control.validity.badInput);
    if (message) errors[field.name] = message;
  }
  return errors;
}

export type FormResult = { error?: string; destination?: string; success?: string; fields?: Record<string, string> };

export function apiFormError(status: number, body?: unknown): FormResult {
  const messages: Record<number, string> = {
    400: "اطلاعات فرم پذیرفته نشد. مقادیر را بررسی کنید.",
    401: "نشست شما پایان یافته است. دوباره وارد شوید.",
    403: "مجوز انجام این عملیات را ندارید.",
    404: "مورد درخواستی پیدا نشد.",
    409: "اطلاعات با وضعیت فعلی سازگار نیست.",
    429: "تعداد درخواست‌ها بیش از حد مجاز است.",
  };
  const fields: Record<string, string> = {};
  if (status === 400 && body && typeof body === "object") {
    for (const [key, value] of Object.entries(body)) {
      if (/^[a-z][a-z0-9_]*$/.test(key) && Array.isArray(value) && typeof value[0] === "string") {
        fields[key] = /[\u0600-\u06ff]/.test(value[0]) ? value[0] : "این مقدار از سوی فروشگاه پذیرفته نشد.";
      }
    }
  }
  return { error: messages[status] ?? "سرویس اکنون در دسترس نیست. دوباره تلاش کنید.", fields };
}
