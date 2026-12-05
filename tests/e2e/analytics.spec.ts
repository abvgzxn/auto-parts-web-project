import { expect, test, type Browser, type Page } from "@playwright/test";

const productionOrigin = "http://well-car.ru:3000";
const metrikaUrl = "**://mc.yandex.ru/**";

type AnalyticsTestWindow = Window & {
  __metricCalls?: unknown[][];
};

type MetricRuntimeOptions = {
  delayMs?: number;
};

async function openProduction(page: Page) {
  await page.goto(`${productionOrigin}/`);
}

async function installMetricRuntime(page: Page, options: MetricRuntimeOptions = {}) {
  await page.addInitScript(() => {
    const testWindow = window as AnalyticsTestWindow;
    testWindow.__metricCalls = [];
  });
  await page.route(metrikaUrl, async (route) => {
    const url = route.request().url();
    if (url.endsWith("/metrika/tag.js")) {
      if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: `
          window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
          var queued = window.ym.a || [];
          window.__metricRuntimeStarted = true;
          window.ym = function () {
            window.__metricCalls.push(Array.from(arguments));
          };
          queued.forEach(function (args) { window.ym.apply(window, args); });
          window.__metricRuntimeTimer = setInterval(function () {
            if (!window.disableYaCounter114886973) {
              fetch('https://mc.yandex.ru/mock-runtime', { mode: 'no-cors' }).catch(function () {});
            }
          }, 50);
        `,
      });
      return;
    }
    await route.fulfill({ status: 204, body: "" });
  });
}

async function metricCalls(page: Page): Promise<unknown[][]> {
  return page.evaluate(() => (window as AnalyticsTestWindow).__metricCalls ?? []);
}

async function clickConsent(page: Page, name: "Разрешить аналитику" | "Не разрешать") {
  await page.getByRole("button", { name }).click();
}

test("не загружает Метрику до согласия и сохраняет отказ", async ({ page }, testInfo) => {
  const requests: string[] = [];
  await installMetricRuntime(page);
  page.on("request", (request) => {
    if (request.url().includes("mc.yandex.ru")) requests.push(request.url());
  });
  await openProduction(page);

  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toBeVisible();
  const screenshotPath = testInfo.outputPath("analytics-consent.png");
  await page.screenshot({ path: screenshotPath, fullPage: false });
  await testInfo.attach("analytics-consent", { path: screenshotPath, contentType: "image/png" });
  await expect(page.locator('script[src*="mc.yandex.ru"]')).toHaveCount(0);
  await clickConsent(page, "Не разрешать");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("загружает API асинхронно и инициализирует счётчик один раз", async ({ page }) => {
  await installMetricRuntime(page, { delayMs: 150 });
  await openProduction(page);
  await clickConsent(page, "Разрешить аналитику");

  await expect.poll(async () => (await metricCalls(page)).filter((call) => call[1] === "init")).toHaveLength(1);
  expect((await metricCalls(page)).filter((call) => call[1] === "init")).toHaveLength(1);
});

test("route_click отправляется только для явного построения маршрута", async ({ page }) => {
  await installMetricRuntime(page);
  await openProduction(page);
  await clickConsent(page, "Разрешить аналитику");
  await expect.poll(async () => (await metricCalls(page)).some((call) => call[1] === "init")).toBe(true);

  await page.getByRole("link", { name: "Построить маршрут" }).click({ noWaitAfter: true });
  await page.getByRole("link", { name: "Открыть в Яндекс Картах" }).first().evaluate((link) => link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));

  const routeCalls = (await metricCalls(page)).filter((call) => call[1] === "reachGoal" && call[2] === "route_click");
  expect(routeCalls).toHaveLength(1);
});

test("повторно проверяет видимость после согласия и не отправляет до него", async ({ page }) => {
  await installMetricRuntime(page);
  await openProduction(page);
  await page.locator("#assortment article").first().scrollIntoViewIfNeeded();
  expect((await metricCalls(page)).filter((call) => call[2] === "assortment_view")).toHaveLength(0);

  await clickConsent(page, "Разрешить аналитику");
  await expect.poll(async () => (await metricCalls(page)).filter((call) => call[2] === "assortment_view")).toHaveLength(1);
  await page.mouse.wheel(0, -2000);
  await page.mouse.wheel(0, 2000);
  expect((await metricCalls(page)).filter((call) => call[2] === "assortment_view")).toHaveLength(1);
});

test("отправляет assortment_view при сохранённом согласии после загрузки страницы", async ({ page }) => {
  await installMetricRuntime(page);
  await openProduction(page);
  await page.evaluate(() => localStorage.setItem("wellcar-analytics-consent", "granted"));
  await page.reload();
  await page.locator("#assortment article").first().scrollIntoViewIfNeeded();
  await expect.poll(async () => (await metricCalls(page)).filter((call) => call[2] === "assortment_view")).toHaveLength(1);
});

test("достигает assortment_view на контрольных ширинах", async ({ browser }: { browser: Browser }) => {
  for (const width of [320, 390, 430, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();
    await installMetricRuntime(page);
    await openProduction(page);
    await clickConsent(page, "Разрешить аналитику");
    await page.locator("#assortment article").first().scrollIntoViewIfNeeded();
    await expect.poll(async () => (await metricCalls(page)).filter((call) => call[2] === "assortment_view")).toHaveLength(1);
    const ratio = await page.locator("#assortment article").first().evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const visible = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
      return visible / rect.height;
    });
    expect(ratio).toBeGreaterThanOrEqual(0.5);
    await context.close();
  }
});

test("отзыв во время загрузки блокирует библиотеку и не оставляет script", async ({ page }) => {
  await installMetricRuntime(page, { delayMs: 500 });
  await openProduction(page);
  await clickConsent(page, "Разрешить аналитику");
  await page.getByRole("button", { name: "Настроить аналитику" }).click();
  await clickConsent(page, "Не разрешать");
  await page.waitForLoadState("load");
  await expect(page.locator('script[src*="mc.yandex.ru"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
});

test("отзыв после загрузки останавливает собственные события и grant после reload работает", async ({ page }) => {
  const requests: string[] = [];
  await installMetricRuntime(page);
  page.on("request", (request) => {
    if (request.url().includes("mc.yandex.ru")) requests.push(request.url());
  });
  await openProduction(page);
  await clickConsent(page, "Разрешить аналитику");
  await expect.poll(async () => requests.length).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Настроить аналитику" }).click();
  await clickConsent(page, "Не разрешать");
  await page.waitForLoadState("load");
  const requestsAfterRevoke = requests.length;
  await page.waitForTimeout(200);
  expect(requests.length).toBe(requestsAfterRevoke);
  expect(await metricCalls(page)).toEqual([]);

  await page.getByRole("button", { name: "Настроить аналитику" }).click();
  await clickConsent(page, "Разрешить аналитику");
  await expect.poll(async () => (await metricCalls(page)).filter((call) => call[1] === "init")).toHaveLength(1);
});

test("синхронизирует решение между вкладками", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await openProduction(first);
  await openProduction(second);
  await clickConsent(first, "Не разрешать");
  await expect(second.getByRole("heading", { name: "Настройки аналитики" })).toHaveCount(0);
  await first.close();
  await second.close();
});

test("сохраняет выбор на текущую страницу при недоступном localStorage", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("storage disabled");
      },
    });
  });
  await installMetricRuntime(page);
  await openProduction(page);
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toBeVisible();
  await clickConsent(page, "Разрешить аналитику");
  await expect.poll(async () => (await metricCalls(page)).filter((call) => call[1] === "init")).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Настройки аналитики" })).toBeVisible();
  await expect(page.locator('script[src*="mc.yandex.ru"]')).toHaveCount(0);
});
