"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Answer } from "../../compatibility/answers";
import { worst } from "../../lib/support/find";
import type { AskedReport } from "../../lib/move/askServer";
import { places, type PlaceId } from "../../lib/move/commands";
import { oneEach, sortUses } from "../../lib/move/summary";
import type { CodeReport } from "../../lib/move/types";
import { useDockerSetup } from "../install/dockerSetup";
import MoveFigure, { type AppLine, type Scene } from "./MoveFigure";
import { useKept } from "./useKept";

export const steps = ["check", "copy", "connect", "back"] as const;
type Step = (typeof steps)[number];

const scenes: Record<Step | "all", Scene> = {
  all: { copied: true, connected: "new", checked: true },
  check: { copied: false, connected: "old", checked: true },
  copy: { copied: true, connected: "old", checked: true },
  connect: { copied: true, connected: "new", checked: true },
  back: { copied: true, connected: "old", checked: true },
};

/** What to check: the code, the database, or one query */
export type Way = "code" | "server" | "query";
export type Report = CodeReport<Answer> | AskedReport<Answer>;
type Reports = Partial<Record<Way, Report>>;
type Move = {
  /** Null until someone chooses. Then the style sheet decides. */
  way: Way | null;
  setWay: (way: Way) => void;
  /** What was found the chosen way */
  report: Report | undefined;
  setReport: (way: Way, report: Report | undefined) => void;
  /** What the visitor's MongoDB said about itself, whichever way is open */
  asked: AskedReport<Answer> | undefined;
  /** The user name and password of the new database, which all commands share */
  docker: ReturnType<typeof useDockerSetup>;
  database: string;
  setDatabase: (name: string) => void;
  /** Where the old database is */
  place: PlaceId;
  setPlace: (place: PlaceId) => void;
};
const nothing: Reports = {};

/** Runs before the first paint, so that a second visit starts with the finished drawing */
const openOnce = `<script>try{sessionStorage.getItem("move-seen")?document.documentElement.setAttribute("data-move-seen",""):sessionStorage.setItem("move-seen","1")}catch{}</script>`;
/** The same for a visitor who comes back from another page without loading this one again */
let hasOpened = false;

const MoveContext = createContext<Move | null>(null);
export const useMove = () => useContext(MoveContext)!;

const LINES = 4;

/** The visitor's own app in the drawing: what needs attention first, then what it uses most */
function appLines({ uses }: Report): AppLine[] {
  const { trouble, unknown, differs, works } = sortUses(uses);
  const open = [...trouble.map(({ use }) => use), ...unknown];
  // The last line says that there is more to do than fits
  const more = open.length > LINES ? open.length - LINES + 1 : 0;
  const lines = [...open, ...differs, ...works].slice(0, more > 0 ? LINES - 1 : LINES).map(({ name, entries, total }): AppLine => ({
    text: <><b>{name}</b> {total.toLocaleString("en-US")}</>,
    state: worst(entries) ?? null,
  }));
  return more > 0 ? [...lines, { text: <span className="font-sans">and {more} more to look at</span>, state: null }] : lines;
}

/**
 * The page beside its drawing. The drawing stays in view on wide windows and
 * shows the step that is being read.
 */
export default function Stage({ intro, children }: { intro: ReactNode; children: ReactNode }) {
  // Null until the visitor has reached a step
  const [step, setStep] = useState<Step | "all" | null>(null);
  // Every result links to other pages, and whoever comes back finds it again
  const [way, setWay] = useKept<Way | null>("way", null);
  const [reports, setReports] = useKept("reports", nothing);
  const [database, setDatabase] = useKept("database", "");
  const [place, setPlace] = useKept<PlaceId>("place", "local");
  const setReport = useCallback((of: Way, found: Report | undefined) =>
    setReports((before) => ({ ...before, [of]: found && { ...found, uses: oneEach(found.uses) } })), [setReports]);
  const docker = useDockerSetup();
  const [seen] = useState(() => hasOpened);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    hasOpened = true;
  }, []);

  useEffect(() => {
    const seen = new Set<Element>();
    // A step counts once it crosses the middle of the window
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) seen.add(target);
        else seen.delete(target);
      }
      const current = [...seen].at(-1)?.id as Step | undefined;
      if (current) setStep(current);
      else if (list.current && list.current.getBoundingClientRect().top > window.innerHeight / 2) setStep((before) => before && "all");
    }, { rootMargin: "-50% 0px -50% 0px" });
    for (const id of steps) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);

  const report = way ? reports[way] : undefined;
  const move: Move = {
    way, setWay, report, setReport,
    asked: Object.values(reports).find((one) => one?.from === "server"),
    docker, database, setDatabase, place, setPlace,
  };
  const own = report && {
    // A pasted query has no folder and no files
    name: report.from === "server" ? "Your apps" : report.folder ?? (report.files === 0 ? "Your query" : undefined),
    note: report.from === "server" ? `MongoDB ${report.version}`
      : report.files > 0 ? `${report.files.toLocaleString("en-US")} ${report.files === 1 ? "file" : "files"}` : undefined,
    lines: appLines(report),
  };

  return (
    <MoveContext value={move}>
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-[clamp(3rem,6vw,6.5rem)] pb-[clamp(4.5rem,3rem+6vw,9rem)] pt-8 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:grid-rows-[auto_1fr] lg:pt-14 xl:grid-cols-[minmax(0,1fr)_30rem]">
        <div className="lg:min-h-[min(38rem,100svh-9rem)]">{intro}</div>
        <div className="mb-12 mt-12 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mb-0 lg:mt-1">
          <div className="lg:sticky lg:top-24">
            <div hidden dangerouslySetInnerHTML={{ __html: openOnce }} />
            <MoveFigure scene={scenes[step ?? "all"]} opening={step === null} seen={seen} place={places.find(({ id }) => id === place)} {...own} />
          </div>
        </div>
        <div ref={list}>{children}</div>
      </div>
    </MoveContext>
  );
}
