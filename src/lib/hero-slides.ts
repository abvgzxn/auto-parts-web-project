import type { HeroSlide } from "@/types/hero-slide";
import { siteConfig } from "@/lib/site-config";
import batteriesContent from "../../content/generated/hero/banner.json";
import wiperBladesContent from "../../content/generated/hero/wiper-blades.json";
import bulkMotorOilContent from "../../content/generated/hero/bulk-motor-oil.json";
import winterFluidContent from "../../content/generated/hero/winter-fluid.json";

const editableHeroBanner = {
  id: "batteries",
  eyebrow: "Аккумуляторы в ВЕЛКАР",
  title: batteriesContent.title,
  accent: "Для легковых автомобилей и мототехники",
  description: batteriesContent.description,
  imageSrc: batteriesContent.desktopImage,
  mobileImageSrc: batteriesContent.mobileImage,
  mobileImageWidth: 640,
  mobileImageHeight: 360,
  imageAlt: batteriesContent.imageAlt,
  ctaLabel: "Уточнить наличие в MAX",
  ctaHref: siteConfig.maxUrl,
} satisfies HeroSlide;

export const heroSlides: HeroSlide[] = [
  editableHeroBanner,
  {
    id: "wiper-blades",
    eyebrow: "Щётки в ВЕЛКАР",
    title: wiperBladesContent.title,
    accent: "Для современных автомобилей",
    description: wiperBladesContent.description,
    imageSrc: wiperBladesContent.desktopImage,
    mobileImageSrc: wiperBladesContent.mobileImage,
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: wiperBladesContent.imageAlt,
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
  {
    id: "bulk-motor-oil",
    eyebrow: "Масло в ВЕЛКАР",
    title: bulkMotorOilContent.title,
    accent: "Выгоднее, чем в канистрах",
    description: bulkMotorOilContent.description,
    imageSrc: bulkMotorOilContent.desktopImage,
    mobileImageSrc: bulkMotorOilContent.mobileImage,
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: bulkMotorOilContent.imageAlt,
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
  {
    id: "winter-fluid",
    eyebrow: "Зимний уход в ВЕЛКАР",
    title: winterFluidContent.title,
    accent: "5 литров — 150 ₽",
    description: winterFluidContent.description,
    imageSrc: winterFluidContent.desktopImage,
    mobileImageSrc: winterFluidContent.mobileImage,
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: winterFluidContent.imageAlt,
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
] satisfies HeroSlide[];
