"use client";

import { useEffect, useState } from "react";
import Matrix from "../components/compatibility/Matrix";
import { RunTime } from "../components/compatibility/ResultDetail";
import Icon from "../components/Icon";
import NavAnchor from "../components/NavAnchor";
import { fieldFrame, fieldInput } from "../components/search/fieldFrame";
import { describeRun, fetchReport, getEvidence, reportSource, searchResults, type Evidence, type Report } from "./report";

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; report: Report };

const examples = ["index", "update", "aggregate", "Python"];

function LatestRun({ report }: { report: Report }) {
  const workflow = report.latest_workflow;
  return (
    <div className="max-w-[70ch] text-[0.9375rem] text-ink-2">
      <p>
        {workflow ? (
          <>
            Last run: <RunTime value={workflow.started_at} />. {describeRun(report)}{" "}
            <NavAnchor link={{ label: "See the run on GitHub", href: workflow.run_url }} className="link" />
          </>
        ) : "No run has finished yet."}
        {report.preview && " This is a preview of the report."}
      </p>
      {workflow && workflow.errors.length > 0 && (
        <details className="mt-1">
          <summary className="min-h-8">What the run reported</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">
            {workflow.errors.map((error, index) => <li key={index}>{error}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** What each mark means, for the marks that are on the page */
function Legend({ states, searching }: { states: Set<Evidence>; searching: boolean }) {
  const mark = "mr-1.5 inline-block h-3 w-3 align-[-0.0625rem] overflow-visible";
  return (
    <p className="flex flex-wrap gap-x-6 gap-y-1">
      <span>
        Each dot is one test. <span className="pointer-coarse:hidden">Point at it for its name, or choose</span>
        <span className="hidden pointer-coarse:inline">Choose</span> a result to list them all.
      </span>
      {searching && <span><svg viewBox="0 0 12 12" className={mark} aria-hidden="true"><circle cx="6" cy="6" r="6" className="fill-accent" /></svg>Matches your search</span>}
      {states.has("Failing") && <span><svg viewBox="0 0 12 12" className={mark} aria-hidden="true"><path d="m1.5 1.5 9 9m0-9-9 9" className="stroke-danger" strokeWidth="2.5" strokeLinecap="round" /></svg>Did not pass</span>}
      {states.has("Stale") && <span><svg viewBox="0 0 12 12" className={mark} aria-hidden="true"><circle cx="6" cy="6" r="5" className="fill-paper stroke-ink-3" strokeWidth="1.75" /></svg>Passed, but out of date</span>}
      {states.has("Not tested") && <span><svg viewBox="0 0 12 12" className={mark} aria-hidden="true"><circle cx="6" cy="6" r="3" className="fill-[var(--dot)]" /></svg>Not tested yet</span>}
    </p>
  );
}

export default function CompatibilityDashboard() {
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [request, setRequest] = useState(0);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    fetchReport(signal).then((report) => {
      if (controller.signal.aborted) return;
      setNow(Date.now());
      setLoad({ kind: "ready", report });
    }).catch(() => {
      if (!controller.signal.aborted) setLoad({ kind: "error" });
    });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    if (load.kind !== "ready") return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [load.kind]);

  if (load.kind === "loading") {
    return <p role="status" className="min-h-[36rem] noscript:hidden text-ink-2">Loading the newest results from GitHub…</p>;
  }
  if (load.kind === "error") {
    return (
      <div role="alert" className="max-w-[60ch]">
        <h2 className="t-heading">The results did not load</h2>
        <p className="mt-2 text-ink-2">They come from GitHub, which did not answer. Check your connection and try again, or read the report there.</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setLoad({ kind: "loading" });
              setRequest((attempt) => attempt + 1);
            }}
          >
            Try again
          </button>
          <NavAnchor link={{ label: "View report on GitHub", href: reportSource }} className="link inline-flex min-h-11 items-center font-semibold" />
        </div>
      </div>
    );
  }

  const { report } = load;
  const results = report.integrations;
  if (results.length === 0) {
    return (
      <div className="space-y-3">
        <p role="status">No results have been published yet.</p>
        <LatestRun report={report} />
      </div>
    );
  }

  const matches = searchResults(results, query);
  const searching = matches.some(({ tests }) => tests.size > 0);
  const drivers = new Set(matches.map(({ result }) => result.integration)).size;
  const every = new Set(results.map(({ integration }) => integration)).size;
  const most = Math.max(0, ...matches.map(({ tests }) => tests.size));
  const least = Math.min(...matches.map(({ tests }) => tests.size));
  const where = drivers === every ? `in all ${every} drivers and frameworks` : `in ${drivers} of ${every} drivers and frameworks`;
  const answer = !query.trim()
    ? `${every} drivers and frameworks`
    : matches.length === 0
      ? "Nothing found"
      : searching
        ? `${least === most ? most : `${least} to ${most}`} ${most === 1 ? "test" : "tests"}${drivers > 1 ? " each" : ""}, ${where}`
        : `${drivers} of ${every} drivers`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <div className={`${fieldFrame} w-full sm:max-w-[26rem]`}>
          <Icon name="search" className="h-5 w-5 text-ink-3" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
            aria-label="Find a driver or a test"
            placeholder="Find a driver or a test"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className={fieldInput}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-2 hover:text-ink">
              <Icon name="close" className="h-4 w-4" />
              <span className="sr-only">Clear the search field</span>
            </button>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 text-[0.9375rem] text-ink-2">
          Try
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              aria-pressed={query === example}
              onClick={() => setQuery(query === example ? "" : example)}
              className="min-h-11 rounded-sm font-semibold text-accent decoration-1 underline-offset-4 hover:underline aria-pressed:underline"
            >
              {example}
            </button>
          ))}
        </p>
      </div>

      <div className="mt-8">
        {matches.length > 0 ? <Matrix results={results} matches={matches} now={now} /> : (
          <div className="border-y border-rule py-10">
            <h2 className="t-heading">No driver or test matches “{query.trim()}”</h2>
            <p className="mt-2 max-w-[56ch] text-ink-2">
              That means it has not been tested here. It does not mean that it fails.
            </p>
            <button type="button" onClick={() => setQuery("")} className="btn-quiet mt-5">Show all drivers</button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 text-[0.9375rem] text-ink-2">
        <Legend states={new Set(matches.map(({ result }) => getEvidence(result, now)))} searching={searching} />
        <p role="status" className="font-semibold text-ink">{answer}</p>
      </div>
      <div className="mt-10"><LatestRun report={report} /></div>
    </>
  );
}
