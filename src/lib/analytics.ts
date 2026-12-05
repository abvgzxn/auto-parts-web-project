export const YANDEX_METRIKA_COUNTER_ID = 114886973;
export const ANALYTICS_CONSENT_STORAGE_KEY = "wellcar-analytics-consent";
export const METRIKA_READY_EVENT = "wellcar:metrika-ready";

export type AnalyticsEvent = "route_click" | "assortment_view";
export type AnalyticsConsent = "granted" | "denied";

type YandexMetrikaCall = [number, string, ...unknown[]];
type YandexMetrika = {
  (counterId: number, method: string, ...parameters: unknown[]): void;
  a?: YandexMetrikaCall[];
  l?: number;
};

type MetrikaLoadState = "idle" | "loading" | "ready" | "blocked";

let analyticsConsent: AnalyticsConsent | "unknown" = "unknown";
let metrikaLoadState: MetrikaLoadState = "idle";
let metrikaGeneration = 0;
let pendingEvents: AnalyticsEvent[] = [];

const disableMetrikaKey = `disableYaCounter${YANDEX_METRIKA_COUNTER_ID}` as const;

declare global {
  interface Window {
    ym?: YandexMetrika;
    __wellcarMetrikaInitialized?: boolean;
    [disableMetrikaKey]?: boolean;
  }
}

export function getAnalyticsConsent(): AnalyticsConsent | "unknown" {
  return analyticsConsent;
}

export function readAnalyticsConsent(): AnalyticsConsent | "unknown" {
  if (typeof window === "undefined") return "unknown";
  try {
    const saved = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    analyticsConsent = saved === "granted" || saved === "denied" ? saved : "unknown";
  } catch {
    analyticsConsent = "unknown";
  }
  return analyticsConsent;
}

export function setAnalyticsConsent(value: AnalyticsConsent | "unknown"): void {
  analyticsConsent = value;
  if (value !== "granted") pendingEvents = [];
}

export function hasAnalyticsConsent(): boolean {
  return analyticsConsent === "granted";
}

function sendEventNow(event: AnalyticsEvent): boolean {
  if (typeof window === "undefined" || typeof window.ym !== "function") return false;

  try {
    window.ym(YANDEX_METRIKA_COUNTER_ID, "reachGoal", event);
    return true;
  } catch {
    return false;
  }
}

export function sendAnalyticsEvent(event: AnalyticsEvent): boolean {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return false;
  if (metrikaLoadState !== "ready") {
    pendingEvents.push(event);
    return true;
  }
  return sendEventNow(event);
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
    !hasAnalyticsConsent() ||
    typeof window.ym !== "function" ||
    window.__wellcarMetrikaInitialized ||
    window[disableMetrikaKey]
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
  metrikaLoadState = "ready";
  const queuedEvents = pendingEvents;
  pendingEvents = [];
  queuedEvents.forEach(sendEventNow);
  window.dispatchEvent(new Event(METRIKA_READY_EVENT));
}

export function loadYandexMetrika(): void {
  if (
    typeof window === "undefined" ||
    !hasAnalyticsConsent() ||
    metrikaLoadState === "loading" ||
    metrikaLoadState === "ready"
  ) return;

  metrikaLoadState = "loading";
  const generation = ++metrikaGeneration;
  prepareYandexMetrika();
  const script = document.createElement("script");
  script.id = "wellcar-yandex-metrika";
  script.async = true;
  script.src = "https://mc.yandex.ru/metrika/tag.js";
  script.onload = () => {
    if (generation !== metrikaGeneration || !hasAnalyticsConsent()) return;
    initializeYandexMetrika();
  };
  script.onerror = () => {
    if (generation === metrikaGeneration) metrikaLoadState = "idle";
  };
  document.head.appendChild(script);
}

export function allowYandexMetrika(): void {
  if (typeof window === "undefined") return;
  delete window[disableMetrikaKey];
  if (metrikaLoadState === "blocked") metrikaLoadState = "idle";
}

export function hasMetrikaStarted(): boolean {
  return metrikaLoadState === "loading" || metrikaLoadState === "ready";
}

export function blockYandexMetrika(): void {
  if (typeof window === "undefined") return;

  window[disableMetrikaKey] = true;
  metrikaGeneration += 1;
  metrikaLoadState = "blocked";
  pendingEvents = [];
  document.querySelectorAll('script[src*="mc.yandex.ru/metrika/tag.js"]').forEach((script) => script.remove());
  delete window.__wellcarMetrikaInitialized;
  delete window.ym;
}
