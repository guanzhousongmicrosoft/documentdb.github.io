import { useLayoutEffect, useRef, useState } from "react";
import { getEvidence, releasesOf, toRows, type Match, type Result } from "../../compatibility/report";
import { groupTests } from "../../compatibility/tests";
import ResultCell from "./ResultCell";
import ResultDetail from "./ResultDetail";

const nothing: Set<string> = new Set();
const orderOf = (result: Result) => groupTests(result.scenarios).flatMap(({ tests }) => tests);

export default function Matrix({ results, matches, now }: { results: Result[]; matches: Match[]; now: number }) {
  const [open, setOpen] = useState<{ row: string; release: string } | null>(null);
  // Closing a list above the chosen result would move that result away from the pointer
  const held = useRef<{ button: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!held.current) return;
    const { button, top } = held.current;
    held.current = null;
    window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: "instant" });
  }, [open]);

  // The columns stay when a search leaves few rows
  const releases = releasesOf(results);
  const lit = new Map(matches.map(({ result, tests }) => [result, tests]));
  const columns = { "--columns": `minmax(12rem, 0.62fr) repeat(${releases.length}, minmax(0, 1fr))` } as React.CSSProperties;

  return (
    <div style={columns}>
      <div aria-hidden="true" className="hidden gap-x-12 border-b border-control pb-2.5 text-[0.9375rem] font-semibold text-ink-2 lg:grid lg:grid-cols-(--columns)">
        <span>Driver or framework</span>
        {releases.map(({ version, tag }) => <span key={version}>DocumentDB {tag}</span>)}
      </div>
      <ul>
        {toRows(matches.map(({ result }) => result)).map((row) => {
          const selected = open?.row === row.key ? row.results.get(open.release) : undefined;
          const panelId = `tests-${row.key.replace(/[^\w-]+/g, "-")}`;
          return (
            <li key={row.key} className="border-t border-rule first:border-t-0 last:border-b max-lg:first:border-t">
              <div className="grid gap-x-12 py-4 sm:grid-cols-2 lg:grid-cols-(--columns) lg:py-1.5">
                <div className="pb-1 sm:col-span-2 lg:col-span-1 lg:py-3">
                  <h2 className="t-subheading">{row.name}</h2>
                  <p className="text-[0.9375rem] text-ink-2">{row.version}, {row.runtime}</p>
                </div>
                {releases.map(({ version, tag }) => {
                  const result = row.results.get(version);
                  if (!result) return <p key={version} className="py-3 text-[0.9375rem] text-ink-2">No result for {tag} in this report</p>;
                  const isOpen = selected === result;
                  return (
                    <div key={version} className="min-w-0">
                      <ResultCell
                        result={result}
                        state={getEvidence(result, now)}
                        name={`${row.name} ${row.version}`}
                        order={orderOf(result)}
                        lit={lit.get(result) ?? nothing}
                        open={isOpen}
                        panelId={panelId}
                        onToggle={(button) => {
                          held.current = { button, top: button.getBoundingClientRect().top };
                          setOpen(isOpen ? null : { row: row.key, release: version });
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div id={panelId} hidden={!selected}>
                {selected && <ResultDetail result={selected} state={getEvidence(selected, now)} lit={lit.get(selected) ?? nothing} now={now} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
