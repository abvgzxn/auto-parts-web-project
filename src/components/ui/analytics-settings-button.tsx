"use client";

export default function AnalyticsSettingsButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("wellcar:open-analytics-settings"))}
      className="inline-flex min-h-11 items-center rounded-sm py-2 text-left underline underline-offset-4 hover:decoration-2"
    >
      Настроить аналитику
    </button>
  );
}
