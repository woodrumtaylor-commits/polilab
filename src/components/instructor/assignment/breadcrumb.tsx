import Link from "next/link";
import { Fragment } from "react";

/** Small trail above a page title. The last item is the current page's parent; the title itself is the page. */
export function Breadcrumb({ items }: { items: { href: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1.5">
      {items.map((item, i) => (
        <Fragment key={item.href}>
          {i > 0 ? <span aria-hidden="true">/</span> : null}
          <Link href={item.href} className="max-w-72 truncate rounded text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline">
            {item.label}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
