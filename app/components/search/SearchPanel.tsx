"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import { ask, keepPages, shortForm, type Answer, type Found } from "../../lib/search/answers";
import { searchUrl, type SearchData } from "../../lib/search/client";
import { excerpt } from "../../lib/search/highlight";
import { forgetSearches, recentSearches, rememberSearch } from "../../lib/search/recent";
import type { PageHit, SearchResults } from "../../lib/search/score";
import { startingPoints } from "../../lib/search/starts";
import Icon from "../Icon";
import { isExternal } from "../NavAnchor";
import { answerSummary, AnswerText } from "./AnswerText";
import Marked from "./Marked";
import NoResults, { LoadFailed } from "./NoResults";
import ResultLink from "./ResultLink";
import { useSearchData } from "./useSearchData";

const pagesPerGroup = 5;

type Option = {
  key: string;
  href?: string;
  query?: string;
  body: ReactNode;
  inset?: boolean;
  /** The name for a screen reader, when the whole body would be too much to listen to */
  label?: string;
};
type Group = { label: string; name?: string; options: Option[] };

export type SearchPanelHandle = {
  move: (step: number) => void;
  /** False when there is nothing to open and the form can take over */
  choose: () => boolean;
};

export type SearchPanelProps = {
  ref?: Ref<SearchPanelHandle>;
  listId: string;
  query: string;
  onActive: (id: string | undefined) => void;
  /** Fills the field and puts the caret back in it */
  onQuery: (query: string) => void;
  /** A result was opened in this tab */
  onFollow: () => void;
};

function Row({ title, path, children }: { title: ReactNode; path?: string; children?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-medium text-ink [overflow-wrap:anywhere]">{title}</span>
        {path ? <span className="text-sm text-ink-3 max-sm:w-full">{path}</span> : null}
      </span>
      {children ? <span className="block truncate text-[0.9375rem] text-ink-2">{children}</span> : null}
    </span>
  );
}

function pageOptions({ page, sections }: PageHit, results: SearchResults): Option[] {
  return [
    {
      key: page.url,
      href: page.url,
      body: (
        <Row
          title={(
            <>
              <Marked text={page.title} terms={results.terms} />
              {isExternal(page.url) ? <Icon name="external" className="ml-1 inline h-4 w-4 align-[-0.125rem] text-ink-3" /> : null}
            </>
          )}
          path={page.path}
        >
          <Marked text={excerpt(page.description, results.terms)} terms={results.terms} />
        </Row>
      ),
    },
    ...sections.map((section): Option => ({
      key: `${page.url}#${section.title}`,
      href: section.url,
      inset: true,
      body: (
        <Row title={<Marked text={section.title} terms={results.terms} />}>
          {section.text ? <Marked text={excerpt(section.text, results.terms)} terms={results.terms} /> : null}
        </Row>
      ),
    })),
  ];
}

/**
 * An option cannot hold a copy button, so an error with a command opens on the search
 * page, where it can be copied. The address has the title and not the text that was pasted.
 */
function answerOptions(answer: Answer, { index }: SearchData): Option[] {
  const body = <AnswerText answer={answer} pages={index.pages} />;
  const label = answerSummary(answer);
  if (answer.type === "name") return [{ key: "answer", href: answer.facts[0].url, body, label }];
  const { command, page } = answer.error;
  const full = searchUrl(answer.query);
  if (!page || !command) return [{ key: "answer", href: page?.url ?? full, body, label }];
  return [
    { key: "answer", href: full, body, label },
    { key: "answer page", href: page.url, inset: true, body: <Row title={page.label} path="Read more" /> },
  ];
}

function resultGroups({ answer, results: all }: Found, data: SearchData, query: string): Group[] {
  const answered: Group[] = answer ? [{ label: "", name: "Answer", options: answerOptions(answer, data) }] : [];
  const opened = answered.flatMap(({ options }) => options.map(({ href }) => href));
  // The answer already leads there
  const results = keepPages(all, ({ page }) => !opened.includes(page.url));
  const groups: Group[] = results.groups.map(({ group, pages }) => ({
    label: group,
    options: pages.slice(0, pagesPerGroup).flatMap((hit) => pageOptions(hit, results)),
  }));
  const short = shortForm(query, answer);
  if (short !== null && results.groups.some(({ pages }) => pages.length > pagesPerGroup)) {
    groups.push({
      label: "",
      options: [{
        key: "all",
        href: searchUrl(short),
        body: <span className="font-medium text-accent">Show all {all.total} pages</span>,
      }],
    });
  }
  return [...answered, ...groups];
}

function startGroups(recent: string[]): Group[] {
  return [
    ...(recent.length ? [{
      label: "Recent searches",
      options: recent.map((text): Option => ({ key: `recent ${text}`, query: text, body: <Row title={text} /> })),
    }] : []),
    {
      label: "Start here",
      options: startingPoints.map((start): Option => ({
        key: start.url,
        href: start.url,
        body: <Row title={start.title} path={start.path} />,
      })),
    },
  ];
}

/** The list under a search field: a listbox that the field drives through `ref` */
export default function SearchPanel({ ref, listId, query, onActive, onQuery, onFollow }: SearchPanelProps) {
  const text = query.trim();
  const { status, data, retry } = useSearchData();
  const [recent, setRecent] = useState(recentSearches);
  const [active, setActive] = useState({ query: text, at: -1 });
  const list = useRef<HTMLDivElement>(null);

  const found = useMemo(() => (data && text ? ask(data.index, data.answers, text) : null), [data, text]);
  const results = found?.results ?? null;
  // A lone "$" is someone on the way to an operator, not a search yet
  const searching = Boolean(text) && !(found && !found.answer && !found.results.terms.length);
  const groups = useMemo(() => {
    if (!searching) return startGroups(recent);
    return found && data ? resultGroups(found, data, text) : [];
  }, [searching, found, data, recent, text]);
  const options = groups.flatMap((group) => group.options);

  // The best result is ready for Enter; starting points wait for an arrow key
  const at = active.query === text ? Math.min(active.at, options.length - 1) : -1;
  const current = at < 0 && searching && options.length ? 0 : at;
  const currentId = current >= 0 ? `${listId}-${current}` : undefined;

  useEffect(() => onActive(currentId), [currentId, onActive]);
  useEffect(() => {
    list.current?.closest("[data-scroll]")?.scrollTo({ top: 0 });
  }, [text]);

  useImperativeHandle(ref, () => ({
    move(step) {
      if (!options.length) return;
      const next = current < 0 ? (step > 0 ? 0 : options.length - 1) : (current + step + options.length) % options.length;
      setActive({ query: text, at: next });
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
    },
    choose() {
      const option = currentId ? document.getElementById(currentId) : null;
      option?.click();
      // An error that nobody has explained yet stays here: the address must not get a pasted password
      return Boolean(option) || shortForm(text, null) === null;
    },
  }));

  // The button that was pressed goes away, so the field takes the focus
  const tryAgain = () => {
    retry();
    onQuery(query);
  };
  const clearRecent = () => {
    forgetSearches();
    setRecent([]);
    onQuery("");
  };

  const follow = (event: MouseEvent) => {
    rememberSearch(shortForm(text, found?.answer ?? null) ?? "");
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) onFollow();
  };

  let counter = -1;
  const renderOption = (option: Option) => {
    counter += 1;
    const position = counter;
    const selected = position === current;
    const shared = {
      id: `${listId}-${position}`,
      role: "option",
      "aria-label": option.label,
      "aria-selected": selected,
      tabIndex: -1,
      onPointerMove: () => {
        if (position !== at) setActive({ query: text, at: position });
      },
      className: `flex min-h-11 cursor-pointer ${option.label ? "items-start" : "items-center"} gap-3 rounded-lg px-3 py-2 ${option.inset ? "ml-5" : ""} ${selected ? "bg-soft" : ""}`,
    };
    const body = (
      <>
        {option.body}
        <kbd aria-hidden="true" className={`hidden shrink-0 font-mono text-sm leading-7 text-ink-2 sm:block ${selected ? "" : "invisible"}`}>↵</kbd>
      </>
    );
    return option.href
      ? <ResultLink key={option.key} href={option.href} onClick={follow} {...shared}>{body}</ResultLink>
      : <div key={option.key} onClick={() => onQuery(option.query ?? "")} {...shared}>{body}</div>;
  };

  let announcement = "";
  if (searching && status === "loading") announcement = "Loading search";
  if (searching && results) announcement = results.total === 1 ? "1 page found" : `${results.total} pages found`;
  if (searching && found?.answer) announcement = `Answer: ${answerSummary(found.answer)} ${announcement}`;

  return (
    <div className="relative">
      <p role="status" className="sr-only">{announcement}</p>
      {searching && status === "failed" ? <div className="p-3"><LoadFailed onRetry={tryAgain} /></div> : null}
      {searching && status === "loading" ? <p className="p-3 text-ink-2">Loading the search index</p> : null}
      {searching && found && (found.unknownError || (!found.answer && !found.results.total)) ? (
        <div className="p-3"><NoResults query={text} isError={found.unknownError} onFollow={onFollow} /></div>
      ) : null}

      {/* Keeps the caret in the field while an option is clicked */}
      <div ref={list} id={listId} role="listbox" aria-label={searching ? "Search results" : "Suggestions"} onMouseDown={(event) => event.preventDefault()}>
        {groups.map((group, i) => (
          <div key={group.label || group.name || "more"} role="group" aria-label={group.name} aria-labelledby={group.label ? `${listId}-group-${i}` : undefined} className={i ? "mt-3" : ""}>
            {group.label ? (
              <div id={`${listId}-group-${i}`} role="presentation" className="flex min-h-8 items-center px-3 text-sm font-semibold text-ink-3">{group.label}</div>
            ) : null}
            {group.options.map(renderOption)}
          </div>
        ))}
      </div>

      {!searching && recent.length ? (
        <button
          type="button"
          onClick={clearRecent}
          className="link absolute right-1 top-0 sm:right-7 flex min-h-8 items-center px-2 text-sm"
        >
          Clear<span className="sr-only"> recent searches</span>
        </button>
      ) : null}
    </div>
  );
}
