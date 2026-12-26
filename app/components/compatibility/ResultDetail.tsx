import { nameOf, whyStale, type Evidence, type Result } from "../../compatibility/report";
import { groupTests, testLabel } from "../../compatibility/tests";
import NavAnchor from "../NavAnchor";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export function RunTime({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))} UTC</time>;
}

const outcomes: Record<Evidence, string> = {
  Working: "Finished, every test passed", Failing: "Finished, with failing tests", Stale: "Out of date", "Not tested": "Did not finish",
};

/** The first line says what went wrong; the rest can be the log of a whole container */
function Diagnostic({ error }: { error: string }) {
  const [first, ...rest] = error.trim().split("\n");
  return (
    <div className="mt-6 text-[0.9375rem]">
      <p className="font-semibold">What the newest run reported</p>
      <p className="code mt-1 max-w-[80ch] text-[0.875rem] text-ink-2 [overflow-wrap:anywhere]">{first}</p>
      {rest.length > 0 && (
        <details className="mt-1">
          <summary className="w-fit content-center py-2 font-semibold text-accent">The rest of the log</summary>
          <pre className="code mt-1 max-h-80 overflow-auto whitespace-pre-wrap text-[0.8125rem] text-ink-2 [overflow-wrap:anywhere]" tabIndex={0}>{rest.join("\n")}</pre>
        </details>
      )}
    </div>
  );
}

export default function ResultDetail({ result, state, lit, now }: { result: Result; state: Evidence; lit: Set<string>; now: number }) {
  const name = nameOf(result);
  const partial = result.conclusive_at !== null && result.passed < result.expected;
  const facts = [
    { term: "Last finished run", value: result.conclusive_at ? <RunTime value={result.conclusive_at} /> : "None" },
    {
      term: "Newest run",
      value: result.last_attempt
        ? result.last_attempt === result.conclusive_at ? "The same" : <>{outcomes[result.latest_attempt_state]}, <RunTime value={result.last_attempt} /></>
        : "None",
    },
    { term: "Profile", value: <span className="font-mono text-[0.875rem]">{result.profile}</span> },
  ];
  return (
    <div className="pt-6 pb-10">
      <h4 className="t-subheading">{name} {result.upstream_version} on DocumentDB {result.documentdb_release_tag}</h4>
      {state === "Stale" && <p className="mt-1.5 max-w-[62ch] text-ink-2">{whyStale(result, now)}</p>}
      {state === "Not tested" && <p className="mt-1.5 max-w-[62ch] text-ink-2">These are the tests it will run. None has a result, because no run has finished.</p>}
      {partial && (
        <p className="mt-1.5 max-w-[62ch] text-ink-2">
          {result.expected - result.passed} of these {result.expected} did not pass. The report gives the number, not the names. The run on GitHub has both.
        </p>
      )}
      <div className="mt-5 gap-x-10 sm:columns-2 lg:columns-4">
        {groupTests(result.scenarios).map(({ title, tests }) => (
          <div key={title} className="mb-5 break-inside-avoid">
            <h5 className="text-[0.9375rem] text-ink-3">{title}</h5>
            <ul className="mt-0.5">
              {tests.map((test) => (
                <li key={test} className="py-0.5">
                  {lit.has(test) ? <mark className="rounded-sm bg-soft font-semibold text-accent">{testLabel(test)}</mark> : testLabel(test)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-[0.9375rem]">
        {facts.map(({ term, value }) => (
          <div key={term} className="min-w-0">
            <dt className="text-ink-3">{term}</dt>
            <dd className="[overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {result.error && <Diagnostic error={result.error} />}
      <p className="mt-4 flex flex-wrap gap-x-6">
        {result.run_url && <NavAnchor link={{ label: "See the newest run", href: result.run_url }} className="link inline-flex min-h-11 items-center font-semibold" />}
        <NavAnchor link={{ label: `${name} on GitHub`, href: result.repository }} className="link inline-flex min-h-11 items-center font-semibold" />
      </p>
    </div>
  );
}
