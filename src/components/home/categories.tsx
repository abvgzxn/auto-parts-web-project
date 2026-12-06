"use client";

import { useEffect, useRef } from "react";
import AssortmentCard from "@/components/ui/assortment-card";
import type { Category } from "@/types/category";
import { hasAnalyticsConsent, METRIKA_READY_EVENT, sendAnalyticsEvent } from "@/lib/analytics";
import { consentChangedEvent } from "@/components/analytics/analytics-consent";

const categories: Category[] = [
  {
    id: "parts",
    title: "Запчасти для иномарок",
    description: "Фильтры, свечи, ремни, тормозные колодки и детали подвески для распространённых иномарок.",
    links: [
      { href: "/tormoznaya-sistema/", label: "Тормозная система" },
      { href: "/podveska/", label: "Подвеска и рулевое управление" },
      { href: "/rashodniki/", label: "Фильтры и расходники" },
      { href: "/remni-i-roliki/", label: "Ремни и ролики" },
    ],
  },
  {
    id: "equipment",
    title: "Для мототехники и лодочных моторов",
    description: "Масла и расходники для лодочных моторов, мотоциклов, квадроциклов и зимней техники.",
    links: [
      { href: "/akkumulyatory/", label: "Аккумуляторы для мототехники" },
      { href: "/mototehnika/", label: "Масла и расходники для мототехники" },
    ],
  },
  {
    id: "oils",
    title: "Автомасла",
    description: "Масла для двигателя, ГУР, КП и АКПП. Большой ассортимент моторных масел в наличии.",
    links: [{ href: "/masla/", label: "Моторные и трансмиссионные масла" }],
  },
  {
    id: "to-order",
    title: "Шины и диски",
    description: "Шины и диски в наличии и под заказ. Конкретные позиции уточняйте у менеджеров по телефону или в чате.",
  },
  {
    id: "garden",
    title: "Для садовой техники",
    description: "Масла и свечи для триммеров и газонокосилок.",
  },
  {
    id: "trailers",
    title: "Для прицепов",
    description: "Запчасти для автомобильных и лодочных прицепов.",
  },
  {
    id: "accessories",
    title: "Инструмент и аксессуары",
    description: "Автоинструмент, автоаксессуары, автосвет, автозвук и автостёкла.",
    links: [
      { href: "/avtoaksessuary/", label: "Автоаксессуары" },
      { href: "/avtosvet/", label: "Автомобильное освещение" },
    ],
  },
  {
    id: "chemicals",
    title: "Автохимия",
    description: "Большой выбор автохимии для вашего автомобиля.",
    links: [{ href: "/avtohimiya/", label: "Автохимия и технические смазки" }],
  },
];

export default function Categories() {
  const firstCardRef = useRef<HTMLElement>(null);
  const hasSentView = useRef(false);

  useEffect(() => {
    const target = firstCardRef.current;
    if (!target) return;

    const isHalfVisible = () => {
      const { top, bottom, height } = target.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(bottom, window.innerHeight) - Math.max(top, 0));
      return height > 0 && visibleHeight / height >= 0.5;
    };
    const sendViewIfVisible = () => {
      if (!hasSentView.current && hasAnalyticsConsent() && isHalfVisible() && sendAnalyticsEvent("assortment_view")) {
        hasSentView.current = true;
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry && entry.intersectionRatio >= 0.5) sendViewIfVisible();
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(target);

    const handleConsentChange = () => sendViewIfVisible();
    window.addEventListener(consentChangedEvent, handleConsentChange);
    window.addEventListener(METRIKA_READY_EVENT, handleConsentChange);
    sendViewIfVisible();
    return () => {
      observer.disconnect();
      window.removeEventListener(consentChangedEvent, handleConsentChange);
      window.removeEventListener(METRIKA_READY_EVENT, handleConsentChange);
    };
  }, []);

  return (
    <section
      id="assortment"
      className="assortment-brand-border"
      aria-labelledby="categories-title"
    >
      <h2
        id="categories-title"
        className="text-3xl font-bold text-brand-navy"
      >
        Ассортимент ВЕЛКАР
      </h2>

      <p className="mt-4 max-w-2xl text-muted">
        Запчасти, моторные масла и расходные материалы
        для автомобилей и другой техники. Наличие конкретного товара
        уточняйте у продавца.
      </p>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {categories.map((category) => (
          <AssortmentCard
            key={category.id}
            category={category}
            articleRef={category.id === categories[0].id ? firstCardRef : undefined}
          />
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-sm leading-6 text-muted">
        Некоторые товары доступны под заказ с доставкой от одного дня.
        Возможность заказа и точный срок поставки уточняйте у продавца.
      </p>
      <a href="#selection" className="mt-4 inline-flex min-h-12 items-center font-semibold text-brand-navy underline underline-offset-4">
        Связаться с магазином
      </a>
    </section>
  );
}
