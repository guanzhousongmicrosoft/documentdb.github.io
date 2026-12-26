"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  kindWords, nameHeadline, queryHeadline, says, totals, type Answer, type Headline,
} from "../../compatibility/answers";
import { closest, findNames, lookUp, stateOrder, typedName, worst } from "../../lib/support/find";
import type { SupportKind, SupportState } from "../../lib/support/types";
import NavAnchor from "../NavAnchor";
import Directory from "./Directory";
import Overview from "./Overview";
import QueryField from "./QueryField";
import SupportTable, { type Row } from "./SupportTable";

const issues = "https://github.com/documentdb/documentdb/issues";
const placeholder = "$lookup, capped, or paste a query";
const anchors: Record<SupportState, string> = { no: "not-supported", setting: "needs-setup", ignored: "does-nothing", works: "what-works" };

/** The part of the address that is worth sharing. Pasted text may be private, so it never goes there. */
function addressFor(text: string): string {
  const name = typedName(text);
  return name && name.length <= 60 ? `?${new URLSearchParams({ q: name })}` : "";
}

const toRow = (entry: Answer, know: ReactNode): Row => ({
  key: `${entry.kind} ${entry.name}`,
  name: entry.name,
  href: entry.page,
  isCode: entry.kind !== "option",
  kind: kindWords[entry.kind].one,
  state: entry.state,
  know,
  message: entry.message,
});

function Line({ headline }: { headline: Headline }) {
  return (
    <>
      {headline.name && <><span className={headline.isWords ? "" : "font-mono text-[0.92em]"}>{headline.name}</span> </>}
      {headline.text}
    </>
  );
}

function NotFound({ typed, entries, onPick }: { typed: string; entries: Answer[]; onPick: (name: string) => void }) {
  const suggestion = closest(typed, entries);
  return (
    <div className="border-y border-rule py-6">
      <p className="max-w-[62ch]">
        That does not mean that it fails. It is not in the list, so nobody has tried it for this page.
        {suggestion && (
          <>
            {" "}Did you mean{" "}
            <button type="button" onClick={() => onPick(suggestion)} className="link min-h-6 font-mono text-[0.94em]">{suggestion}</button>?
          </>
        )}
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-8">
        <li><NavAnchor link={{ label: "Try it on a local DocumentDB", href: "/docs/getting-started/docker" }} className="link inline-flex min-h-11 items-center" /></li>
        <li><NavAnchor link={{ label: "Search the documentation", href: `/search/?${new URLSearchParams({ q: typed })}` }} className="link inline-flex min-h-11 items-center" /></li>
        <li><NavAnchor link={{ label: "Ask on GitHub", href: issues }} className="link inline-flex min-h-11 items-center" /></li>
      </ul>
    </div>
  );
}

// A name with nothing more to say about it needs no row of its own. The message of the server only repeats the name.
const needsRow = ({ note, kind }: Answer) => note !== undefined || kind === "option";
const rowOrder: SupportKind[] = ["stage", "query", "option", "expression", "accumulator", "update", "command"];

/** The page before anyone types: what does not work, then everything that does */
function Everything({ entries }: { entries: Answer[] }) {
  const having = (state: SupportState) => entries.filter((entry) => entry.state === state);
  const refused = having("no");
  const others = refused.filter((entry) => !needsRow(entry));
  const works = having("works");
  const noted = works.filter(({ note }) => note);
  const rows = (some: Answer[]) => rowOrder.flatMap((kind) => some.filter((entry) => entry.kind === kind)).map((entry) => toRow(entry, entry.note));
  const count = totals(entries);
  return (
    <>
      <h2 className="t-heading mt-20">What does not work, or not fully</h2>
      <p className="mb-6 mt-2 flex flex-wrap gap-x-6">
        {stateOrder.filter((state) => state !== "works" && count[state] > 0).map((state) => (
          <a key={state} href={`#${anchors[state]}`} className="link inline-flex min-h-8 items-center pointer-coarse:min-h-11">{count[state]} {says(state, count[state])}</a>
        ))}
      </p>
      <SupportTable
        caption="Names that are refused, need setup or do nothing"
        groups={[
          { id: anchors.no, rows: rows(refused.filter(needsRow)), start: 8 },
          { id: anchors.setting, rows: rows(having("setting")), start: 4 },
          { id: anchors.ignored, rows: rows(having("ignored")), start: 4 },
        ]}
      />
      {others.length > 0 && (
        <>
          <h2 className="t-heading mt-20">Also not supported</h2>
          <p className="mb-6 mt-2 max-w-[62ch] text-ink-2">
            The server refuses these {others.length} names too.
          </p>
          <Directory id="refused" entries={others} />
        </>
      )}
      <h2 id={anchors.works} className="t-heading mt-20">What works</h2>
      <p className="mb-6 mt-2 max-w-[62ch] text-ink-2">
        {works.length} names, linked to their page in the reference where there is one.
        {noted.length > 0 && " Those with a star have a note."}
      </p>
      <Directory id="works" entries={works} />
      {noted.length > 0 && (
        <details className="mt-4">
          <summary className="w-fit content-center py-2 font-semibold text-accent pointer-coarse:min-h-11">Read the {noted.length} notes</summary>
          <div className="mt-4"><SupportTable caption="Names that work, with a note" groups={[{ rows: rows(noted) }]} /></div>
        </details>
      )}
    </>
  );
}

export type Example = { label: string; text: string };

export default function SupportFinder({ entries, version, examples }: { entries: Answer[]; version: string; examples: Example[] }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  // A link can bring a name, and someone may have typed before the page was ready
  useEffect(() => {
    const given = input.current?.value || new URLSearchParams(window.location.search).get("q");
    if (given) setText(given);
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const { pathname, search, hash } = window.location;
      const wanted = addressFor(text);
      if (search !== wanted) window.history.replaceState(null, "", pathname + wanted + (text.trim() ? "" : hash));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const settled = useDeferredValue(text);
  const typed = typedName(settled)?.trim();
  const names = useMemo(() => {
    if (!typed) return null;
    const found = lookUp(typed, entries);
    return found.exact.length + found.similar.length > 0 ? found : null;
  }, [typed, entries]);
  const findings = useMemo(() => {
    if (!settled.trim() || names) return null;
    const found = findNames(settled, entries);
    // A sentence with no known name in it is a name that is not in the list
    return typed && found.length === 0 ? null : found;
  }, [settled, typed, names, entries]);

  const marked = useMemo(() => {
    const lines = new Map<number, SupportState | undefined>();
    for (const { entries: matches, lines: where } of findings ?? []) {
      const state = worst(matches);
      if (state !== "works") for (const line of where) if (!lines.has(line)) lines.set(line, state);
    }
    return lines;
  }, [findings]);

  const showLine = (line: number) => {
    const field = input.current;
    if (!field) return;
    const lines = field.value.split("\n");
    const from = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    field.focus({ preventScroll: true });
    field.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
    const frame = field.closest(".overflow-y-auto");
    frame?.scrollTo({ top: field.scrollHeight * ((line - 1) / lines.length) - frame.clientHeight / 3 });
    frame?.scrollIntoView({ block: "nearest" });
  };

  let headline: Headline;
  let more: ReactNode = null;
  let body: ReactNode;
  if (findings) {
    headline = queryHeadline(findings);
    more = findings.length > 0 ? headline.more : "Paste a query, a pipeline or the code around it. A field path such as $company is not an operator.";
    body = findings.length > 0 && (
      <SupportTable
        caption="Names in the pasted text"
        onLine={showLine}
        groups={[{
          rows: findings.map(({ name, lines, entries: matches }) => {
            const main = matches.find(({ state }) => state === worst(matches));
            // "$search" with text is an entry of its own, and still the stage $search
            const operator = main?.kind === "option" && /^\$[a-z]/i.test(name) ? entries.findLast((entry) => entry.name === name) : undefined;
            const sent = matches.filter((entry) => entry.kind === "command" && entry.name !== name).map((entry) => entry.name);
            return {
              key: `${name} ${matches.map(({ kind }) => kind).join(" ")}`,
              name,
              href: main?.page ?? operator?.page,
              isCode: true,
              kind: operator ? kindWords[operator.kind].one : matches.length > 0 ? [...new Set(matches.map(({ kind }) => kindWords[kind].one))].join(", ") : "Unknown",
              state: worst(matches),
              lines,
              know: main
                ? main.note ?? (sent.length > 0 ? <>Uses {sent.map((command, i) => <span key={command}>{i > 0 && ", "}<code className="font-mono text-[0.94em]">{command}</code></span>)}</> : undefined)
                : "Nobody has tried it for this page. That does not mean that it fails.",
              message: main?.message,
            };
          }),
        }]}
      />
    );
  } else if (typed) {
    const { exact, similar } = names ?? { exact: [], similar: [] };
    headline = nameHeadline(typed, exact, similar);
    const row = (entry: Answer) => toRow(entry, entry.note ?? (entry.state === "works" ? entry.description : undefined));
    body = names ? (
      <SupportTable
        caption="Matching names"
        groups={[
          { id: "named", rows: exact.map(row) },
          { id: "similar", title: exact.length > 0 ? `Other names that contain “${typed.replace(/^\$/, "")}”` : undefined, rows: similar.map(row) },
        ]}
      />
    ) : <NotFound typed={typed} entries={entries} onPick={setText} />;
  } else {
    // The commands that manage clusters and servers would hide this in a total
    const operators = entries.filter(({ kind }) => kind === "query" || kind === "update");
    headline = { text: `${totals(operators).works} of ${operators.length} query and update operators work` };
    more = (
      <>
        <Overview entries={entries} />
        <p className="mt-3 max-w-[62ch] text-[0.9375rem]">Most of the commands that are refused manage sharding, replication and the server itself.</p>
      </>
    );
    body = <Everything entries={entries} />;
  }

  return (
    <>
      <div className="max-w-[56rem] noscript:hidden">
        <label htmlFor="names" className="mb-2 block font-semibold">Name or query</label>
        <QueryField
          value={text}
          onChange={setText}
          onClear={() => {
            setText("");
            input.current?.focus();
          }}
          placeholder={placeholder}
          marked={marked}
          inputRef={input}
        />
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-5 text-[0.9375rem] text-ink-2">
          <span>Try</span>
          {examples.map((example) => (
            <button
              key={example.label}
              type="button"
              aria-pressed={text === example.text}
              onClick={() => setText(text === example.text ? "" : example.text)}
              className={`min-h-11 font-semibold text-accent decoration-1 underline-offset-4 hover:underline aria-pressed:underline ${/\s/.test(example.label) ? "" : "font-mono"}`}
            >
              {example.label}
            </button>
          ))}
          <span id="names-hint" className="sm:ml-auto">Text you paste stays in this browser.</span>
        </div>
      </div>
      <div className="mb-6 mt-10">
        <p role="status" className="t-heading [overflow-wrap:anywhere]"><Line headline={headline} /><span className="sr-only"> in DocumentDB {version}</span></p>
        {more && <div className="mt-2 text-ink-2">{more}</div>}
      </div>
      {body}
    </>
  );
}
