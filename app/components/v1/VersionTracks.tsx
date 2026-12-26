"use client";

import { useEffect, useRef, useState } from "react";
import CommandSnippet from "../CommandSnippet";
import { useEarlyChoice } from "../install/useEarlyChoice";
import NavAnchor from "../NavAnchor";
import { releases, tracks, type Release, type ReleaseId } from "./releases";

const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Where each release stands along its line, in percent. Dates are to scale from
 * October 19 to the end of the drawing. 1.1 has no date, so it stands between
 * its neighbours. The lines are dashed where the future begins.
 */
const along: Record<ReleaseId, number> = { "1.0": 0, "1.1": 17, "1.2": 29.7, "1.3": 78 };
/** The upper and the lower line, in percent of the drawing's height */
const LANES = { support: 26, development: 72 };
const FUTURE = 82;
/** Half a dot, so that the first one lines up with the text above it */
const INSET = "0.6875rem";

export default function VersionTracks() {
  const [chosen, setChosen] = useState<ReleaseId>("1.0");
  const release = releases.find(({ id }) => id === chosen)!;
  const choices = useEarlyChoice(chosen, (id) => setChosen(id as ReleaseId));
  const meaning = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const answered = useRef(chosen);

  // On a small screen the answer to a choice may be below the edge
  useEffect(() => {
    if (answered.current === chosen) return;
    answered.current = chosen;
    if (title.current!.getBoundingClientRect().bottom > window.innerHeight) meaning.current!.scrollIntoView({ block: "nearest" });
  }, [chosen]);

  function showReplacement(id: ReleaseId) {
    setChosen(id);
    // The button goes away with the release it belongs to
    title.current!.focus({ preventScroll: true });
  }

  return (
    <div>
      <fieldset ref={choices} className="min-w-0">
        <legend className="sr-only">Choose a release to see what it means for you</legend>
        <Wide chosen={chosen} onChoose={setChosen} />
        <Tall chosen={chosen} onChoose={setChosen} />
      </fieldset>
      <div className="mt-8 grid gap-x-16 gap-y-8 border-t border-rule pt-8 lg:mt-12 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:pt-10">
        <div ref={meaning} aria-live="polite" className="max-w-[34rem] scroll-mb-5">
          <h3 ref={title} tabIndex={-1} className="t-heading">{release.title}</h3>
          {release.text.map((paragraph) => <p key={paragraph} className="mt-3 text-pretty text-ink-2">{paragraph}</p>)}
          {release.notes ? (
            <NavAnchor link={{ label: `${release.id} release notes`, href: release.notes }} className="link mt-2 inline-flex min-h-11 items-center" />
          ) : (
            <button type="button" onClick={() => showReplacement("1.2")} className="btn-quiet mt-5">Show 1.2</button>
          )}
        </div>
        {release.steps ? <Facts release={release} /> : <Commands release={release} />}
      </div>
    </div>
  );
}

type Choice = { chosen: ReleaseId; onChoose: (id: ReleaseId) => void };

function Stop({ release, name, chosen, onChoose, className }: Choice & { release: Release; name: string; className: string }) {
  const { id, day, track } = release;
  const isChosen = chosen === id;
  return (
    <label className={`group absolute flex cursor-pointer rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-accent ${className}`}>
      <input
        type="radio"
        name={name}
        value={id}
        checked={isChosen}
        onChange={() => onChoose(id)}
        className="sr-only"
        aria-label={`DocumentDB ${id}, ${tracks[track].name}, ${day ? dayFormat.format(new Date(day)) : "skipped"}`}
      />
      <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center">
        <span
          className={`block rounded-full border-2 transition-[width,height,background-color,border-color] duration-200 ${
            isChosen ? `size-[1.375rem] border-accent forced-color-adjust-none forced-colors:border-[Highlight] ${day ? "bg-accent forced-colors:bg-[Highlight]" : "bg-paper forced-colors:bg-[Canvas]"}` : day ? "size-4 border-ink bg-ink forced-color-adjust-none forced-colors:border-[CanvasText] forced-colors:bg-[CanvasText] group-hover:border-accent group-hover:bg-accent" : "size-4 border-dashed border-ink-3 bg-paper group-hover:border-accent"
          }`}
        />
      </span>
      <span aria-hidden="true" className="min-[12rem]:ml-1">
        <span className={`block font-display text-[1.375rem] leading-7 font-bold ${isChosen ? "text-accent" : day ? "text-ink group-hover:text-accent" : "text-ink-3 group-hover:text-accent"}`}>{id}</span>
        <span className="block text-[0.9375rem] leading-snug whitespace-nowrap text-ink-2">{day ? shortDay.format(new Date(day)) : "Skipped"}</span>
      </span>
    </label>
  );
}

const lineClass = (isChosen: boolean) => `fill-none transition-[stroke] duration-200 ${isChosen ? "stroke-accent" : "stroke-ink"}`;

/** Time runs to the right. The development line leaves the other at 1.0 and moves on. */
function Wide({ chosen, onChoose }: Choice) {
  const track = releases.find(({ id }) => id === chosen)!.track;
  const support = LANES.support * 2.6;
  const development = LANES.development * 2.6;
  const future = FUTURE * 10;
  return (
    <div className="relative hidden h-[16.25rem] lg:block">
      <svg
        viewBox="0 0 1000 260"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-y-0 right-0 h-full"
        style={{ left: INSET, width: `calc(100% - ${INSET})` }}
      >
        <g strokeWidth="2.5">
          <g className={lineClass(track === "development")}>
            <path vectorEffect="non-scaling-stroke" d={`M0 ${support}C60 ${support} 50 ${development} 115 ${development}H${future}`} />
            <path vectorEffect="non-scaling-stroke" strokeDasharray="7 7" d={`M${future} ${development}H1000`} />
          </g>
          <g className={lineClass(track === "support")}>
            <path vectorEffect="non-scaling-stroke" d={`M0 ${support}H${future}`} />
            <path vectorEffect="non-scaling-stroke" strokeDasharray="7 7" d={`M${future} ${support}H1000`} />
          </g>
        </g>
      </svg>
      {(["support", "development"] as const).map((id) => (
        <p key={id} className="absolute right-0 bg-paper pl-4 text-right" style={{ top: `calc(${LANES[id]}% - 3.75rem)` }}>
          <span className="block font-semibold">{tracks[id].name}</span>
          <span className="block text-[0.9375rem] leading-snug text-ink-2">{tracks[id].rule}</span>
        </p>
      ))}
      {releases.map((release) => (
        <div key={release.id} className="absolute" style={{ left: `calc(${INSET} + (100% - ${INSET}) * ${along[release.id] / 100})`, top: `${LANES[release.track]}%` }}>
          <Stop
            release={release}
            name="release-wide"
            chosen={chosen}
            onChoose={onChoose}
            className="top-[-0.875rem] left-[-0.875rem] w-20 flex-col gap-1.5"
          />
        </div>
      ))}
    </div>
  );
}

/** On a phone time runs down, with the two lines side by side */
function Tall({ chosen, onChoose }: Choice) {
  const track = releases.find(({ id }) => id === chosen)!.track;
  // The middle of each stop. All lengths are in rem, so the drawing grows with the text.
  const middles: Record<ReleaseId, number> = { "1.0": 0.875, "1.1": 6.75, "1.2": 10.375, "1.3": 15 };
  const future = "17.125rem";
  const end = "19.875rem";
  return (
    <div className="max-w-[30rem] lg:hidden">
      <div className="grid grid-cols-2 [overflow-wrap:anywhere]">
        {(["support", "development"] as const).map((id) => (
          <p key={id} className="pr-1 max-[18rem]:hyphens-auto min-[18rem]:pr-3">
            <span className="block font-semibold">{tracks[id].name}</span>
            <span className="block text-[0.9375rem] leading-snug text-ink-2">{tracks[id].rule}</span>
          </p>
        ))}
      </div>
      <div className="relative mt-4" style={{ height: end }}>
        <svg aria-hidden="true" className="absolute top-0 left-[0.6875rem] h-full w-1/2 overflow-visible">
          <g strokeWidth="2.5">
            <g className={lineClass(track === "development")}>
              <line x1="100%" x2="100%" y1={`${middles["1.1"]}rem`} y2={future} />
              <line x1="100%" x2="100%" y1={future} y2={end} strokeDasharray="7 7" />
            </g>
            <g className={lineClass(track === "support")}>
              <line x1="0" x2="0" y1={`${middles["1.0"]}rem`} y2={future} />
              <line x1="0" x2="0" y1={future} y2={end} strokeDasharray="7 7" />
            </g>
          </g>
        </svg>
        {/* The branch stretches with the width, so it is a drawing of its own */}
        <svg viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true" className="absolute top-[2.75rem] left-[0.6875rem] h-16 w-1/2 overflow-visible">
          <path vectorEffect="non-scaling-stroke" strokeWidth="2.5" className={lineClass(track === "development")} d="M0 0C0 55 100 25 100 80" />
        </svg>
        {releases.map((release) => (
          <div
            key={release.id}
            className={`absolute ${release.track === "support" ? "-left-[0.1875rem]" : "left-[calc(50%-0.1875rem)]"}`}
            style={{ top: `${middles[release.id] - 0.875}rem` }}
          >
            <Stop release={release} name="release-tall" chosen={chosen} onChoose={onChoose} className="top-0 left-0 min-h-11 min-[12rem]:gap-2 min-[20rem]:pr-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** For the release whose steps are further down this page: what it is called there, and the way to them */
function Facts({ release: { id, image, installer, steps } }: { release: Release }) {
  return (
    <div className="min-w-0">
      <dl className="max-lg:border-t max-lg:border-rule">
        {[
          { term: "Container image", name: `documentdb-local:${image}`, note: "DocumentDB 1.0 on PostgreSQL 17." },
          { term: "Linux installer", name: installer!.flag, note: installer!.note },
        ].map(({ term, name, note }) => (
          <div key={term} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 lg:first:pt-1.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="font-semibold">{term}</dt>
            <dd>
              <code className="font-mono text-[0.9375rem] [overflow-wrap:anywhere]">{name}</code>
              <span className="mt-0.5 block text-[0.9375rem] leading-normal text-pretty text-ink-2">{note}</span>
            </dd>
          </div>
        ))}
      </dl>
      <a href={steps} className="btn mt-6">Run {id}</a>
    </div>
  );
}

function Commands({ release: { id, image, installer } }: { release: Release }) {
  if (!image || !installer) return null;
  return (
    <div className="min-w-0 space-y-6">
      <div>
        <p className="mb-2 font-semibold">Container image</p>
        <CommandSnippet
          command={`docker pull ghcr.io/documentdb/documentdb/documentdb-local:${image}`}
          label={`the command that downloads the ${id} image`}
        />
      </div>
      <div>
        <p className="mb-2 font-semibold">Clean Linux host</p>
        <CommandSnippet
          command={`curl -fsSLo documentdb-install.sh https://documentdb.io/install.sh &&\nsudo sh documentdb-install.sh${installer.flag && ` ${installer.flag}`}`}
          label={`the command that installs ${id} on Linux`}
        />
        <p className="mt-2 text-[0.9375rem] leading-normal text-pretty text-ink-2">{installer.note}</p>
      </div>
    </div>
  );
}
