import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.WOODZY_PERF_URL;
const phone = process.env.WOODZY_PERF_PHONE;
const password = process.env.WOODZY_PERF_PASSWORD;
let browser;

before(async () => {
  if (base) browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ["--no-sandbox"] });
});
after(async () => browser?.close());

const isAction = request => request.method() === "POST" && !!request.headers()["next-action"];
const cookie = async (context, kind) => (await context.cookies()).find(entry => entry.name === "woodzy-" + kind);

async function openTestContext() {
  const context = await browser.newContext();
  await context.route("https://trustseal.enamad.ir/**", route => route.abort());
  return context;
}

test("Home SEO is preserved in HTML and the browser DOM", { skip: !base }, async () => {
  const context = await openTestContext();
  try {
    const page = await context.newPage();
    for (const userAgent of ["Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36", "Googlebot/2.1", "Twitterbot/1.0"]) {
      const response = await page.request.get(base + "/", { headers: { "User-Agent": userAgent } });
      assert.equal(response.status(), 200);
      const html = await response.text();
      const metadata = userAgent.startsWith("Twitterbot") ? html.split("</head>")[0] : html;
      assert.match(metadata, /<title>[^<]+<\/title>/);
      assert.match(metadata, /<link rel="canonical"/);
      assert.match(metadata, /property="og:title"/);
      assert.match(html, /<script type="application\/ld\+json"/);
    }
    await page.goto(base + "/");
    await page.locator("#home-title").waitFor();
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    assert.ok(await page.locator('head link[rel="canonical"]').getAttribute("href"));
    assert.ok(await page.locator('head meta[property="og:title"]').getAttribute("content"));
    const records = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse);
    assert.ok(records.length > 0);
  } finally {
    await context.close();
  }
});

test("Real Django session rotates once across tabs and updates RSC in the action response", { skip: !base || !phone || !password }, async () => {
  const context = await openTestContext();
  try {
    const page = await context.newPage();
    await page.goto(base + "/login");
    await page.getByLabel("شماره موبایل", { exact: true }).fill(phone);
    await page.getByLabel("گذرواژه", { exact: true }).fill(password);
    await page.getByRole("button", { name: "ورود", exact: true }).click();
    await page.waitForURL("**/account/dashboard");
    await page.getByText("خوش آمدید", { exact: false }).waitFor();
    const original = await cookie(context, "refresh");
    assert.ok(original?.httpOnly && original.secure && original.sameSite === "Lax");

    let actions = 0;
    page.on("request", request => { if (isAction(request)) actions++; });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForTimeout(300);
    assert.equal(actions, 0, "a recent verification should suppress a quick return to the tab");

    const second = await context.newPage();
    await second.goto(base + "/");
    await second.locator(".account-menu").waitFor();
    assert.ok((await cookie(context, "refresh"))?.value === original.value, "a valid access cookie must not trigger rotation");

    const pageReload = page.waitForResponse(response => isAction(response.request()));
    const secondReload = second.waitForResponse(response => isAction(response.request()));
    const extraRefreshes = [];
    for (const tab of [page, second]) {
      tab.on("request", request => {
        if (request.method() === "GET" && request.headers().rsc && !request.headers()["next-router-prefetch"]) extraRefreshes.push(request.resourceType());
      });
    }
    await context.clearCookies({ name: "woodzy-access" });
    await Promise.all([page.reload({ waitUntil: "domcontentloaded" }), second.reload({ waitUntil: "domcontentloaded" })]);
    const responses = await Promise.all([pageReload, secondReload]);
    const rotated = responses.filter(response => response.headers()["x-action-revalidated"]);
    assert.equal(rotated.length, 1);
    assert.match(rotated[0].headers()["content-type"], /text\/x-component/);
    await page.getByText("خوش آمدید", { exact: false }).waitFor();
    await second.locator(".account-menu").waitFor();
    const renewed = await cookie(context, "refresh");
    assert.ok(renewed?.httpOnly && renewed.value !== original.value);
    assert.equal(extraRefreshes.length, 0);

    await page.getByRole("button", { name: "خروج از حساب" }).click();
    await page.waitForURL(base + "/");
    assert.ok(!(await cookie(context, "refresh")) && !(await cookie(context, "access")));
  } finally {
    await context.close();
  }
});

test("Guest profile and registration render without a session server action", { skip: !base }, async () => {
  const context = await openTestContext();
  try {
    const page = await context.newPage();
    let actions = 0;
    page.on("request", request => { if (isAction(request)) actions++; });
    await page.goto(base + "/");
    await page.getByRole("link", { name: "ورود به حساب" }).click();
    await page.waitForURL("**/login");
    await page.getByRole("link", { name: "ثبت‌نام", exact: true }).click();
    await page.waitForURL("**/register?*");
    await page.getByRole("button", { name: "ساخت حساب", exact: true }).waitFor();
    assert.equal(actions, 0);
  } finally {
    await context.close();
  }
});

test("Registration reports validation, then login establishes a session and logout clears it", { skip: !base || !password }, async () => {
  const context = await openTestContext();
  try {
    const page = await context.newPage();
    const newPhone = "091" + String(Date.now()).slice(-8);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto(base + "/register?next=%2Faccount%2Forders");
    const phoneInput = page.getByLabel("شماره موبایل", { exact: true });
    await phoneInput.fill("invalid-phone");
    await page.getByLabel("گذرواژه", { exact: true }).fill(password);
    await page.getByLabel("تکرار گذرواژه", { exact: true }).fill("mismatched-password");
    const submit = page.getByRole("button", { name: "ساخت حساب", exact: true });
    await submit.click();
    await page.getByRole("alert").filter({ hasText: "تکرار گذرواژه یکسان نیست" }).waitFor();
    await page.getByLabel("تکرار گذرواژه", { exact: true }).fill(password);
    await submit.click();
    await page.getByRole("alert").filter({ hasText: "شماره موبایل ایران یا شماره بین‌المللی معتبر وارد کنید" }).waitFor();
    assert.ok(await submit.isEnabled());
    await phoneInput.fill(newPhone);
    await submit.click();
    await page.waitForURL("**/login?registered=1&next=*");
    assert.ok(!(await cookie(context, "access")) && !(await cookie(context, "refresh")));
    await page.getByLabel("شماره موبایل", { exact: true }).fill(newPhone);
    await page.getByLabel("گذرواژه", { exact: true }).fill(password);
    await page.getByRole("button", { name: "ورود", exact: true }).click();
    await page.waitForURL("**/account/orders");
    assert.ok((await cookie(context, "access"))?.httpOnly);
    const refresh = await cookie(context, "refresh");
    assert.ok(refresh?.httpOnly && refresh.secure && refresh.sameSite === "Lax");
    await page.locator('summary[aria-label="حساب کاربری"]').click();
    await page.getByRole("button", { name: "خروج از حساب" }).click();
    await page.waitForURL(base + "/");
    assert.ok(!(await cookie(context, "access")) && !(await cookie(context, "refresh")));
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});
