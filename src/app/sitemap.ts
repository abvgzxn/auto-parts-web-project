import type { MetadataRoute } from "next";
import { assortmentPages } from "@/data/assortment-pages";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://well-car.ru/" },
    ...assortmentPages.map((page) => ({
      url: `https://well-car.ru/${page.slug}/`,
    })),
  ];
}
