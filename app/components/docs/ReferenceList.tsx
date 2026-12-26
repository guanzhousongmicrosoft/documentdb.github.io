"use client";

import Link from "next/link";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { searchUrl } from "../../lib/search/client";
import Icon from "../Icon";
import type { ReferenceCategory } from "./library";
import { nameFont } from "./rows";

export type ReferenceSection = { title: string; href: string; categories: ReferenceCategory[] };

function Rows({ items }: { items: ReferenceCategory["items"] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {items.map(({ title, href, description }) => (
        <li key={href} className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <Link href={href} prefetch={false} className={`link justify-self-start [overflow-wrap:anywhere] pointer-coarse:py-1.5 ${nameFont(title)}`}>{title}</Link>
          <span className="text-[0.9375rem] leading-normal text-ink-2">{description}</span>
        </li>
      ))}
    </ul>
  );
}

/** Operators and commands by category, with an optional field that narrows the list */
export default function ReferenceList({ sections, filter = false }: { sections: ReferenceSection[]; filter?: boolean }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const text = useDeferredValue(query).trim().toLowerCase();
  const total = useMemo(() => sections.flatMap(({ categories }) => categories).reduce((sum, { items }) => sum + items.length, 0), [sections]);

  const shown = useMemo(() => {
    if (!text) return sections;
    const words = text.split(/\s+/);
    return sections.map((section) => ({
      ...section,
      categories: section.categories.map((category) => ({
        ...category,
        items: category.items.filter(({ title, description }) => {
          const entry = `${title} ${category.title} ${description}`.toLowerCase();
          // A dollar sign means the start of an operator's name
          return words.every((word) => (word.startsWith("$") ? title.toLowerCase().startsWith(word) : entry.includes(word)));
        }),
      })).filter(({ items }) => items.length),
    })).filter(({ categories }) => categories.length);
  }, [sections, text]);
  const left = shown.flatMap(({ categories }) => categories).reduce((sum, { items }) => sum + items.length, 0);

  return (
    <>
      {filter ? (
        <div className="noscript:hidden">
          <label htmlFor={id} className="mb-1.5 block font-semibold">Filter by name or description</label>
          <div className="flex max-w-[30rem] items-center gap-3">
            <input
              id={id}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setQuery("");
              }}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="input"
            />
            {query ? (
              <button type="button" onClick={() => {
                setQuery("");
                document.getElementById(id)?.focus();
              }} className="-ml-14 flex h-11 w-11 shrink-0 items-center justify-center text-ink-2 hover:text-ink">
                <Icon name="close" className="h-4 w-4" />
                <span className="sr-only">Clear the filter</span>
              </button>
            ) : null}
          </div>
          <p role="status" className="mt-2 text-[0.9375rem] text-ink-2">{text ? `${left} of ${total} left` : `${total} pages`}</p>
        </div>
      ) : null}

      {shown.map((section) => (
        <section key={section.href} className="mt-12">
          {sections.length > 1 ? <h2 className="t-heading"><Link href={section.href} className="hover:text-accent">{section.title}</Link></h2> : null}
          {section.categories.map((category) => {
            const Heading = sections.length > 1 ? "h3" : "h2";
            return (
              <section key={category.href} className="mt-8">
                {section.categories.length > 1 || text ? (
                  <Heading className="t-subheading mb-2.5">
                    <Link href={category.href} prefetch={false} className="hover:text-accent">{category.title}</Link>{" "}
                    <span className="font-sans text-[0.9375rem] font-normal tabular-nums text-ink-3">{category.items.length}</span>
                  </Heading>
                ) : null}
                <Rows items={category.items} />
              </section>
            );
          })}
        </section>
      ))}

      {left ? null : (
        <p className="mt-10 max-w-[34rem] text-ink-2">
          Nothing in this list matches “{query.trim()}”. Try a shorter word, or{" "}
          <Link href={searchUrl(query.trim())} className="link">search the whole site</Link>.
        </p>
      )}
    </>
  );
}
