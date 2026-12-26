"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FIELD_CANVAS_ID, openField } from "../../lib/playground/boot";
import { radiusOf, type RowLayout } from "../../lib/playground/field";
import { FieldRenderer, INTRO, type View } from "../../lib/playground/renderer";
import type { GroupRow } from "../../lib/playground/run";
import { withBasePath } from "../../services/sitePath";
import type { Playground } from "./usePlayground";

type Tip = { id: string; x: number; y: number; r: number };

const count = new Intl.NumberFormat("en-US");
const short = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

type Props = {
  playground: Playground;
  /** Called when a dot opens its document, which appears elsewhere on the page */
  onOpen?: () => void;
};

export default function Field({ playground, onOpen }: Props) {
  const { dots, outcome, runId, describe, open, largest } = playground;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<FieldRenderer | null>(null);
  const shownRun = useRef(runId);
  const [tip, setTip] = useState<Tip | null>(null);
  // Row labels need the measured layout, which only exists in the browser
  const [layout, setLayout] = useState<RowLayout | null>(null);

  const { rows } = outcome;
  const view = useMemo<View>(() => {
    const matched = new Set(outcome.matched);
    const lit = new Set(outcome.returned);
    return {
      dots,
      lit,
      // After a write the rest of the collection is unchanged, not rejected
      quiet: outcome.changed || matched.size === 0 && outcome.collection === null
        ? () => false
        : (id) => !matched.has(id),
      rows: outcome.rows,
    };
  }, [dots, outcome]);
  const latest = useRef(view);

  useEffect(() => {
    const element = canvas.current!;
    const space = frame.current!;
    const field = new FieldRenderer(element);
    renderer.current = field;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const measure = () => {
      field.resize(space.clientWidth, latest.current.dots.length);
      setLayout(field.layout);
    };
    const setMotion = () => {
      field.still = motion.matches;
    };
    const recolour = () => {
      field.readColours();
      field.show(latest.current, "none");
    };
    setMotion();
    measure();
    field.show(latest.current, "none");
    // The script in the page may have started the opening already; carry on from there
    element.dataset.live = "true";
    field.playIntro(openField(INTRO.length));
    const observer = new ResizeObserver(measure);
    observer.observe(space);
    motion.addEventListener("change", setMotion);
    scheme.addEventListener("change", recolour);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", setMotion);
      scheme.removeEventListener("change", recolour);
      field.destroy();
    };
  }, []);

  useEffect(() => {
    latest.current = view;
    const field = renderer.current;
    if (!field) return;
    field.show(view, shownRun.current === runId ? "none" : "scan");
    shownRun.current = runId;
    setLayout(field.layout);
    setTip(null);
  }, [view, runId]);

  const locate = (event: React.PointerEvent | React.MouseEvent) => {
    const box = frame.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (event.pointerType === "touch") return;
    const { x, y } = locate(event);
    const dot = renderer.current?.nearest(x, y) ?? null;
    renderer.current?.point(dot?.id ?? null);
    setTip((current) => (current?.id === dot?.id ? current : dot));
  };
  const onPointerLeave = () => {
    renderer.current?.point(null);
    setTip(null);
  };
  const onClick = (event: React.MouseEvent) => {
    const point = locate(event);
    const dot = renderer.current?.nearest(point.x, point.y);
    // Until the sample has loaded there is no document to open
    if (!dot || !describe(dot.id)) return;
    open(dot.id);
    onOpen?.();
  };

  const store = tip ? describe(tip.id) : null;

  return (
    <figure className="field-frame">
      <div
        className="field"
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onClick={onClick}
      >
        <div ref={frame} className={`field-space ${store ? "cursor-pointer" : ""}`} />
        {/* The inline script draws on this canvas before React arrives, which changes its size */}
        <canvas
          ref={canvas}
          id={FIELD_CANVAS_ID}
          className="field-canvas"
          role="img"
          aria-label={`A field of ${count.format(dots.length)} dots, one for each sample store. ${outcome.summary}.`}
          suppressHydrationWarning
        />
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element -- a build-time SVG that only loads without JavaScript */}
          <img src={withBasePath("/field.svg")} alt="" className="absolute -left-3 -top-3 h-[calc(100%+1.5rem)] w-[calc(100%+1.5rem)] max-w-none" />
        </noscript>
        {rows && layout?.bands.length === rows.length ? <Groups outcome={outcome} rows={rows} layout={layout} /> : null}
        {tip && store ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 w-max max-w-[18rem] -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-2 text-[0.875rem] leading-snug text-paper shadow-menu"
            style={{
              left: `clamp(9rem, ${tip.x}px, calc(100% - 9rem))`,
              top: tip.y - tip.r - 14,
            }}
          >
            <span className="block font-semibold">{store.name}</span>
            <span className="block opacity-80">{store.revenue === null ? "No revenue on record" : `${money.format(store.revenue)} in revenue`}</span>
          </div>
        ) : null}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-10 gap-y-1.5 text-[0.9375rem] text-ink-2">
        <span>
          {rows
            ? "Each row is a group of stores, the biggest first. Pick a dot to open its store."
            : <>Each dot is a store, and bigger means more revenue. <span className="noscript:hidden">Pick one to open it.</span></>}
        </span>
        {!rows && <Sizes largest={largest} />}
      </figcaption>
    </figure>
  );
}

/** The name, the number of stores and the value of each group, in front of its dots */
function Groups({ outcome, rows, layout }: { outcome: Playground["outcome"]; rows: GroupRow[]; layout: RowLayout }) {
  const { headings } = outcome;
  const { columns: [group, stores, worth], header, bands } = layout;
  const unit = MONEY.test(headings?.value ?? "") ? "$" : "";
  const line = (place: { top: number; height: number }, cells: [ReactNode, ReactNode, ReactNode], className: string) => (
    <div className={`absolute inset-x-0 flex items-center ${className}`} style={place}>
      <span className="truncate pr-1 leading-tight" style={{ width: group }}>{cells[0]}</span>
      <span className="text-right" style={{ width: stores }}>{cells[1]}</span>
      <span className="pr-4 text-right sm:pr-7" style={{ width: worth }}>{cells[2]}</span>
    </div>
  );
  return (
    <div
      aria-hidden="true"
      // The dots clear this part of the field first
      className="pointer-events-none absolute inset-0 text-[0.8125rem] leading-none tabular-nums transition-opacity delay-[350ms] duration-200 motion-reduce:transition-none sm:text-[0.9375rem] starting:opacity-0"
    >
      {line(
        { top: 0, height: header - 4 },
        [heading(headings?.group), heading(headings?.count), heading(headings?.value)],
        "border-b border-rule text-ink-2 sm:text-[0.875rem]",
      )}
      {rows.map((row, index) => (
        <div key={row.key}>
          {line(bands[index], [
            <span key="group" className="font-medium">{row.label}</span>,
            count.format(row.ids.length),
            row.value === null ? "" : `${unit}${short.format(row.value)}`,
          ], "")}
        </div>
      ))}
    </div>
  );
}

const MONEY = /revenue|sales|price|cost|amount|discount/i;

/** `sales.averageRevenue` as "Average revenue" */
function heading(path: string | null | undefined) {
  if (!path) return "";
  const words = path.split(".").pop()!.replace(/^_+/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words === "id" ? "Group" : words.charAt(0).toUpperCase() + words.slice(1);
}

const KEY = [20_000, 100_000, 200_000];

/** What a size means, at the size it has in the field */
function Sizes({ largest }: { largest: number }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap items-center gap-x-5">
      {KEY.map((revenue) => (
        <span key={revenue} className="inline-flex items-center gap-2 tabular-nums">
          <span className="field-size" style={{ "--size": radiusOf(revenue, largest) } as CSSProperties} />
          ${short.format(revenue)}
        </span>
      ))}
    </span>
  );
}
