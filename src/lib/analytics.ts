export const YANDEX_METRIKA_COUNTER_ID = 114886973;
export const ANALYTICS_CONSENT_STORAGE_KEY = "wellcar-analytics-consent";

export type AnalyticsEvent = "route_click" | "assortment_view";
export type AnalyticsConsent = "granted" | "denied";

type YandexMetrikaCall = [number, string, ...unknown[]];
type YandexMetrika = {
  (counterId: number, method: string, ...parameters: unknown[]): void;
  a?: YandexMetrikaCall[];
  l?: number;
};

declare global {
  interface Window {
    ym?: YandexMetrika;
    __wellcarMetrikaInitialized?: boolean;
  }
}

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) === "granted";
  } catch {
    return false;
  }
}

export function sendAnalyticsEvent(event: AnalyticsEvent): boolean {
  if (typeof window === "undefined" || !hasAnalyticsConsent() || typeof window.ym !== "function") {
    return false;
  }

  try {
    window.ym(YANDEX_METRIKA_COUNTER_ID, "reachGoal", event);
    return true;
  } catch {
    return false;
  }
}

export function prepareYandexMetrika(): void {
  if (typeof window === "undefined" || typeof window.ym === "function") return;

  const ym: YandexMetrika = (...args) => {
    ym.a = ym.a ?? [];
    ym.a.push(args);
  };
  ym.a = [];
  ym.l = Date.now();
  window.ym = ym;
}

export function initializeYandexMetrika(): void {
  if (
    typeof window === "undefined" ||
    typeof window.ym !== "function" ||
    window.__wellcarMetrikaInitialized
  ) return;

  window.ym(YANDEX_METRIKA_COUNTER_ID, "init", {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: false,
    ecommerce: false,
    ssr: true,
  });
  window.__wellcarMetrikaInitialized = true;
}

export function removeYandexMetrika(): void {
  if (typeof window === "undefined") return;

  document.querySelectorAll('script[src*="mc.yandex.ru/metrika/tag.js"]').forEach((script) => script.remove());
  delete window.__wellcarMetrikaInitialized;
  delete window.ym;
}
