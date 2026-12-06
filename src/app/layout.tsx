import type { Metadata } from "next";
import { Arimo } from "next/font/google";
import "./globals.css";
import SiteFooter from "@/components/site-footer";
import AnalyticsConsent from "@/components/analytics/analytics-consent";
import { siteConfig } from "@/lib/site-config";
import { openGraphDefaults, twitterDefaults } from "@/lib/site-metadata";

const arimo = Arimo({
  subsets: ["latin", "cyrillic"],
  variable: "--font-arimo",
  display: "swap",
});

const title = "ВЕЛКАР — магазин автозапчастей в Калязине";
const description =
  "Магазин автозапчастей ВЕЛКАР в Калязине. Запчасти, автохимия и моторные масла в наличии и на заказ. Масла для автомобилей, мотоциклов, квадроциклов и лодочных моторов.";
export const metadata: Metadata = {
  metadataBase: new URL("https://well-car.ru"),
  title,
  description,
  openGraph: {
    ...openGraphDefaults,
    title,
    description,
    url: siteConfig.url,
  },
  twitter: {
    ...twitterDefaults,
    title,
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className={`${arimo.variable} antialiased`}>
        <AnalyticsConsent />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
