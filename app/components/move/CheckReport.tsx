"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import type { Answer } from "../../compatibility/answers";
import { stateWords } from "../../compatibility/answers";
import { asMarkdown, entryOf, sortUses, stopsCopy, verdict } from "../../lib/move/summary";
import type { Use } from "../../lib/move/types";
import type { SupportState } from "../../lib/support/types";
import { Mark } from "../compatibility/StateMark";
import Icon from "../Icon";
import Databases from "./Databases";
import { useMove, type Report } from "./Stage";

const shown = 14;
const DAY = 86_400;
const count = (value: number) => value.toLocaleString("en-US");
/** Long paths break after a slash */
const breakable = (path: string) => path.replaceAll("/", "/\u200b");

function Where({ use, fromServer }: { use: Use<Answer>; fromServer: boolean }) {
  if (fromServer) return <>Run {count(use.total)} {use.total === 1 ? "time" : "times"}</>;
  const [first, ...others] = use.places;
  if (!first) return null;
  // Pasted text
  if (!first.file) return <>{use.places.length === 1 ? "Line" : "Lines"} {use.places.map(({ line }) => line).join(", ")}</>;
  const more = use.total - 1;
  return (
    <>
      <span className="font-mono text-[0.94em]">{breakable(first.file)}:{first.line}</span>
      {more > 0 && (others.length > 0
        ? (
          <details className="inline [&[open]]:block">
            <summary className="ml-2 inline cursor-pointer text-accent hover:underline">and {count(more)} more</summary>
            <ul className="mt-1 font-mono text-[0.94em]">
              {others.map(({ file, line }) => <li key={`${file}:${line}`}>{breakable(file)}:{line}</li>)}
              {more > others.length && <li className="font-sans">and {count(more - others.length)} more places</li>}
            </ul>
          </details>
        )
        : ` and ${count(more)} more`)}
    </>
  );
}

const Code = ({ children }: { children: string }) => <span className="font-mono text-[0.94em]">{children}</span>;
const listed = (names: string[]) => names.map((name, index) => (
  <Fragment key={name}>{index > 0 && (index === names.length - 1 ? " and " : ", ")}<Code>{name}</Code></Fragment>
));

/** A name that somebody has to look at, with the reason and the places in the code */
function Row({ use, state, fromServer }: { use: Use<Answer>; state: SupportState; fromServer: boolean }) {
  const { page, note } = entryOf(use, state) ?? {};
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 border-t border-rule py-4">
      <span className="pt-[0.4rem]"><Mark state={state} className="h-4 w-4" /></span>
      <div className="[overflow-wrap:anywhere]">
        <p>
          {page
            ? <Link href={page} prefetch={false} className="link font-mono text-[0.94em] font-semibold">{use.name}</Link>
            : <span className="font-mono text-[0.94em] font-semibold">{use.name}</span>}
          {state !== "works" && <span className="ml-2.5 text-ink-2">{stateWords[state]}</span>}
        </p>
        {note && <p className="mt-0.5 text-pretty">{note}</p>}
        <p className="mt-0.5 text-[0.9375rem] text-ink-2"><Where use={use} fromServer={fromServer} /></p>
      </div>
    </li>
  );
}

/** What the visitor's own app uses, what does not work first */
export default function CheckReport({ report, version, onClear, onAskDatabase }: {
  report: Report;
  version: string;
  onClear: () => void;
  onAskDatabase: () => void;
}) {
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const { trouble, unknown, differs, works } = sortUses(report.uses);
  const fromServer = report.from === "server";
  const stopping = report.from === "code" ? stopsCopy(report) : [];
  const { database } = useMove();
  const chosen = report.from === "server" && report.databases.some(({ name }) => name === database) ? database : undefined;

  return (
    <div>
      <p role="status" className="t-heading text-balance">{verdict(report)}</p>
      {/* Pasted text has no files */}
      <p className="mt-2 text-ink-2 empty:hidden">
        {report.from === "code"
          ? report.files > 0 && <>{report.folder ? <><b className="font-semibold text-ink">{report.folder}</b>: </> : null}{count(report.files)} {report.files === 1 ? "file" : "files"} read, {count(report.matching)} with MongoDB in {report.matching === 1 ? "it" : "them"}.</>
          : <>MongoDB {report.version}{report.seconds ? `, counting for ${since(report.seconds)}` : ""}. {(report.seconds ?? DAY) < DAY && "The count starts again with every restart, so a server that has run for longer tells more."}</>}
      </p>
      {report.from === "server" && report.uncounted.length > 0 && (
        <p className="mt-3 max-w-[62ch] text-ink-2">
          This version does not count its {report.uncounted.join(" and ")}. Look for those in your code.
        </p>
      )}
      {report.from === "server" && report.unread.length > 0 && (
        <div className="mt-3 max-w-[62ch] text-ink-2">
          <p>Your account could not read:</p>
          <ul className="mt-1 list-disc pl-5">{report.unread.map((part) => <li key={part}>{part}</li>)}</ul>
        </div>
      )}

      {trouble.length > 0 && (
        <ul className="mt-6 border-b border-rule">
          {trouble.map(({ use, state }) => <Row key={use.name + state} use={use} state={state} fromServer={fromServer} />)}
        </ul>
      )}

      {stopping.length > 0 && (
        <p className="mt-5 max-w-[62ch]">
          The copy in step 2 stops at {listed(stopping)}.{" "}
          <button type="button" onClick={onAskDatabase} className="link inline font-semibold">Check your database</button> too, and
          step 2 has the commands for {stopping.length === 1 ? "it" : "them"}.
        </p>
      )}

      {unknown.length > 0 && (
        <p className="mt-6 max-w-[62ch]">
          Nobody has tried {unknown.length === 1 ? "this one" : `these ${unknown.length}`} yet:{" "}
          {listed(unknown.map(({ name }) => name))}.
        </p>
      )}

      {differs.length > 0 && (
        <div className="mt-7">
          <h3 className="font-semibold">{differs.length === 1 ? "This one works, with a difference" : "These work, with a difference"}</h3>
          <ul className="mt-3 border-b border-rule">
            {differs.map((use) => <Row key={use.name} use={use} state="works" fromServer={fromServer} />)}
          </ul>
        </div>
      )}

      {works.length > 0 && (
        <div className="mt-6">
          <h3 className="flex items-center gap-2.5 font-semibold"><Mark state="works" className="h-4 w-4" />{differs.length > 0 ? "The others work" : trouble.length + unknown.length > 0 ? "These work" : "What it uses"}</h3>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {(all ? works : works.slice(0, shown)).map(({ name, total }) => (
              <li key={name}><span className="font-mono text-[0.94em]">{name}</span> <span className="text-[0.9375rem] text-ink-2">{count(total)}</span></li>
            ))}
            {!all && works.length > shown && (
              <li><button type="button" onClick={() => setAll(true)} className="min-h-6 font-semibold text-accent hover:underline">and {works.length - shown} more</button></li>
            )}
          </ul>
        </div>
      )}

      {report.from === "server" && <Databases databases={report.databases} obstacles={report.obstacles} />}

      <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-3">
        {(report.uses.length > 0 || chosen) && <a href="#copy" className="btn">{chosen ? <>See the commands for {chosen}</> : "Copy your data"}</a>}
        {trouble.length + unknown.length + differs.length > 0 && (
          <button
            type="button"
            className="btn-quiet"
            onClick={async () => {
              await navigator.clipboard.writeText(asMarkdown(report, version)).then(() => setCopied(true), () => {});
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Icon name={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy as a checklist"}
          </button>
        )}
        <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center px-2 font-semibold text-accent hover:underline">Check something else</button>
      </div>
      {report.uses.length > 0 && (
        <p className="mt-5 max-w-[62ch] text-[0.9375rem] text-ink-2">
          {fromServer && "MongoDB does not count collations in queries or snapshot reads. Check the folder of your app for those. "}
          This compares names, not behavior. Before you switch, run your own tests against DocumentDB.
        </p>
      )}
    </div>
  );
}

function since(seconds: number): string {
  for (const [unit, length] of [["day", DAY], ["hour", 3600], ["minute", 60]] as const) {
    const amount = Math.floor(seconds / length);
    if (amount >= 1) return `${count(amount)} ${unit}${amount === 1 ? "" : "s"}`;
  }
  return "less than a minute";
}
