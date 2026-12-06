import type { Ref } from "react";
import type { Category } from "@/types/category";
import Link from "next/link";

type AssortmentCardProps = {
  category: Category;
  articleRef?: Ref<HTMLElement>;
};

export default function AssortmentCard({
  category,
  articleRef,
}: AssortmentCardProps) {
  return (
    <article ref={articleRef} className="rounded-xl border border-border bg-surface p-6">
      <h3 className="text-xl font-semibold text-brand-navy">
        {category.title}
      </h3>

      <p className="mt-3 leading-6 text-muted">
        {category.description}
      </p>
      {category.links && category.links.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          {category.links.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4 hover:decoration-2">
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
