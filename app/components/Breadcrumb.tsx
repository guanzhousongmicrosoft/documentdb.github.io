import Link from "next/link";

export type Crumb = { label: string; href: string };

/** The way back up. The page itself is not repeated, because its title follows right below. */
export default function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex flex-wrap items-center text-[0.9375rem] text-ink-3">
        {items.map(({ label, href }, index) => (
          <li key={href} className="flex items-center">
            {index ? <span aria-hidden="true" className="mx-2">/</span> : null}
            <Link href={href} className="inline-flex min-h-8 items-center text-accent underline-offset-4 hover:underline pointer-coarse:min-h-11">{label}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
