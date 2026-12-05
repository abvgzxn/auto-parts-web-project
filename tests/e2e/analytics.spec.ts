import { expect, test, type Page } from "@playwright/test";

type AnalyticsTestWindow = Window & {
  __metricCalls?: unknown[][];
  ym?: (...args: unknown[]) => void;
};

async function installMetricMock(page: Page) {
  await page.addInitScript(() => {
    const testWindow = window as AnalyticsTestWindow;
    testWindow.__metricCalls = [];
    testWindow.ym = (...args: unknown[]) => testWindow.__metricCalls?.push(args);
  });
}

async function metricCalls(page: Page): Promise<unknown[][]> {
  return page.evaluate(() => (window as AnalyticsTestWindow).__metricCalls ?? []);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("не загружает Метрику до согласия и сохраняет отказ", async ({ page }, testInfo) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("mc.yandex.ru")) requests.push(request.url());
  });

  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toBeVisible();
  const screenshotPath = testInfo.outputPath("analytics-consent.png");
  await page.screenshot({ path: screenshotPath });
  await testInfo.attach("analytics-consent", { path: screenshotPath, contentType: "image/png" });
  await expect(page.locator('script[src*="mc.yandex.ru"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Не разрешать" }).click();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("принимает, изменяет и отзывает согласие без реальных запросов", async ({ page }) => {
  await installMetricMock(page);
  await page.reload();

  await page.getByRole("button", { name: "Разрешить аналитику" }).click();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  await page.getByRole("button", { name: "Настроить аналитику" }).click();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toBeVisible();
  await page.getByRole("button", { name: "Не разрешать" }).click();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  await expect(page.locator('script[src*="mc.yandex.ru"]')).toHaveCount(0);
  expect(await metricCalls(page)).toEqual([]);
});

test("отправляет route_click один раз на каждое явное нажатие", async ({ page }) => {
  await installMetricMock(page);
  await page.reload();
  await page.getByRole("button", { name: "Разрешить аналитику" }).click();

  const routeLink = page.getByRole("link", { name: "Построить маршрут" });
  await routeLink.click();
  await routeLink.click();

  const calls = await metricCalls(page);
  expect(calls.filter((call) => call[1] === "reachGoal" && call[2] === "route_click")).toHaveLength(2);
});

test("отправляет assortment_view один раз при просмотре секции", async ({ page }) => {
  await installMetricMock(page);
  await page.reload();
  await page.getByRole("button", { name: "Разрешить аналитику" }).click();

  const assortment = page.locator("#assortment");
  await assortment.scrollIntoViewIfNeeded();
  await expect.poll(async () => {
    const calls = await metricCalls(page);
    return calls.filter((call) => call[2] === "assortment_view").length;
  }).toBe(1);
  await page.mouse.wheel(0, -2000);
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(100);

  const calls = await metricCalls(page);
  expect(calls.filter((call) => call[2] === "assortment_view")).toHaveLength(1);
});
