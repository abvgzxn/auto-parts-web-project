import type { HeroSlide } from "@/types/hero-slide";
import { siteConfig } from "@/lib/site-config";
import heroBannerContent from "../../content/generated/hero/banner.json";

const editableHeroBanner = {
  id: "batteries",
  eyebrow: "Аккумуляторы в ВЕЛКАР",
  title: heroBannerContent.title,
  accent: "Для легковых автомобилей и мототехники",
  description: heroBannerContent.description,
  imageSrc: heroBannerContent.desktopImage,
  mobileImageSrc: heroBannerContent.mobileImage,
  mobileImageWidth: 640,
  mobileImageHeight: 360,
  imageAlt: heroBannerContent.imageAlt,
  ctaLabel: "Уточнить наличие в MAX",
  ctaHref: siteConfig.maxUrl,
} satisfies HeroSlide;

export const heroSlides: HeroSlide[] = [
  editableHeroBanner,
  {
    id: "wiper-blades",
    eyebrow: "Щётки в ВЕЛКАР",
    title: "Щётки стеклоочистителя",
    accent: "Для современных автомобилей",
    description: "Щётки стеклоочистителя для всех моделей современных автомобилей",
    imageSrc: "/images/hero/wiper-blades-banner.webp",
    mobileImageSrc: "/images/hero/wiper-blades-mobile.webp",
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: "Упаковки щёток стеклоочистителя CarFashion",
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
  {
    id: "bulk-motor-oil",
    eyebrow: "Масло в ВЕЛКАР",
    title: "Моторное масло на розлив",
    accent: "Выгоднее, чем в канистрах",
    description: "Моторное масло на розлив — дешевле, чем в канистрах, при том же качестве",
    imageSrc: "/images/hero/bulk-motor-oil-banner.webp",
    mobileImageSrc: "/images/hero/bulk-motor-oil-mobile.webp",
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: "Бочки моторного масла TEBOIL с кранами для розлива",
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
  {
    id: "winter-fluid",
    eyebrow: "Зимний уход в ВЕЛКАР",
    title: "Реагент низкозамерзающий",
    accent: "5 литров — 150 ₽",
    description: "Реагент низкозамерзающий Frost Clean для зимнего ухода за автомобилем",
    imageSrc: "/images/hero/winter-fluid-banner-v2.webp",
    mobileImageSrc: "/images/hero/winter-fluid-mobile.webp",
    mobileImageWidth: 640,
    mobileImageHeight: 360,
    imageAlt: "Реагент низкозамерзающий Frost Clean объёмом 5 литров",
    ctaLabel: "Уточнить наличие в MAX",
    ctaHref: siteConfig.maxUrl,
  },
] satisfies HeroSlide[];
