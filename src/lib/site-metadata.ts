import type { Metadata } from "next";

import { siteConfig } from "@/lib/site-config";

export const socialImage = {
  url: "/images/wellcar-og.png",
  width: 1200,
  height: 630,
  alt: "ВЕЛКАР — автозапчасти и моторные масла в Калязине",
} as const;

export const openGraphDefaults = {
  siteName: siteConfig.name,
  locale: "ru_RU",
  type: "website",
  images: [socialImage],
} satisfies NonNullable<Metadata["openGraph"]>;

export const twitterDefaults = {
  card: "summary_large_image",
  images: [socialImage],
} satisfies NonNullable<Metadata["twitter"]>;
