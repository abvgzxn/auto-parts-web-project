"use client";

import Script from "next/script";
import { startTransition, useEffect, useState } from "react";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  type AnalyticsConsent,
  initializeYandexMetrika,
  prepareYandexMetrika,
  removeYandexMetrika,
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
  window.dispatchEvent(new CustomEvent(consentChangedEvent, { detail: value }));
}

export default function AnalyticsConsent() {
  const [consent, setConsent] = useState<AnalyticsConsent | "unknown">("unknown");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
      if (saved === "granted" || saved === "denied") {
        startTransition(() => setConsent(saved));
      }
    } catch {
      startTransition(() => setConsent("denied"));
    }

    const openSettings = () => setIsSettingsOpen(true);
    window.addEventListener(settingsEvent, openSettings);
    return () => window.removeEventListener(settingsEvent, openSettings);
  }, []);

  useEffect(() => {
    if (consent === "granted" && canLoadMetrika()) {
      prepareYandexMetrika();
    } else if (consent === "denied") {
      removeYandexMetrika();
    }
  }, [consent]);

  const chooseConsent = (value: AnalyticsConsent) => {
    saveConsent(value);
    setConsent(value);
    setIsSettingsOpen(false);
  };

  const shouldLoadScript = consent === "granted" && canLoadMetrika();
  const showBanner = consent === "unknown" || isSettingsOpen;

  return (
    <>
      {shouldLoadScript ? (
        <Script
          id="wellcar-yandex-metrika"
          src="https://mc.yandex.ru/metrika/tag.js"
          strategy="afterInteractive"
          onLoad={initializeYandexMetrika}
          onReady={initializeYandexMetrika}
        />
      ) : null}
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
