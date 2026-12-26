"use client";

import { useEffect, useRef } from "react";
import { drawStack, sceneFor, type Layer, type Palette } from "../../lib/playground/drums";
import { unpackSizes } from "../../lib/playground/field";
import { highlightQuery, highlightSql, type Token } from "../../lib/playground/print";

type Step = { id: string; label: string; title: string; text: string; code: string; sql?: boolean };

// The same question in the words of each layer, from the bottom of the stack up
const steps: Step[] = [
  {
    id: "postgresql",
    label: "PostgreSQL",
    title: "PostgreSQL stores the documents",
    text: "Each one is saved as BSON in a PostgreSQL table. Transactions, backups and monitoring work the way they do for any other table.",
    code: "",
  },
  {
    id: "extension",
    label: "DocumentDB extension",
    title: "An extension teaches it BSON",
    text: "DocumentDB adds the document type to PostgreSQL, along with query operators and indexes for single fields, lists, text, places and vectors.",
    code: "SELECT document\nFROM bson_aggregation_find(\n  'StoreData', '{ \"find\": \"stores\", … }')",
    sql: true,
  },
  {
    id: "gateway",
    label: "Gateway",
    title: "A gateway speaks MongoDB",
    text: "It listens for MongoDB drivers on port 10260 and turns every request into a call to the extension.",
    code: "{ find: \"stores\",\n  filter: { \"sales.revenue\": { $gt: 100000 } },\n  $db: \"StoreData\" }",
  },
  {
    id: "app",
    label: "Your app",
    title: "Your app keeps its driver",
    text: "Point the MongoDB driver you already use at the gateway. SQL reaches the same documents whenever you want it.",
    code: "db.stores.find({\n  \"sales.revenue\": { $gt: 100000 }\n})",
  },
];

const QUERY_MS = 2400;
const kinds = ["key", "string", "number", "constant", "date", "mark", "name", "operator", "comment"] as const;

function lines(tokens: Token[]): Token[][] {
  const result: Token[][] = [[]];
  for (const { kind, text } of tokens) {
    text.split("\n").forEach((part, index) => {
      if (index > 0) result.push([]);
      if (part) result[result.length - 1].push({ kind, text: part });
    });
  }
  return result;
}

const layers: Layer[] = steps.map(({ id, code, sql }) => ({ id, wall: code ? lines((sql ? highlightSql : highlightQuery)(code)) : [] }));

function Code({ step }: { step: Step }) {
  if (!step.code) return null;
  return (
    <pre className="code mt-5 whitespace-pre-wrap text-[0.875rem] [overflow-wrap:anywhere] lg:sr-only noscript:not-sr-only noscript:mt-5! noscript:whitespace-pre-wrap!">
      <code>{(step.sql ? highlightSql : highlightQuery)(step.code).map((token, index) => (
        <span key={index} className={`tok-${token.kind}`}>{token.text}</span>
      ))}</code>
    </pre>
  );
}

export default function StackStory({ sizes, matched }: { sizes: string; matched: number[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const story = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const send = useRef<() => void>(() => {});

  useEffect(() => {
    const element = canvas.current!;
    const g = element.getContext("2d")!;
    const dots = unpackSizes(sizes);
    const hits = new Set(matched);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const blocks = [...story.current!.querySelectorAll<HTMLElement>("[data-step]")];
    let palette = {} as Palette;
    let font = "monospace";
    let scene = sceneFor(1, 1, { left: 0, right: 1 }, 0);
    let labelLeft = 0;
    // On a very short screen the drawing scrolls with the page and shows the whole stack
    let pinned = true;
    let shown = 0;
    let started: number | null = null;
    let asked = false;
    let frame = 0;
    let last = 0;
    let visible = false;

    const readStyle = () => {
      const style = getComputedStyle(element);
      const read = (name: string) => style.getPropertyValue(name).trim();
      palette = {
        paper: read("--paper"), band: read("--sunken"), ink: read("--ink"), dot: read("--dot"), accent: read("--accent"),
        space: read("--ink"),
        ...Object.fromEntries(kinds.map((kind) => [kind, read(kind === "name" ? "--code-key" : `--code-${kind}`)])),
      } as Palette;
      font = `${read("--font-code")}, monospace`;
    };

    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      pinned = getComputedStyle(stage.current!).position === "sticky";
      const wide = pinned && matchMedia("(min-width: 64rem)").matches;
      const frameBox = story.current!.querySelector<HTMLElement>(".stack-steps")!;
      const inset = parseFloat(getComputedStyle(frameBox).paddingLeft);
      const box = frameBox.getBoundingClientRect();
      const left = box.left - stage.current!.getBoundingClientRect().left + inset;
      const right = left + box.width - inset * 2;
      const text = wide ? blocks[1].firstElementChild!.getBoundingClientRect().width + 40 : 0;
      const labelRoom = wide ? 210 : 150;
      scene = sceneFor(width, height, { left: left + text, right }, labelRoom);
      labelLeft = scene.x + scene.size / 2 + (wide ? 28 : 16);
    };

    /** Where the reader is, as a step number. It rests while a block is being read. */
    const target = () => {
      if (!pinned) return 4;
      const wide = matchMedia("(min-width: 64rem)").matches;
      const line = wide ? window.innerHeight * 0.5 : window.innerHeight * 0.72;
      const centres = blocks.map((block) => {
        const box = block.getBoundingClientRect();
        return box.top + box.height / 2;
      });
      if (centres[0] >= line) return 0;
      for (let index = 0; index < centres.length - 1; index += 1) {
        if (centres[index + 1] > line) {
          const t = (line - centres[index]) / (centres[index + 1] - centres[index]);
          return index + Math.min(1, Math.max(0, (t - 0.18) / 0.56));
        }
      }
      return centres.length - 1;
    };

    const paint = (now: number) => {
      frame = 0;
      const elapsed = Math.min(64, now - (last || now - 16));
      last = now;
      const goal = target();
      if (motion.matches) shown = Math.round(goal);
      else shown += (goal - shown) * (1 - Math.exp(-elapsed / 110));
      if (Math.abs(goal - shown) < 0.0015) shown = goal;
      // The first arrival of the app sends one question down by itself
      if (!asked && shown > 3.85 && shown < 4.2) {
        asked = true;
        started = now;
      }
      let query = asked ? 1 : 0;
      if (started !== null) {
        query = motion.matches ? 1 : Math.min(1, (now - started) / QUERY_MS);
        if (query >= 1) started = null;
      }
      const placements = drawStack(g, scene, palette, font, layers, dots, hits, shown, query);
      placements.forEach(({ y, opacity }, index) => {
        const label = labels.current[index];
        if (!label) return;
        label.style.opacity = String(opacity);
        label.style.transform = `translate(${labelLeft}px, ${y}px) translateY(-50%)`;
      });
      if (shown !== goal || started !== null) schedule();
      else last = 0;
    };
    const schedule = () => {
      if (!frame && visible) frame = requestAnimationFrame(paint);
    };
    send.current = () => {
      asked = true;
      started = performance.now();
      schedule();
    };

    const refresh = () => {
      readStyle();
      measure();
      schedule();
    };
    refresh();
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    }, { rootMargin: "20% 0px" });
    watcher.observe(story.current!);
    const resizer = new ResizeObserver(refresh);
    resizer.observe(stage.current!);
    document.fonts.ready.then(refresh);
    window.addEventListener("scroll", schedule, { passive: true });
    scheme.addEventListener("change", refresh);
    motion.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      resizer.disconnect();
      window.removeEventListener("scroll", schedule);
      scheme.removeEventListener("change", refresh);
      motion.removeEventListener("change", schedule);
    };
  }, [sizes, matched]);

  return (
    <section aria-labelledby="underneath" className="bg-sunken">
      <div className="wrap pt-[clamp(4.5rem,3rem+6vw,9rem)]">
        <h2 id="underneath" className="t-title max-w-[14ch]">Underneath, it is PostgreSQL</h2>
        <p className="t-lead mt-5 max-w-[34rem]">
          The stores above sit in an ordinary PostgreSQL table. This is everything between them and your app.
        </p>
      </div>
      <div ref={story} className="stack">
        <div ref={stage} className="stack-stage">
          <canvas ref={canvas} className="h-full w-full" aria-hidden="true" />
          {steps.map((step, index) => (
            <span
              key={step.id}
              ref={(element) => {
                labels.current[index] = element;
              }}
              aria-hidden="true"
              className="absolute left-0 top-0 max-w-[9rem] font-display text-[1rem] font-bold leading-tight opacity-0 lg:max-w-[12rem] lg:text-[1.1875rem]"
            >
              {step.label}
            </span>
          ))}
        </div>
        <div className="stack-steps wrap">
          <div data-step className="stack-step stack-start"><div className="stack-text" /></div>
          {steps.map((step) => (
            <div key={step.id} data-step className="stack-step">
              <div className="stack-text">
                <h3 className="t-heading">{step.title}</h3>
                <p className="mt-3 text-ink-2">{step.text}</p>
                <Code step={step} />
                {step.id === "app" ? (
                  <button type="button" className="btn-quiet mt-6 bg-paper noscript:hidden" onClick={() => send.current()}>
                    Send a query through it
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          <div data-step className="stack-step">
            <div className="stack-text">
              <h3 className="t-heading">Closed up, that is DocumentDB</h3>
              <p className="mt-3 text-ink-2">
                It is MIT licensed, and it is the same stack on a laptop, on your own servers and in any cloud.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
