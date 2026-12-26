"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { drawStack, FIRST, HEIGHT, PITCH, STEP_MS, type Palette } from "../../lib/playground/drums";
import { unpackSizes } from "../../lib/playground/field";
import { highlightQuery, highlightSql, linesOf } from "../../lib/playground/print";
import { Tokens } from "../playground/QueryEditor";
import SmallDrum from "./SmallDrum";

type Layer = {
  id: string; name: string; title: string; text: string;
  /** The question in the words of this layer: around the drum, and in the narrow column of a phone */
  wall?: string; flat?: string; sql?: boolean;
};

// From the top of the stack down, with the first question of the page in the words of each layer
const layers: Layer[] = [
  {
    id: "app",
    name: "your app",
    title: "Your app keeps its driver",
    text: "Point the MongoDB driver you already use at the gateway. SQL reaches the same documents whenever you want it.",
    wall: 'db.stores.find({\n  "sales.revenue": { $gt: 100000 }\n})',
    flat: 'db.stores.find({\n  "sales.revenue":\n    { $gt: 100000 }\n})',
  },
  {
    id: "gateway",
    name: "the gateway",
    title: "A gateway speaks MongoDB",
    text: "It listens for MongoDB drivers on port 10260 and turns every request into a call to the extension.",
    wall: '{ find: "stores",\n  filter: { "sales.revenue": { $gt: 100000 } },\n  $db: "StoreData" }',
    flat: '{ find: "stores",\n  filter: {\n    "sales.revenue":\n      { $gt: 100000 } },\n  $db: "StoreData" }',
  },
  {
    id: "extension",
    name: "the extension",
    title: "An extension teaches it BSON",
    text: "DocumentDB adds the document type to PostgreSQL, with query operators and indexes for lists, text, places and vectors.",
    wall: "SELECT document\nFROM bson_aggregation_find(\n  'StoreData', '{\"find\": \"stores\", …}')",
    flat: "SELECT document FROM\n  bson_aggregation_find(\n  'StoreData',\n  '{\"find\": \"stores\", …}')",
    sql: true,
  },
  {
    id: "postgresql",
    name: "PostgreSQL",
    title: "PostgreSQL stores the documents",
    text: "Each one is saved as BSON in a PostgreSQL table. Transactions, backups and monitoring work the way they do for any other table.",
  },
];

const highlight = (code: string, sql?: boolean) => (sql ? highlightSql : highlightQuery)(code);
const walls = layers.flatMap(({ wall, sql }) => (wall ? [linesOf(highlight(wall, sql))] : []));
const kinds = ["key", "string", "number", "constant", "date", "mark", "name", "operator", "comment"] as const;

/** The geometry of the drawing, which places the explanations next to their layers */
const geometry = { "--stack-pitch": PITCH, "--stack-first": FIRST, "--stack-height": HEIGHT } as CSSProperties;
/** Room around the drawing for the outline, in pixels */
const INSET = 3;

type StackProps = {
  sizes: string;
  matched: number[];
  /** The heading and what the page says about the drawing */
  children: ReactNode;
};

export default function Stack({ sizes, matched, children }: StackProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  /** The layer that has the question, or null while the stack rests */
  const [here, setHere] = useState<number | null>(null);
  const play = useRef<(layer: number) => void>(() => {});
  const isLast = here === layers.length - 1;

  const send = () => {
    const next = here === null || isLast ? 0 : here + 1;
    setHere(next);
    play.current(next);
  };

  useEffect(() => {
    const element = canvas.current!;
    const g = element.getContext("2d")!;
    const stack = { walls, sizes: unpackSizes(sizes), matched: new Set(matched) };
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    let palette = {} as Palette;
    let font = "monospace";
    let stop: { layer: number; start: number } | null = null;
    let frame = 0;

    const paint = (now: number) => {
      frame = 0;
      const { clientWidth: width, clientHeight: height } = element;
      // The phone layout has its own drawings
      if (!width) return;
      g.clearRect(0, 0, width, height);
      const time = stop ? now - stop.start : Infinity;
      drawStack(g, stack, width - INSET * 2, INSET, palette, font, stop && { layer: stop.layer, time });
      if (stop && time < STEP_MS) schedule();
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(paint);
    };
    play.current = (layer) => {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      stop = { layer, start: still ? -Infinity : performance.now() };
      schedule();
    };

    const refresh = () => {
      const style = getComputedStyle(element);
      const read = (name: string) => style.getPropertyValue(name).trim();
      palette = {
        paper: read("--paper"), ink: read("--ink"), dot: read("--dot"), accent: read("--accent"), space: read("--ink"),
        ...Object.fromEntries(kinds.map((kind) => [kind, read(kind === "name" ? "--code-key" : `--code-${kind}`)])),
      } as Palette;
      font = `${read("--font-code")}, monospace`;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      // Setting the size has cleared the canvas, so do not leave it empty until the next frame
      paint(performance.now());
    };
    const resizer = new ResizeObserver(refresh);
    resizer.observe(element);
    document.fonts.ready.then(refresh);
    scheme.addEventListener("change", refresh);
    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      scheme.removeEventListener("change", refresh);
    };
  }, [sizes, matched]);

  return (
    <div style={geometry} className="grid gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-x-16">
      <div>
        {children}
        <button type="button" onClick={send} className="btn-quiet mt-7 hidden md:inline-flex noscript:hidden">
          {here === null ? "Send a query through it" : isLast ? "Send it again" : `Next: ${layers[here + 1].name}`}
        </button>
        <p role="status" className="sr-only">{here !== null && `The question is at ${layers[here].name}.`}</p>
      </div>

      <div className="stack-figure">
        <canvas ref={canvas} aria-hidden="true" className="stack-canvas" />
        <ol className="stack-layers">
          {layers.map((layer, index) => (
            <li key={layer.id} data-here={here === index || undefined} className="stack-layer">
              <SmallDrum layer={index} />
              <div className="min-w-0">
                <h3 className="t-subheading">{layer.title}</h3>
                <p className="mt-0.5 text-pretty text-[0.9375rem] leading-[1.45] text-ink-2">{layer.text}</p>
                {layer.flat && (
                  <pre className="stack-code code mt-3 text-[0.875rem] [overflow-wrap:anywhere]">
                    <code><Tokens tokens={highlight(layer.flat, layer.sql)} /></code>
                  </pre>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
