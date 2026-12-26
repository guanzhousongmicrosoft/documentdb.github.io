"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ask, keepPages, shortForm } from "../../lib/search/answers";
import { searchUrl } from "../../lib/search/client";
import { excerpt } from "../../lib/search/highlight";
import { rememberSearch } from "../../lib/search/recent";
import type { PageHit, Term } from "../../lib/search/score";
import type { SearchGroup } from "../../lib/search/types";
import { withBasePath } from "../../services/sitePath";
import Icon from "../Icon";
import NavAnchor, { isExternal } from "../NavAnchor";
import AnswerBlock from "./AnswerBlock";
import { answerSummary } from "./AnswerText";
import { fieldFrame, fieldInput, searchPlaceholder } from "./fieldFrame";
import Marked from "./Marked";
import NoResults, { LoadFailed } from "./NoResults";
import PageDots, { matchedPages } from "./PageDots";
import ResultLink from "./ResultLink";
import { startingPoints } from "../../lib/search/starts";
import { useSearchData } from "./useSearchData";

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
  const { status, data, retry } = useSearchData();

  const text = query.trim();
  const found = useMemo(() => (data && text ? ask(data.index, data.answers, text) : null), [data, text]);
  // Pasted text stays out of the address: the title of its answer stands for it there
  const address = shortForm(text, found?.answer ?? null);

  // Follow the address when it changes under us: back, forward, or the search dialog
  if (seen !== linked) {
    setSeen(linked);
    if (linked !== (address ?? "")) setQuery(linked);
  }

  useEffect(() => {
    // Without an answer to a pasted text, the address of the search before it would be wrong
    const wanted = address ?? "";
    if (wanted === linked || (text && !found)) return;
    const timer = setTimeout(() => window.history.replaceState(null, "", withBasePath(searchUrl(wanted))), 300);
    return () => clearTimeout(timer);
  }, [address, linked, text, found]);

  const change = (value: string) => {
    setQuery(value);
    setScope("All");
    setExpanded([]);
  };

  const results = found?.results ?? null;
  const answer = found?.answer ?? null;
  const matches = useMemo(() => matchedPages(results), [results]);
  // The answer links to its pages itself
  const answered = answer?.type === "name" ? answer.facts.map(({ url }) => url) : [];
  const groups = results ? keepPages(results, ({ page }) => !answered.includes(page.url)).groups : [];
  const shown = groups.filter(({ group }) => scope === "All" || group === scope);
  const total = data?.index.pages.length ?? count;

  const remember = () => rememberSearch(address ?? "");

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
          remember();
          if (address !== null) window.history.replaceState(null, "", withBasePath(searchUrl(address)));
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
          placeholder={searchPlaceholder}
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

      <figure className={`${answer && !results?.total ? "sr-only" : ""} lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-[24rem] lg:justify-self-end`}>
        <PageDots count={total} matches={matches} columns={29} className="hidden w-full lg:block" />
        <PageDots count={total} matches={matches} columns={49} className={`w-full lg:hidden ${answer ? "hidden" : ""}`} />
        <figcaption className={`text-[0.9375rem] text-ink-2 lg:mt-3 ${answer ? "" : "mt-3"}`}>
          <p role="status">
            {answer ? <span className="sr-only">Answer: {answerSummary(answer)} </span> : null}
            {summary}
          </p>
        </figcaption>
      </figure>

      <div className="min-w-0 break-words lg:col-start-1">
        {status === "failed" ? <LoadFailed onRetry={retry} /> : null}
        {!text && status !== "failed" ? <StartingPoints /> : null}
        {found && (found.unknownError || (!answer && !found.results.total)) ? <div className="mb-8"><NoResults query={text} isError={found.unknownError} /></div> : null}
        {answer && data ? <AnswerBlock key={answer.type === "name" ? answer.name : answer.error.id} answer={answer} pages={data.index.pages} onFollow={remember} /> : null}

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
                  <Hit key={hit.page.url} hit={hit} terms={results.terms} onFollow={remember} />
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
