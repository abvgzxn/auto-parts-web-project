import Link from "next/link";

import AssortmentGroupCard from "@/components/assortment/assortment-group-card";
import Breadcrumbs from "@/components/assortment/breadcrumbs";
import Contacts from "@/components/home/contacts";
import Selection from "@/components/home/selection";
import MaxLink from "@/components/ui/max-link";
import SiteHeader from "@/components/site-header";
import SkipLink from "@/components/ui/skip-link";
import { assortmentNavigationPages } from "@/data/assortment-pages";
import { siteConfig } from "@/lib/site-config";
import type { AssortmentPage as AssortmentPageData } from "@/types/assortment-page";

const internalNavigation = [
  { href: "/#assortment", label: "Ассортимент" },
  { href: "/#oils", label: "Масла" },
  { href: "#selection", label: "Подбор" },
  { href: "/#about", label: "О магазине" },
  { href: "#contacts", label: "Контакты" },
] as const;

type AssortmentPageProps = {
  page: AssortmentPageData;
};

export default function AssortmentPage({ page }: AssortmentPageProps) {
  const currentIndex = assortmentNavigationPages.findIndex(({ slug }) => slug === page.slug);
  const previousPage = assortmentNavigationPages[
    (currentIndex - 1 + assortmentNavigationPages.length) % assortmentNavigationPages.length
  ];
  const nextPage = assortmentNavigationPages[(currentIndex + 1) % assortmentNavigationPages.length];

  return (
    <>
      <SkipLink />
      <SiteHeader navigationLinks={internalNavigation} />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
        <div className="site-container flex flex-col gap-12 py-8 md:gap-16 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs current={page.directionName} />
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-sm font-semibold text-brand-navy underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy"
            >
              ← На главную
            </Link>
          </div>

          <section aria-labelledby="assortment-page-title" className="relative overflow-hidden rounded-2xl bg-brand-navy px-5 py-8 text-white md:px-10 md:py-12">
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-2 bg-brand-cyan" />
            <div className="max-w-3xl">
              <p className="text-sm font-semibold text-white/75">Ассортимент Wellcar</p>
              <h1 id="assortment-page-title" className="mt-3 max-w-3xl text-3xl leading-tight font-bold tracking-tight md:text-5xl">
                {page.h1}
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/80">
                {page.intro}
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <MaxLink
                  text="Написать в MAX"
                  className="min-h-12 justify-center rounded-lg bg-brand-cyan px-5 py-3 font-semibold text-foreground hover:bg-brand-light-blue focus-visible:outline-white"
                />
                <a
                  href={siteConfig.phones[0].href}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/50 px-5 py-3 font-semibold text-white hover:bg-white/10"
                >
                  Позвонить
                </a>
              </div>
            </div>
          </section>

          <section aria-labelledby="groups-title">
            <div className="max-w-2xl">
              <h2 id="groups-title" className="text-3xl font-bold tracking-tight text-brand-navy md:text-4xl">
                {page.assortmentHeading}
              </h2>
              <p className="mt-4 leading-7 text-muted">
                Посмотрите основные товарные группы этого направления. Совместимость, наличие и возможность заказа уточняйте при обращении.
              </p>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              {page.groups.map((group) => (
                <AssortmentGroupCard key={group.title} group={group} />
              ))}
            </div>
          </section>

          <Selection />
          <Contacts />

          <section aria-labelledby="directions-navigation-title">
            <h2 id="directions-navigation-title" className="text-3xl font-bold tracking-tight text-brand-navy">
              Навигация по направлениям
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
              <Link
                href={`/${previousPage.slug}/`}
                className="rounded-xl border border-border bg-surface p-5 text-brand-navy hover:border-brand-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy"
              >
                <span className="block text-sm text-muted">← Предыдущий раздел</span>
                <span className="mt-2 block font-semibold">{previousPage.directionName}</span>
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-navy px-6 py-4 font-semibold text-white hover:bg-[#003653] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy"
              >
                Вернуться на главную
              </Link>
              <Link
                href={`/${nextPage.slug}/`}
                className="rounded-xl border border-border bg-surface p-5 text-right text-brand-navy hover:border-brand-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy"
              >
                <span className="block text-sm text-muted">Следующий раздел →</span>
                <span className="mt-2 block font-semibold">{nextPage.directionName}</span>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
