"use client";

import { useState } from "react";
import CommandSnippet from "../CommandSnippet";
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

  return (
    <div>
      <fieldset className="min-w-0">
        <legend className="sr-only">Choose a release to see what it means for you</legend>
        <Wide chosen={chosen} onChoose={setChosen} />
        <Tall chosen={chosen} onChoose={setChosen} />
      </fieldset>
      <div className="mt-10 grid gap-x-16 gap-y-8 border-t border-rule pt-10 lg:mt-12 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
        <Meaning release={release} onChoose={setChosen} />
        <Commands release={release} />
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
        checked={isChosen}
        onChange={() => onChoose(id)}
        className="sr-only"
        aria-label={`DocumentDB ${id}, ${tracks[track].name}, ${day ? dayFormat.format(new Date(day)) : "skipped"}`}
      />
      <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center">
        <span
          className={`block rounded-full border-2 transition-[width,height,background-color,border-color] duration-200 ${
            isChosen ? `size-[1.375rem] border-accent ${day ? "bg-accent" : "bg-paper"}` : day ? "size-4 border-ink bg-ink group-hover:border-accent group-hover:bg-accent" : "size-4 border-dashed border-ink-3 bg-paper group-hover:border-accent"
          }`}
        />
      </span>
      <span aria-hidden="true" className="ml-1">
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
  const middles: Record<ReleaseId, number> = { "1.0": 0.875, "1.1": 9.25, "1.2": 13.375, "1.3": 20.875 };
  const future = "24.375rem";
  const end = "27.125rem";
  return (
    <div className="max-w-[30rem] lg:hidden">
      <div className="grid grid-cols-2 [overflow-wrap:anywhere]">
        {(["support", "development"] as const).map((id) => (
          <p key={id} className="pr-3">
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
        <svg viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true" className="absolute top-[4.25rem] left-[0.6875rem] h-20 w-1/2 overflow-visible">
          <path vectorEffect="non-scaling-stroke" strokeWidth="2.5" className={lineClass(track === "development")} d="M0 0C0 55 100 25 100 80" />
        </svg>
        {releases.map((release) => (
          <div
            key={release.id}
            className={`absolute ${release.track === "support" ? "-left-[0.1875rem]" : "left-[calc(50%-0.1875rem)]"}`}
            style={{ top: `${middles[release.id] - 0.875}rem` }}
          >
            <Stop release={release} name="release-tall" chosen={chosen} onChoose={onChoose} className="top-0 left-0 min-h-11 gap-2 min-[20rem]:pr-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Meaning({ release, onChoose }: { release: Release; onChoose: (id: ReleaseId) => void }) {
  return (
    <div aria-live="polite" className="max-w-[34rem]">
      <h3 className="t-heading">{release.title}</h3>
      {release.text.map((paragraph) => <p key={paragraph} className="mt-3 text-pretty text-ink-2">{paragraph}</p>)}
      {release.notes ? (
        <NavAnchor link={{ label: `${release.id} release notes`, href: release.notes }} className="link mt-2 inline-flex min-h-11 items-center" />
      ) : (
        <button type="button" onClick={() => onChoose("1.2")} className="btn-quiet mt-5">Show 1.2</button>
      )}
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
