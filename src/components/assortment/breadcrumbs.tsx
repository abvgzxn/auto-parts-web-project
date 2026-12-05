import Link from "next/link";

type BreadcrumbsProps = {
  current: string;
};

export default function Breadcrumbs({ current }: BreadcrumbsProps) {
  return (
    <nav aria-label="Хлебные крошки" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li>
          <Link href="/" className="underline underline-offset-4 hover:text-brand-navy">
            Главная
          </Link>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page" className="text-foreground">
          {current}
        </li>
      </ol>
    </nav>
  );
}
