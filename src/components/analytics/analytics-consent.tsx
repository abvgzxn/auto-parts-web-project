"use client";

import { startTransition, useEffect, useState } from "react";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  allowYandexMetrika,
  blockYandexMetrika,
  type AnalyticsConsent,
  hasMetrikaStarted,
  loadYandexMetrika,
  readAnalyticsConsent,
  setAnalyticsConsent,
} from "@/lib/analytics";

const consentChangedEvent = "wellcar:analytics-consent-changed";
const settingsEvent = "wellcar:open-analytics-settings";

function canLoadMetrika(): boolean {
  if (typeof window === "undefined") return false;

  return [
    "well-car.ru",
    "www.well-car.ru",
    "велкар.рф",
    "xn--80adjue6a.xn--p1ai",
  ].includes(window.location.hostname);
}

function saveConsent(value: AnalyticsConsent): void {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, value);
  } catch {
    // If storage is unavailable, the choice applies to this page view only.
  }
}

export default function AnalyticsConsent() {
  const [consent, setConsent] = useState<AnalyticsConsent | "unknown">("unknown");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    const saved = readAnalyticsConsent();
    startTransition(() => setConsent(saved));
    if (saved !== "unknown") {
      window.dispatchEvent(new CustomEvent(consentChangedEvent, { detail: saved }));
    }

    const openSettings = () => setIsSettingsOpen(true);
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ANALYTICS_CONSENT_STORAGE_KEY && event.key !== null) return;

      const nextConsent: AnalyticsConsent | "unknown" =
        event.newValue === "granted" || event.newValue === "denied" ? event.newValue : "unknown";
      setAnalyticsConsent(nextConsent);
      setConsent(nextConsent);
      window.dispatchEvent(new CustomEvent(consentChangedEvent, { detail: nextConsent }));

      if (nextConsent === "granted" && canLoadMetrika()) {
        allowYandexMetrika();
        loadYandexMetrika();
      } else {
        const shouldReload = hasMetrikaStarted();
        blockYandexMetrika();
        if (shouldReload) window.location.reload();
      }
    };
    window.addEventListener(settingsEvent, openSettings);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(settingsEvent, openSettings);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    if (consent === "granted" && canLoadMetrika()) {
      allowYandexMetrika();
      loadYandexMetrika();
    }
  }, [consent]);

  const chooseConsent = (value: AnalyticsConsent) => {
    const shouldReload = value === "denied" && hasMetrikaStarted();
    setAnalyticsConsent(value);
    saveConsent(value);
    setConsent(value);
    setIsSettingsOpen(false);
    window.dispatchEvent(new CustomEvent(consentChangedEvent, { detail: value }));

    if (value === "granted" && canLoadMetrika()) {
      allowYandexMetrika();
      loadYandexMetrika();
    } else {
      blockYandexMetrika();
      if (shouldReload) window.location.reload();
    }
  };

  const showBanner = consent === "unknown" || isSettingsOpen;

  return (
    <>
      {showBanner ? (
        <section
          aria-label="Настройки аналитики"
          className="pointer-events-none fixed inset-x-3 top-3 z-50 rounded-xl border border-border bg-white p-4 text-foreground shadow-xl sm:inset-x-auto sm:right-6 sm:top-auto sm:bottom-6 sm:w-[min(30rem,calc(100vw-3rem))] sm:p-5"
        >
          <h2 className="text-lg font-bold text-brand-navy">Настройки аналитики</h2>
          <p className="mt-2 text-sm leading-5 text-muted">
            Мы используем Яндекс Метрику только с вашего согласия, чтобы понимать,
            какие разделы сайта полезны. Контактные данные, VIN и переписка не передаются.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => chooseConsent("granted")}
              className="pointer-events-auto min-h-11 rounded-lg bg-brand-navy px-4 py-2 font-semibold text-white hover:bg-[#003653] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
            >
              Разрешить аналитику
            </button>
            <button
              type="button"
              onClick={() => chooseConsent("denied")}
              className="pointer-events-auto min-h-11 rounded-lg border border-border px-4 py-2 font-semibold text-brand-navy hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
            >
              Не разрешать
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}

export { consentChangedEvent };
