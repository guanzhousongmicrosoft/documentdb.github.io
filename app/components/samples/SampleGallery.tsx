"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useId, useRef } from "react";
import { withBasePath } from "../../services/sitePath";
import { choose, inline, optionsOf, type Choice, type CountedOption, type Entry } from "./gallery";
import SampleList from "./SampleList";

const everything: Choice = { shows: "", language: "" };

type OptionsProps = {
  title: string;
  /** Names the choice that filters nothing */
  all: string;
  options: CountedOption[];
  chosen: string;
  /** Missing until the page has started */
  onChoose?: (id: string) => void;
};

/** One filter: a menu on small screens, where the list has to stay in view, and a plain list beside it on large ones */
function Options({ title, all, options, chosen, onChoose }: OptionsProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <div className="lg:hidden">
        <label htmlFor={id} className="mb-1.5 block font-semibold">{title}</label>
        <select id={id} value={chosen} disabled={!onChoose} onChange={(event) => onChoose?.(event.target.value)} className="input">
          <option value="">{all}</option>
          {options.map((option) => <option key={option.id} value={option.id}>{`${option.label} (${option.count})`}</option>)}
        </select>
      </div>
      <div role="group" aria-label={title} className="hidden lg:block">
        <p className="min-h-11 content-center font-semibold">{title}</p>
        <ul className="-ml-3">
          {options.map((option) => {
            const selected = option.id === chosen;
            return (
              <li key={option.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={!onChoose}
                  onClick={() => onChoose?.(selected ? "" : option.id)}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-left ${
                    selected ? "bg-soft font-semibold text-ink forced-colors:outline" : "text-ink-2 hover:text-ink active:bg-sunken"
                  }`}
                >
                  {option.label}
                  <span className={`text-[0.9375rem] tabular-nums ${selected ? "text-ink" : "text-ink-3"}`}>
                    {option.count}<span className="sr-only"> {option.count === 1 ? "sample" : "samples"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** The filters and the list. Without `onChoose` it is the page before its scripts have started. */
export function GalleryView({ entries, choice = everything, onChoose }: {
  entries: Entry[];
  choice?: Choice;
  onChoose?: (choice: Choice) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const options = optionsOf(entries, choice);
  const shown = choose(entries, choice);
  const filtered = choice.shows !== "" || choice.language !== "";

  const apply = onChoose && ((change: Partial<Choice>) => {
    onChoose({ ...choice, ...change });
    // The filters stay in view next to a long list, so a new list has to start at its top
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView();
  });
  const showAll = () => {
    apply?.(everything);
    // The button goes away with the filters
    count.current?.focus({ preventScroll: true });
  };
  const topic = options.shows.find(({ id }) => id === choice.shows)?.label;
  const labels = [options.languages.find(({ id }) => id === choice.language)?.label, topic && inline(topic)].filter(Boolean);

  return (
    <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="no-print">
        {!onChoose && <noscript><p className="text-[0.9375rem] text-ink-2">Filters need JavaScript. This is the full list.</p></noscript>}
        <div className="grid gap-x-3 gap-y-3 min-[15rem]:grid-cols-2 sm:max-w-[34rem] sm:gap-x-5 lg:sticky lg:top-24 lg:block lg:space-y-7 noscript:hidden">
          <Options title="What it shows" all="Everything" options={options.shows} chosen={choice.shows} onChoose={apply && ((shows) => apply({ shows }))} />
          <Options title="Language" all="Any" options={options.languages} chosen={choice.language} onChoose={apply && ((language) => apply({ language }))} />
        </div>
      </div>
      <div ref={list} className="min-w-0">
        <div className="flex min-h-11 items-center gap-x-5">
          <p ref={count} role="status" tabIndex={-1}>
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

/** The same view with its filters in the address */
export default function SampleGallery({ entries }: { entries: Entry[] }) {
  const parameters = useSearchParams();
  const pathname = usePathname();
  const all = optionsOf(entries, everything);
  // An address from elsewhere may name something that is not here; it then filters nothing
  const known = (options: CountedOption[], name: string) => {
    const value = parameters.get(name) ?? "";
    return options.some(({ id }) => id === value) ? value : "";
  };

  const apply = (choice: Choice) => {
    const query = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(choice)) {
      if (value) query.set(name, value);
      else query.delete(name);
    }
    window.history.replaceState(null, "", withBasePath(pathname) + (query.size > 0 ? `?${query}` : ""));
  };

  return (
    <GalleryView
      entries={entries}
      choice={{ shows: known(all.shows, "shows"), language: known(all.languages, "language") }}
      onChoose={apply}
    />
  );
}
