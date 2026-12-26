"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchUrl } from "../../lib/search/client";
import { excerpt } from "../../lib/search/highlight";
import { rememberSearch } from "../../lib/search/recent";
import { search, type PageHit, type Term } from "../../lib/search/score";
import type { SearchGroup } from "../../lib/search/types";
import { withBasePath } from "../../services/sitePath";
import Icon from "../Icon";
import NavAnchor, { isExternal } from "../NavAnchor";
import { fieldFrame, fieldInput } from "./fieldFrame";
import Marked from "./Marked";
import NoResults, { LoadFailed } from "./NoResults";
import PageDots, { matchedPages } from "./PageDots";
import ResultLink from "./ResultLink";
import { startingPoints } from "../../lib/search/starts";
import { useSearchIndex } from "./useSearchIndex";

const firstPages = 10;

function Hit({ hit, terms, onFollow }: { hit: PageHit; terms: Term[]; onFollow: () => void }) {
  const { page, sections } = hit;
  return (
    <li className="py-4">
      <h3 className="text-[1.125rem] font-semibold leading-snug [overflow-wrap:anywhere]">
        <ResultLink href={page.url} onClick={onFollow} className="link">
          <Marked text={page.title} terms={terms} inherit />
          {isExternal(page.url) ? <Icon name="external" className="ml-1 inline h-4 w-4 align-[-0.125rem]" /> : null}
        </ResultLink>
      </h3>
      <p className="text-sm text-ink-3">{page.path}</p>
      {page.description ? (
        <p className="mt-1 text-[0.9375rem] text-ink-2"><Marked text={excerpt(page.description, terms, 220)} terms={terms} /></p>
      ) : null}
      {sections.length ? (
        <ul className="mt-2 space-y-2 pl-5">
          {sections.map((section) => (
            <li key={section.title} className="text-[0.9375rem]">
              <ResultLink href={section.url} onClick={onFollow} className="link font-medium"><Marked text={section.title} terms={terms} inherit /></ResultLink>
              {section.text ? <p className="text-ink-2"><Marked text={excerpt(section.text, terms, 180)} terms={terms} /></p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function StartingPoints() {
  return (
    <section>
      <h2 className="t-subheading">Start here</h2>
      <ul className="mt-2 divide-y divide-rule">
        {startingPoints.map((start) => (
          <li key={start.url} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2.5">
            <NavAnchor link={{ label: start.title, href: start.url }} className="link" />
            <span className="text-sm text-ink-3">{start.path}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The whole answer to one query, with the query in the address so it can be shared */
export default function SearchResultsPage({ count }: { count: number }) {
  const linked = useSearchParams().get("q") ?? "";
  const [seen, setSeen] = useState(linked);
  const [query, setQuery] = useState(linked);
  const [scope, setScope] = useState<SearchGroup | "All">("All");
  const [expanded, setExpanded] = useState<SearchGroup[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const { status, index, retry } = useSearchIndex();

  // Follow the address when it changes under us: back, forward, or the search dialog
  if (seen !== linked) {
    setSeen(linked);
    if (linked !== query.trim()) setQuery(linked);
  }

  const text = query.trim();
  useEffect(() => {
    if (text === linked) return;
    const timer = setTimeout(() => window.history.replaceState(null, "", withBasePath(searchUrl(text))), 300);
    return () => clearTimeout(timer);
  }, [text, linked]);

  const change = (value: string) => {
    setQuery(value);
    setScope("All");
    setExpanded([]);
  };

  const results = useMemo(() => (index && text ? search(index, text) : null), [index, text]);
  const matches = useMemo(() => matchedPages(results), [results]);
  const groups = results?.groups ?? [];
  const shown = groups.filter(({ group }) => scope === "All" || group === scope);
  const total = index?.pages.length ?? count;

  let summary = `${total} pages to search`;
  if (text && status === "loading") summary = "Loading the search index";
  if (text && results) summary = `${results.total} of ${total} pages match`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
      <form
        action={withBasePath("/search/")}
        role="search"
        className={fieldFrame}
        onSubmit={(event) => {
          event.preventDefault();
          rememberSearch(text);
          window.history.replaceState(null, "", withBasePath(searchUrl(text)));
          // Puts the on-screen keyboard away so the results are visible
          input.current?.blur();
        }}
      >
        <Icon name="search" className="h-5 w-5 text-ink-3" />
        <input
          ref={input}
          name="q"
          type="text"
          value={query}
          onChange={(event) => change(event.target.value)}
          placeholder="Search guides and reference"
          aria-label="Search the site"
          autoFocus={!linked}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          className={fieldInput}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              change("");
              input.current?.focus();
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-2 hover:text-ink"
          >
            <Icon name="close" className="h-4 w-4" />
            <span className="sr-only">Clear the search field</span>
          </button>
        ) : null}
      </form>

      <figure className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-[24rem] lg:justify-self-end">
        <PageDots count={total} matches={matches} columns={29} className="hidden w-full lg:block" />
        <PageDots count={total} matches={matches} columns={49} className="w-full lg:hidden" />
        <figcaption role="status" className="mt-3 text-[0.9375rem] text-ink-2">{summary}</figcaption>
      </figure>

      <div className="min-w-0 break-words">
        {status === "failed" ? <LoadFailed onRetry={retry} /> : null}
        {!text && status !== "failed" ? <StartingPoints /> : null}
        {text && results && !results.total ? <NoResults query={text} /> : null}

        {groups.length > 1 ? (
          <div className="-mx-2 mb-6 overflow-x-auto px-2">
            <div role="group" aria-label="Show results from" className="segments">
              {(["All", ...groups.map(({ group }) => group)] as const).map((name) => (
                <button key={name} type="button" aria-pressed={scope === name} onClick={() => setScope(name)} className="segment max-sm:px-2.5">{name}</button>
              ))}
            </div>
          </div>
        ) : null}

        {results && shown.map(({ group, pages }) => {
          const all = pages.length <= firstPages || expanded.includes(group);
          return (
            <section key={group} className="mb-10" aria-labelledby={`results-${group}`}>
              <h2 id={`results-${group}`} className="t-subheading">
                {group} <span className="font-sans text-[0.9375rem] font-normal text-ink-3">{pages.length}</span>
              </h2>
              <ul className="divide-y divide-rule">
                {(all ? pages : pages.slice(0, firstPages)).map((hit) => (
                  <Hit key={hit.page.url} hit={hit} terms={results.terms} onFollow={() => rememberSearch(text)} />
                ))}
              </ul>
              {all ? null : (
                <button type="button" onClick={() => setExpanded([...expanded, group])} className="btn-quiet mt-2">
                  Show all {pages.length} in {group}
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
