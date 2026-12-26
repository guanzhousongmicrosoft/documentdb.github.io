"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { withBasePath } from "../../services/sitePath";
import { choose, optionsOf, type Choice, type CountedOption, type Entry } from "./gallery";
import SampleList from "./SampleList";

function Options({ title, options, chosen, onChoose }: {
  title: string;
  options: CountedOption[];
  chosen: string;
  onChoose: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <p className="font-semibold lg:min-h-11 lg:content-center">{title}</p>
      <ul className="mt-1.5 -ml-3 flex flex-wrap lg:mt-0 lg:flex-col">
        {options.map(({ id, label, count }) => {
          const selected = id === chosen;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onChoose(selected ? "" : id)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left lg:min-h-10 ${
                  selected ? "bg-soft font-semibold text-ink" : "text-ink-2 hover:text-ink active:bg-sunken"
                }`}
              >
                {label}
                <span className={`text-[0.9375rem] tabular-nums ${selected ? "text-ink" : "text-ink-3"}`}>
                  {count}<span className="sr-only"> {count === 1 ? "sample" : "samples"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function SampleGallery({ entries }: { entries: Entry[] }) {
  const parameters = useSearchParams();
  const pathname = usePathname();
  const list = useRef<HTMLDivElement>(null);
  const all = optionsOf(entries, { shows: "", language: "" });
  // An address from elsewhere may name something that is not here; it then filters nothing
  const known = (options: CountedOption[], name: string) => {
    const value = parameters.get(name) ?? "";
    return options.some(({ id }) => id === value) ? value : "";
  };
  const choice: Choice = { shows: known(all.shows, "shows"), language: known(all.languages, "language") };
  const options = optionsOf(entries, choice);
  const shown = choose(entries, choice);
  const filtered = choice.shows !== "" || choice.language !== "";

  const apply = (next: Choice) => {
    const query = new URLSearchParams(Object.entries(next).filter(([, value]) => value)).toString();
    window.history.replaceState(null, "", withBasePath(pathname) + (query ? `?${query}` : ""));
    // The filters stay in view next to a long list, so a new list has to start at its top
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView();
  };
  const showAll = () => apply({ shows: "", language: "" });
  const labels = [
    options.languages.find(({ id }) => id === choice.language)?.label,
    options.shows.find(({ id }) => id === choice.shows)?.label.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()),
  ].filter(Boolean);

  return (
    <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="no-print">
        <div className="space-y-5 lg:sticky lg:top-24 lg:space-y-7">
          <Options title="What it shows" options={options.shows} chosen={choice.shows} onChoose={(shows) => apply({ ...choice, shows })} />
          <Options title="Language" options={options.languages} chosen={choice.language} onChoose={(language) => apply({ ...choice, language })} />
        </div>
      </div>
      <div ref={list} className="min-w-0">
        <div className="flex min-h-11 items-center gap-x-5">
          <p role="status">
            {filtered ? `${shown.length} of ${entries.length} samples` : `All ${entries.length} samples`}
          </p>
          {filtered && shown.length > 0 && <button type="button" onClick={showAll} className="link min-h-11 font-semibold">Show all</button>}
        </div>
        {shown.length > 0 ? <SampleList entries={shown} shows={choice.shows} /> : (
          <div className="border-y border-rule py-11">
            <h2 className="t-heading">No sample for {labels.join(" and ")} yet</h2>
            <p className="mt-2.5 max-w-[52ch] text-ink-2">
              Turn one of the two filters off to see what is close, or write the first one.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              <button type="button" onClick={showAll} className="btn-quiet">Show all {entries.length}</button>
              <a href="#contribute" className="link inline-flex min-h-11 items-center font-semibold">How to add a sample</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
