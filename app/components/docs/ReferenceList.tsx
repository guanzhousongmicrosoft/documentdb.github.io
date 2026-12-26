"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { searchUrl } from "../../lib/search/client";
import Icon from "../Icon";
import Breakable from "./Breakable";
import type { ReferenceCategory } from "./library";
import { nameFont } from "./rows";

export type ReferenceSection = { title: string; href: string; categories: ReferenceCategory[] };

function Rows({ items }: { items: ReferenceCategory["items"] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {items.map(({ title, href, description, unsupported }) => (
        <li key={href} className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[15rem_minmax(0,1fr)]">
          <Link href={href} prefetch={false} className={`link justify-self-start [overflow-wrap:anywhere] pointer-coarse:py-1.5 ${nameFont(title)}`}><Breakable>{title}</Breakable></Link>
          <span className="text-[0.9375rem] leading-normal text-ink-2">
            {unsupported ? <><strong className="font-semibold text-ink">Not supported.</strong>{" "}</> : null}
            {description}
          </span>
        </li>
      ))}
    </ul>
  );
}

const noChanges = () => () => {};
const readFilter = () => new URLSearchParams(window.location.search).get("filter") ?? "";

/** The address keeps the filter, so that Back returns to the same list */
function keepFilter(text: string) {
  const url = new URL(window.location.href);
  if (text) url.searchParams.set("filter", text);
  else url.searchParams.delete("filter");
  window.history.replaceState(null, "", url);
}

/** Operators and commands by category, with an optional field that narrows the list */
export default function ReferenceList({ sections, filter = false }: { sections: ReferenceSection[]; filter?: boolean }) {
  const id = useId();
  const kept = useSyncExternalStore(noChanges, readFilter, () => "");
  const [typed, setTyped] = useState<string | null>(null);
  const query = filter ? typed ?? kept : "";
  const setQuery = (text: string) => {
    setTyped(text);
    keepFilter(text.trim());
  };
  const field = useRef<HTMLInputElement>(null);
  // Typed on a slow connection, before this component could hear it
  useEffect(() => {
    const early = field.current?.value;
    if (early && early !== readFilter()) setQuery(early);
    // Once, at the start. After it React hears every change.
  }, []);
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
              ref={field}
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
                field.current?.focus();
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
