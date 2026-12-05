import type { AssortmentGroup } from "@/types/assortment-page";

type AssortmentGroupCardProps = {
  group: AssortmentGroup;
};

export default function AssortmentGroupCard({ group }: AssortmentGroupCardProps) {
  return (
    <article className="rounded-xl border border-border bg-surface p-5 md:p-6">
      <h3 className="text-xl font-semibold tracking-tight text-brand-navy">
        {group.title}
      </h3>
      <ul className="mt-4 space-y-3">
        {group.items.map((item) => (
          <li key={item} className="flex gap-3 leading-6 text-foreground">
            <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-cyan" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}
