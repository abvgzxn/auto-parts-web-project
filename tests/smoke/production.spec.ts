import { expect, test } from "@playwright/test";

test("production HTTPS pages and primary resources are available", async ({ page, request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const failures: string[] = [];

  page.on("requestfailed", requestEvent => {
    if (requestEvent.url() !== `${origin}/` && requestEvent.resourceType() !== "document" && new URL(requestEvent.url()).origin === origin) {
      failures.push(`${requestEvent.url()} (${requestEvent.failure()?.errorText})`);
    }
  });

  const response = await page.goto("/", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/ВЕЛКАР/);

  const sameOriginResources = await page.locator("link[href], script[src], img[src]").evaluateAll(elements =>
    elements.map(element => {
      const value = element.getAttribute("href") ?? element.getAttribute("src");
      return value ? new URL(value, location.href).href : null;
    }).filter((url): url is string => url !== null && new URL(url).origin === location.origin),
  );
  for (const resource of [...new Set(sameOriginResources)]) {
    expect((await request.get(resource)).status(), resource).toBeLessThan(400);
  }
  expect(failures, "same-origin resource failures").toEqual([]);
});

test("robots and sitemap are published", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap: https://well-car.ru/sitemap.xml");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("https://well-car.ru/");
});

test("HTTP redirects to HTTPS", async ({ request }) => {
  const response = await request.get("http://well-car.ru/", { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(response.headers().location).toMatch(/^https:\/\//);
});
