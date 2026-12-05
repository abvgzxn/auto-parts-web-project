import type { AssortmentPage } from "@/types/assortment-page";

export const assortmentPages = [
  {
    slug: "tormoznaya-sistema",
    directionName: "Тормозная система",
    h1: "Тормозные колодки, диски и сопутствующие товары в Калязине",
    title: "Тормозные колодки и диски в Калязине — Велкар",
    description:
      "Передние и задние тормозные колодки, диски, ремкомплекты суппортов и барабанных тормозов в магазине Велкар в Калязине. Подбор запчастей по VIN.",
    intro:
      "Подберём детали тормозной системы по марке автомобиля и VIN. Уточните совместимость, наличие и возможность заказа.",
    groups: [
      {
        title: "Тормозные колодки",
        items: ["Передние тормозные колодки", "Задние тормозные колодки"],
      },
      {
        title: "Тормозные диски",
        items: ["Передние тормозные диски", "Задние тормозные диски"],
      },
      {
        title: "Ремкомплекты суппортов",
        items: [
          "Ремкомплекты передних суппортов",
          "Ремкомплекты задних суппортов",
        ],
      },
      {
        title: "Барабанные тормоза",
        items: ["Ремкомплекты задних барабанных колодок"],
      },
    ],
    relatedSlugs: [],
  },
] satisfies readonly AssortmentPage[];

export function getAssortmentPage(slug: string): AssortmentPage | undefined {
  return assortmentPages.find((page) => page.slug === slug);
}
