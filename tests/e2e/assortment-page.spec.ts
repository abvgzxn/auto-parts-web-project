import { expect, test } from "@playwright/test";
import { siteConfig } from "../../src/lib/site-config";

const productGroups = [
  "Передние тормозные колодки",
  "Задние тормозные колодки",
  "Передние тормозные диски",
  "Задние тормозные диски",
  "Ремкомплекты передних суппортов",
  "Ремкомплекты задних суппортов",
  "Ремкомплекты задних барабанных колодок",
] as const;

test.beforeEach(async ({ page }) => {
  const response = await page.goto("/tormoznaya-sistema/");
  expect(response?.status()).toBe(200);
});

test("тематическая страница содержит SEO-контент и хлебные крошки", async ({ page }) => {
  await expect(page).toHaveTitle("Тормозные колодки и диски в Калязине — Велкар");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Передние и задние тормозные колодки, диски, ремкомплекты суппортов и барабанных тормозов в магазине Велкар в Калязине. Подбор запчастей по VIN.",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://well-car.ru/tormoznaya-sistema/",
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    "https://well-car.ru/tormoznaya-sistema/",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Тормозные колодки и диски в Калязине — Велкар",
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    "Передние и задние тормозные колодки, диски, ремкомплекты суппортов и барабанных тормозов в магазине Велкар в Калязине. Подбор запчастей по VIN.",
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://well-car.ru/images/wellcar-og.png",
  );
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "ВЕЛКАР");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "ru_RU");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    "content",
    "Тормозные колодки и диски в Калязине — Велкар",
  );
  await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute(
    "content",
    "Передние и задние тормозные колодки, диски, ремкомплекты суппортов и барабанных тормозов в магазине Велкар в Калязине. Подбор запчастей по VIN.",
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    "https://well-car.ru/images/wellcar-og.png",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Тормозные колодки, диски и сопутствующие товары в Калязине",
  );
  await expect(page.getByRole("navigation", { name: "Хлебные крошки" })).toContainText("Главная");

  for (const productGroup of productGroups) {
    await expect(page.getByText(productGroup, { exact: true })).toBeVisible();
  }

  const breadcrumbJsonLd = page.locator('script[type="application/ld+json"]');
  await expect(breadcrumbJsonLd).toHaveCount(1);
  await expect.poll(() => breadcrumbJsonLd.evaluate((element) => element.textContent)).toContain('"BreadcrumbList"');
});

test("главная сохраняет общие metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/ВЕЛКАР/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://well-car.ru/");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://well-car.ru/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://well-car.ru/images/wellcar-og.png",
  );
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "ВЕЛКАР");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "ru_RU");
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    "https://well-car.ru/images/wellcar-og.png",
  );
});

test("тематическая страница сохраняет навигацию и контакты", async ({ page, isMobile }) => {
  await expect(page.locator('a[href="/tormoznaya-sistema/"]')).toHaveCount(0);
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Написать в MAX", exact: true }).first()).toBeVisible();

  for (const phone of siteConfig.phones) {
    await expect(page.locator(`#contacts a[href="${phone.href}"]`)).toBeVisible();
  }

  const navigation = page.getByRole("navigation", {
    name: isMobile ? "Мобильная навигация" : "Основная навигация",
    exact: true,
  });
  const menu = page.locator("header summary");
  if (isMobile) await menu.click();

  await expect(navigation.getByRole("link", { name: "Подбор", exact: true })).toHaveAttribute("href", "#selection");
  await expect(navigation.getByRole("link", { name: "Контакты", exact: true })).toHaveAttribute("href", "#contacts");
  await navigation.getByRole("link", { name: "Контакты", exact: true }).click();
  await expect(page.locator("#contacts")).toBeInViewport();

  if (isMobile) await expect(navigation).toBeHidden();
});

test("тематическая страница не создаёт горизонтальную прокрутку", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("неизвестный статический маршрут не становится тематической страницей", async ({ request }) => {
  const response = await request.get("/neizvestnaya-kategoriya/");
  expect(response.status()).toBe(404);
});

test("skip-link переводит фокус к содержимому на обеих страницах", async ({ page }) => {
  for (const path of ["/", "/tormoznaya-sistema/"]) {
    await page.goto(path);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const skipLink = page.getByRole("link", { name: "Перейти к содержимому" });

    const hiddenBox = await skipLink.boundingBox();
    expect(hiddenBox).not.toBeNull();
    expect(hiddenBox!.width).toBeLessThanOrEqual(1);
    expect(hiddenBox!.height).toBeLessThanOrEqual(1);
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();
    const focusedBox = await skipLink.boundingBox();
    expect(focusedBox).not.toBeNull();
    expect(focusedBox!.width).toBeGreaterThan(1);
    expect(focusedBox!.height).toBeGreaterThan(1);
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  }
});

test("тематическая страница не создаёт browser errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto("/tormoznaya-sistema/", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("внутренние ссылки Static Export не ведут на 404", async ({ page, request, baseURL }) => {
  const allowedPaths = new Set(["/", "/tormoznaya-sistema/"]);
  const origin = new URL(baseURL!).origin;

  for (const path of ["/", "/tormoznaya-sistema/"]) {
    await page.goto(path);
    const hrefs = await page.locator("a[href]").evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute("href")).filter((href): href is string => href !== null),
    );

    for (const href of hrefs) {
      if (href.startsWith("tel:") || href.startsWith("mailto:") || href.startsWith("#")) {
        continue;
      }

      const url = new URL(href, `${origin}${path}`);
      if (url.origin !== origin) continue;

      url.hash = "";
      expect(allowedPaths.has(url.pathname), `${path} contains unexpected internal link ${url.pathname}`).toBe(true);
      expect((await request.get(url.href)).status(), url.href).toBeLessThan(400);
    }
  }
});

test("sitemap содержит только индексируемые страницы", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const sitemap = await response.text();
  expect(sitemap).toContain("https://well-car.ru/");
  expect(sitemap).toContain("https://well-car.ru/tormoznaya-sistema/");
  expect(sitemap).not.toContain("carousel-preview");
  expect((sitemap.match(/<loc>/g) ?? []).length).toBe(2);
});
