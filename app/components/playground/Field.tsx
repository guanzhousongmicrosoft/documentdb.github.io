"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FIELD_CANVAS_ID } from "../../lib/playground/boot";
import { FieldRenderer, type View } from "../../lib/playground/renderer";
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
  const { dots, outcome, runId, describe, open } = playground;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<FieldRenderer | null>(null);
  const shownRun = useRef(runId);
  const [tip, setTip] = useState<Tip | null>(null);
  // Row labels need the measured layout, which only exists in the browser
  const [bands, setBands] = useState<{ top: number; height: number }[]>([]);
  const [columns, setColumns] = useState({ label: 0, value: 0 });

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
      setBands(field.bands);
      setColumns({ label: field.labelWidth, value: field.valueWidth });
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
    // The script in the page may have started the entrance already; carry on from there
    element.dataset.live = "true";
    if (!motion.matches) field.playIntro(window.fieldIntroStart ??= performance.now());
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
    setBands(field.bands);
    setColumns({ label: field.labelWidth, value: field.valueWidth });
    setTip(null);
  }, [view, runId]);

  const locate = (event: React.PointerEvent | React.MouseEvent) => {
    const box = frame.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (event.pointerType === "touch") return;
    const point = locate(event);
    renderer.current?.point(point);
    const dot = renderer.current?.nearest(point.x, point.y) ?? null;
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
  const answered = view.lit.size;

  return (
    <figure>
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
          <img src={withBasePath("/field.svg")} alt="" className="absolute inset-0 h-full w-full" />
        </noscript>
        {rows && bands.length === rows.length ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[0.8125rem] leading-none sm:text-[0.9375rem]">
            {rows.map((row, index) => (
              <div key={row.key} className="absolute inset-x-0 flex items-center" style={{ top: bands[index].top, height: bands[index].height }}>
                <span className="truncate pr-3 font-medium leading-tight" style={{ width: columns.label }}>{row.label}</span>
                <span className="ml-auto text-right tabular-nums text-ink-2" style={{ width: columns.value }}>
                  {row.value === null ? "" : short.format(row.value)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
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
      <figcaption className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 text-[0.9375rem] text-ink-2">
        <span>
          {rows
            ? <>Each row is one group, and each dot is one store in it. Point at a dot to see which.</>
            : <>Each dot is one of {count.format(dots.length)} sample stores. Bigger means more revenue. <strong className="font-semibold text-accent">Blue</strong> is in the answer.</>}
        </span>
        <span className="font-semibold tabular-nums text-ink">
          {rows
            ? `${rows.length} groups, ${count.format(answered)} stores`
            : `${count.format(answered)} of ${count.format(dots.length)}`}
        </span>
      </figcaption>
    </figure>
  );
}
