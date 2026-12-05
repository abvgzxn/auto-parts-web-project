import type { Ref } from "react";
import type { Category } from "@/types/category";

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
    </article>
  );
}
