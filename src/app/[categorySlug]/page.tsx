import type { Metadata } from "next";
import { notFound } from "next/navigation";

import AssortmentPage from "@/components/assortment/assortment-page";
import { assortmentPages, getAssortmentPage } from "@/data/assortment-pages";
import { openGraphDefaults, twitterDefaults } from "@/lib/site-metadata";

export const dynamicParams = false;

type CategoryPageProps = {
  params: Promise<{ categorySlug: string }>;
};

export function generateStaticParams() {
  return assortmentPages.map(({ slug }) => ({ categorySlug: slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { categorySlug } = await params;
  const page = getAssortmentPage(categorySlug);

  if (!page) notFound();

  return {
    title: page.title,
    description: page.description,
    alternates: {
      canonical: `/${page.slug}/`,
    },
    openGraph: {
      ...openGraphDefaults,
      title: page.title,
      description: page.description,
      url: `/${page.slug}/`,
    },
    twitter: {
      ...twitterDefaults,
      title: page.title,
      description: page.description,
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { categorySlug } = await params;
  const page = getAssortmentPage(categorySlug);

  if (!page) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Главная",
        item: "https://well-car.ru/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: page.directionName,
        item: `https://well-car.ru/${page.slug}/`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <AssortmentPage page={page} />
    </>
  );
}
