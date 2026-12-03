import assert from "node:assert/strict";
import { test } from "node:test";
import { apiFormError, validateField, validPhone } from "../src/lib/form-validation";
import type { Field } from "../src/features/operations";

function error(field: Field, value: string | File, price?: string) {
  const data = new FormData();
  data.set(field.name, value);
  if (price) data.set("price", price);
  return validateField(field, data);
}

test("phone input follows Django normalization for local and international numbers", () => {
  for (const phone of ["۰۹۱۲ ۳۴۵-۶۷۸۹", "00989123456789", "+1 (415) 555-0100", "𝟘𝟡𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡"]) assert.ok(validPhone(phone));
  for (const phone of ["+982112345678", "9123456789", "+012345678", "+989123"]) assert.equal(validPhone(phone), false);
});

test("prices respect precision, bounds and discount relationship", () => {
  const field: Field = { name: "discount_price", label: "قیمت تخفیف", type: "number", min: 0 };
  for (const value of ["-1", "1.123", "100000000000000", "1e2", "25"]) assert.ok(error(field, value, "25"));
  assert.equal(error(field, "24.99", "25"), undefined);
  assert.equal(error(field, "99999999999999.98", "99999999999999.99"), undefined);
  assert.equal(error(field, "", "25"), undefined);
});

test("files must match image types and the upload limit", () => {
  const field: Field = { name: "image", label: "تصویر", type: "file", required: true };
  assert.ok(error(field, ""));
  assert.ok(error(field, new File(["x"], "upload.gif", { type: "image/gif" })));
  assert.ok(error(field, new File([new Uint8Array(5 * 1024 * 1024 + 1)], "upload.png", { type: "image/png" })));
  assert.equal(error(field, new File(["x"], "upload.webp", { type: "image/webp" })), undefined);
});

test("selection, address and canonical URL inputs respect their contracts", () => {
  assert.ok(error({ name: "address_id", label: "آدرس", type: "select", options: [["2", "خانه"]], required: true }, "1"));
  assert.ok(error({ name: "accept", label: "تأیید", type: "checkbox", required: true }, ""));
  assert.ok(error({ name: "choice", label: "انتخاب", type: "radio", options: [["1", "اول"]] }, "2"));
  assert.ok(error({ name: "canonical_url", label: "نشانی", type: "url" }, "/relative"));
  assert.equal(error({ name: "canonical_url", label: "نشانی", type: "url" }, "https://example.org/p"), undefined);
  assert.equal(error({ name: "postal_code", label: "کد پستی" }, "۱۲۳۴۵-۶۷۸۹۰"), undefined);
  assert.ok(error({ name: "postal_code", label: "کد پستی" }, "123"));
  assert.ok(apiFormError(400, { email: ["Already exists."] }).fields?.email);
});

test("recommendation settings accept decimal weights and bound the seed policy", () => {
  const weight: Field = { name: "title_weight", label: "وزن عنوان", type: "number", min: 0, max: 100, step: "any" };
  assert.equal(error(weight, "1.5"), undefined);
  assert.ok(error(weight, "100.1"));
  const data = new FormData();
  data.set("min_viewed_products", "5");
  data.set("seed_limit", "4");
  assert.ok(validateField({ name: "min_viewed_products", label: "حداقل محصول دیده‌شده", type: "number" }, data));
});
