import { expect, test } from "@playwright/test";
import { siteConfig } from "../../src/lib/site-config";

const pages = [
  {
    path: "/tormoznaya-sistema/",
    title: "Тормозные колодки и диски в Калязине — Велкар",
    description:
      "Передние и задние тормозные колодки, диски, ремкомплекты суппортов и барабанных тормозов в магазине Велкар в Калязине. Подбор запчастей по VIN.",
    h1: "Тормозные колодки, диски и сопутствующие товары в Калязине",
    products: [
      "Передние тормозные колодки",
      "Задние тормозные колодки",
      "Передние тормозные диски",
      "Задние тормозные диски",
      "Ремкомплекты передних суппортов",
      "Ремкомплекты задних суппортов",
      "Ремкомплекты задних барабанных колодок",
    ],
  },
  {
    path: "/masla/",
    title: "Моторные и трансмиссионные масла в Калязине — Велкар",
    description:
      "Моторные масла, масла для механических и автоматических коробок передач, жидкости ГУР в магазине Велкар в Калязине. Помощь в подборе масла для автомобиля.",
    h1: "Моторные и трансмиссионные масла в Калязине",
    products: [
      "Моторные масла",
      "Масла для механических коробок передач",
      "Масла для автоматических коробок передач",
      "Жидкости гидроусилителя руля",
    ],
  },
  {
    path: "/podveska/",
    title: "Запчасти подвески и рулевого управления в Калязине — Велкар",
    description:
      "Амортизаторы, пружины, шаровые опоры, сайлентблоки, рулевые тяги, наконечники и ступичные подшипники в магазине Велкар. Подбор запчастей по VIN.",
    h1: "Детали подвески и рулевого управления в Калязине",
    products: [
      "Передние амортизаторы",
      "Задние амортизаторы",
      "Передние пружины",
      "Задние пружины",
      "Опоры передних амортизаторов",
      "Подшипники опор передних амортизаторов",
      "Шаровые опоры",
      "Сайлентблоки передних рычагов",
      "Сайлентблоки задних рычагов",
      "Стойки переднего стабилизатора",
      "Стойки заднего стабилизатора",
      "Втулки переднего стабилизатора",
      "Втулки заднего стабилизатора",
      "Рулевые наконечники",
      "Рулевые тяги",
      "Подшипники ступиц колёс",
      "Комплекты ШРУСов",
      "Пыльники ШРУСов",
    ],
  },
  {
    path: "/rashodniki/",
    title: "Автомобильные фильтры и свечи зажигания в Калязине — Велкар",
    description:
      "Масляные, воздушные и топливные фильтры, свечи зажигания и термостаты в магазине Велкар в Калязине. Подбор по автомобилю и VIN.",
    h1: "Автомобильные фильтры, свечи зажигания и расходники в Калязине",
    products: [
      "Масляные фильтры",
      "Воздушные фильтры",
      "Топливные фильтры",
      "Свечи зажигания",
      "Термостаты",
    ],
  },
  {
    path: "/akkumulyatory/",
    title: "Аккумуляторы для автомобилей и мототехники в Калязине — Велкар",
    description:
      "Аккумуляторы для европейских, японских и китайских автомобилей, квадроциклов и снегоходов. Подбор АКБ в магазине Велкар в Калязине.",
    h1: "Автомобильные аккумуляторы и АКБ для мототехники в Калязине",
    products: [
      "Автомобильные аккумуляторы",
      "Аккумуляторы для европейских автомобилей",
      "Аккумуляторы для японских автомобилей",
      "Аккумуляторы для китайских автомобилей",
      "Аккумуляторы для квадроциклов и снегоходов",
    ],
  },
  {
    path: "/remni-i-roliki/",
    title: "Ремни ГРМ, приводные ремни и ролики в Калязине — Велкар",
    description:
      "Комплекты ремней ГРМ, натяжные ролики, клиновые и поликлиновые ремни. Подбор запчастей по автомобилю и VIN в магазине Велкар.",
    h1: "Ремни ГРМ, приводные ремни и ролики в Калязине",
    products: [
      "Ремни ГРМ",
      "Комплекты ремней ГРМ",
      "Натяжные ролики ремней ГРМ",
      "Натяжные ролики приводных ремней",
      "Клиновые и поликлиновые ремни",
    ],
  },
  {
    path: "/avtohimiya/",
    title: "Автохимия и технические смазки в Калязине — Велкар",
    description:
      "Антикор, антигравий, герметики, присадки, очистители, полироли и технические смазки в магазине Велкар в Калязине.",
    h1: "Автохимия, технические смазки и средства ухода за автомобилем в Калязине",
    products: [
      "Антигравий",
      "Антикор",
      "Антикоррозионные составы",
      "Герметики системы охлаждения",
      "Герметики для прокладок",
      "Герметики для устранения течи радиатора",
      "Полироли кузова",
      "Полироли торпеды",
      "Присадки в двигатель",
      "Присадки в МКПП",
      "Присадки в АКПП",
      "Промывочное масло",
      "Пенные очистители двигателя",
      "Пенные очистители салона",
      "Очистители инжектора",
      "Очистители топливной системы",
      "Очистители кондиционера",
      "Проникающие смазки",
      "Жидкий ключ",
      "Смазки для крестовин",
      "Смазки для подшипников",
      "Литиевые смазки",
      "Литол",
      "Медные смазки",
      "Силиконовые смазки",
      "Смазки для ШРУСов",
      "Смазки для суппортов",
      "Быстрый старт",
      "Размораживатели замков",
      "Автошампуни",
    ],
  },
  {
    path: "/avtosvet/",
    title: "Автомобильные лампы и автосвет в Калязине — Велкар",
    description:
      "Галогенные и светодиодные автомобильные лампы, комплекты ламп головного света, габаритные и салонные лампы в магазине Велкар.",
    h1: "Автомобильные лампы и автосвет в Калязине",
    products: [
      "Галогенные лампы",
      "Светодиодные лампы",
      "Комплекты светодиодных ламп головного света",
      "Габаритные лампы",
      "Салонные лампы",
    ],
  },
  {
    path: "/avtoaksessuary/",
    title: "Автоаксессуары и щётки стеклоочистителя в Калязине — Велкар",
    description:
      "Щётки стеклоочистителя, щётки для снега со скребком, щётки и губки для мойки автомобиля в магазине Велкар в Калязине.",
    h1: "Автоаксессуары и щётки стеклоочистителя в Калязине",
    products: [
      "Щётки стеклоочистителя",
      "Щётки для снега со скребком",
      "Щётки для мытья автомобиля",
      "Губки для мытья автомобиля",
    ],
  },
  {
    path: "/mototehnika/",
    title: "Масла и расходники для мототехники и лодочных моторов — Велкар",
    description:
      "Свечи зажигания, масляные фильтры, масла и смазки для мототехники, квадроциклов, снегоходов и лодочных моторов в Калязине.",
    h1: "Масла, свечи и расходники для мототехники и лодочных моторов в Калязине",
    products: [
      "Свечи зажигания для мототехники",
      "Свечи зажигания для лодочных моторов",
      "Свечи зажигания для квадроциклов",
      "Свечи зажигания для снегоходов",
      "Масляные фильтры для лодочных моторов",
      "Масляные фильтры для снегоходов",
      "Масляные фильтры для квадроциклов",
      "Масла для лодочных моторов",
      "Масла для квадроциклов",
      "Масла для снегоходов",
      "Смазки для лодочных моторов",
      "Смазки для снегоходов",
    ],
  },
] as const;

const pagePaths = pages.map(({ path }) => path);
const allowedPaths = new Set(["/", ...pagePaths]);

test("все тематические страницы содержат SEO-контент и BreadcrumbList", async ({ page }) => {
  for (const pageData of pages) {
    const response = await page.goto(pageData.path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(pageData.title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", pageData.description);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://well-car.ru${pageData.path}`,
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `https://well-car.ru${pageData.path}`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", pageData.title);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      "content",
      pageData.description,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      "https://well-car.ru/images/wellcar-og.png",
    );
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "ВЕЛКАР");
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "ru_RU");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", pageData.title);
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute(
      "content",
      pageData.description,
    );
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      "content",
      "https://well-car.ru/images/wellcar-og.png",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pageData.h1);
    await expect(page.getByRole("navigation", { name: "Хлебные крошки" })).toContainText("Главная");

    for (const product of pageData.products) {
      await expect(page.getByText(product, { exact: true }).first()).toBeVisible();
    }

    const breadcrumbJsonLd = page.locator('script[type="application/ld+json"]');
    await expect(breadcrumbJsonLd).toHaveCount(1);
    await expect.poll(() => breadcrumbJsonLd.evaluate((element) => element.textContent)).toContain('"BreadcrumbList"');
  }
});

test("главная сохраняет общие metadata и ведёт на все тематические направления", async ({ page }) => {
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

  for (const path of pagePaths) {
    await expect(page.locator(`a[href="${path}"]`)).toBeVisible();
  }
});

test("тематические страницы сохраняют навигацию, контакты и полезные related links", async ({ page, isMobile }) => {
  const expectedRelated = new Map<string, readonly string[]>([
    ["/tormoznaya-sistema/", ["/podveska/"]],
    ["/masla/", ["/rashodniki/"]],
    ["/podveska/", ["/tormoznaya-sistema/"]],
    ["/rashodniki/", ["/masla/"]],
    ["/akkumulyatory/", ["/rashodniki/"]],
    ["/remni-i-roliki/", ["/podveska/"]],
    ["/avtohimiya/", ["/avtoaksessuary/"]],
    ["/avtosvet/", ["/avtoaksessuary/"]],
    ["/avtoaksessuary/", ["/avtohimiya/"]],
    ["/mototehnika/", ["/masla/", "/akkumulyatory/", "/rashodniki/"]],
  ]);

  for (const path of pagePaths) {
    await page.goto(path);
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
    for (const relatedPath of expectedRelated.get(path) ?? []) {
      await expect(page.locator(`a[href="${relatedPath}"]`)).toBeVisible();
    }
    if (isMobile) {
      await menu.click();
      await expect(navigation).toBeHidden();
    }
  }
});

test("skip-link переводит фокус к содержимому на главной и всех тематических страницах", async ({ page }) => {
  for (const path of ["/", ...pagePaths]) {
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
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  }
});

test("тематические страницы не создают browser errors и горизонтальную прокрутку", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  for (const path of pagePaths) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("внутренние ссылки Static Export не ведут на 404", async ({ page, request, baseURL }) => {
  const origin = new URL(baseURL!).origin;

  for (const path of ["/", ...pagePaths]) {
    await page.goto(path);
    const hrefs = await page.locator("a[href]").evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute("href")).filter((href): href is string => href !== null),
    );

    for (const href of hrefs) {
      if (href.startsWith("tel:") || href.startsWith("mailto:") || href.startsWith("#")) continue;
      const url = new URL(href, `${origin}${path}`);
      if (url.origin !== origin) continue;
      url.hash = "";
      expect(allowedPaths.has(url.pathname), `${path} contains unexpected internal link ${url.pathname}`).toBe(true);
      expect((await request.get(url.href)).status(), url.href).toBeLessThan(400);
    }
  }
});

test("неизвестный статический маршрут не становится тематической страницей", async ({ request }) => {
  const response = await request.get("/neizvestnaya-kategoriya/");
  expect(response.status()).toBe(404);
});

test("sitemap содержит ровно одиннадцать индексируемых страниц", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const sitemap = await response.text();
  for (const path of ["/", ...pagePaths]) expect(sitemap).toContain(`https://well-car.ru${path}`);
  expect(sitemap).not.toContain("carousel-preview");
  expect((sitemap.match(/<loc>/g) ?? []).length).toBe(11);
});
