"use client";

import { useEffect, useRef, useState } from "react";
import type { Film, Layout } from "../../lib/film/engine";
import type { ShapeName } from "../../lib/film/shapes";
import "./film.css";

type Anchor = { shape: ShapeName; at: number; room: Layout["room"] };
type Part = { element: HTMLElement; caption: HTMLElement | null; top: number; height: number; first: number; last: number };

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Where the shape goes: beside the text on a wide screen, above it on a narrow one */
function roomFor(side: string | undefined, wide: boolean, bar: number): Layout["room"] {
  if (side === "around") return wide ? [0, bar, 1, 1 - bar] : [-0.45, bar, 1.9, 1 - bar];
  if (!wide) return side === "below" ? [0, bar + 0.4, 1, 0.56 - bar] : [0.02, bar + 0.01, 0.96, 0.5 - bar];
  const free = 0.94 - bar;
  if (side === "right") return [0.02, bar + 0.02, 0.52, free];
  if (side === "below") return [0.08, bar + 0.25, 0.84, 0.74 - bar];
  return [0.46, bar + 0.02, 0.52, free];
}

/**
 * The film behind a page. Every section with data-shapes shows its shapes as it passes. Between two sections, the
 * documents of one build the next. Sections without it cover the film.
 */
export default function FilmCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(true);
  const [ready, setReady] = useState(false);
  const paused = useRef(false);
  const wake = useRef(() => {});

  useEffect(() => {
    const target = canvas.current!;
    const toolbar = document.querySelector<HTMLElement>(".toolbar");
    const root = document.documentElement;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let film: Film | null = null;
    let gone = false;
    let frame = 0;
    let anchors: Anchor[] = [];
    let parts: Part[] = [];
    let view = { width: 0, height: 0 };
    // Height of a pinned scene. On a phone the browser's own bars come and go without changing it.
    let pin = 1;
    let ratio = 0;
    let shown: number | null = null;
    let intro = still.matches || scrollY > innerHeight / 2 ? 1 : 0;
    let seconds = 0;
    let last = 0;
    let slow = 0;
    let tired = false;
    let dirty = true;
    const pointer = { x: 0, y: 0, atX: 0, atY: 0, spin: 0, speed: 0, held: false };

    function measure() {
      const size = { width: target.clientWidth, height: target.clientHeight };
      const changed = size.width !== view.width || size.height !== view.height;
      view = size;
      pin = document.querySelector<HTMLElement>(".film-pin")?.offsetHeight ?? view.height;
      // About as many pixels as a chip in a laptop fills without dropping frames
      ratio ||= Math.min(devicePixelRatio, 2, Math.max(1, Math.sqrt(5e6 / (view.width * view.height))));
      const wide = view.width >= 900;
      const bar = (toolbar?.offsetHeight ?? 0) / view.height;
      anchors = [];
      parts = Array.from(document.querySelectorAll<HTMLElement>("[data-shapes]"), (element) => {
        const shapes = element.dataset.shapes!.split(" ") as ShapeName[];
        const top = element.getBoundingClientRect().top + scrollY;
        const height = element.offsetHeight;
        const travel = Math.max(0, height - pin);
        const first = anchors.length;
        // The opening lies below the announcement too
        const room = roomFor(element.dataset.side, wide, first ? bar : Math.max(bar, (top - 4) / view.height));
        shapes.forEach((shape, i) => anchors.push({ shape, room, at: Math.max(0, top + (shapes.length === 1 ? travel / 2 : (travel * (i + 0.5)) / shapes.length)) }));
        return { element, caption: element.querySelector<HTMLElement>("[data-caption]"), top, height, first, last: anchors.length - 1 };
      });
      if (changed) film?.resize(view.width, view.height, ratio);
      dirty = true;
    }

    function wanted() {
      const y = scrollY;
      if (!anchors.length || y <= anchors[0].at) return 0;
      for (let i = 1; i < anchors.length; i++) {
        if (y < anchors[i].at) return i - 1 + (y - anchors[i - 1].at) / (anchors[i].at - anchors[i - 1].at);
      }
      return anchors.length - 1;
    }

    /** The words come and go with the scrolling itself, so they never lag behind the finger */
    function captions() {
      let visible = false;
      // Read before anything is written, or the browser lays the page out twice
      const bottom = scrollY + (toolbar?.getBoundingClientRect().bottom ?? 0);
      for (const part of parts) {
        const y = scrollY - part.top;
        const inView = y > -view.height && y < part.height;
        visible ||= inView;
        if (!inView) continue;
        const progress = clamp((y + pin) / (part.height + pin));
        part.element.style.setProperty("--p", progress.toFixed(4));
        if (!part.caption || still.matches) continue;
        // The first caption is there from the start, and only leaves
        const travel = Math.max(1, part.height - pin);
        const [enter, leave] = [y / pin, (y - travel) / pin];
        const seen = Math.min(part.first === 0 ? 1 : ease(-0.42, 0.02, enter), 1 - ease(0.02, 0.4, leave));
        part.caption.style.opacity = seen.toFixed(3);
        part.caption.style.transform = `translate3d(0, ${((1 - seen) * (leave > 0 ? -3.5 : 3.5)).toFixed(3)}rem, 0)`;
      }
      // The toolbar wears the colors of what lies under it
      const under = parts.some(({ top, height }) => bottom >= top - 1 && bottom < top + height - 1);
      if (root.dataset.film !== (under ? "on" : "off")) root.dataset.film = under ? "on" : "off";
      return visible;
    }

    function tick(now: number) {
      frame = 0;
      if (gone) return;
      // A frame can carry a time from before the engine was ready
      const step = clamp((now - last) / 1000, 0, 0.1);
      const took = now - last;
      last = now;
      const visible = captions();
      if (!film || !visible || document.hidden) return;

      // Weight: the documents follow the scrolling a moment later
      const goal = wanted();
      if (shown === null || still.matches) shown = goal;
      else {
        if (Math.abs(goal - shown) > 1.7) shown = goal - Math.sign(goal - shown) * 1.2;
        shown += (goal - shown) * (1 - Math.exp(-step * 9));
        if (Math.abs(goal - shown) < 0.0004) shown = goal;
      }
      if (!paused.current && !still.matches && !tired) seconds += step;
      pointer.atX += (pointer.x - pointer.atX) * (1 - Math.exp(-step * 5));
      pointer.atY += (pointer.y - pointer.atY) * (1 - Math.exp(-step * 5));
      if (!pointer.held) pointer.speed *= Math.exp(-step * 2.2);
      pointer.spin += pointer.speed * step;
      film.turn(pointer.atX * 0.32 + pointer.spin, pointer.atY * 0.16);

      if (intro < 1 && goal < 0.4) {
        intro = Math.min(1, intro + step / 3.2);
        film.show("swarm", anchors[0].shape, 0.12 + 0.88 * (1 - (1 - intro) ** 2), anchors[0].room);
      } else {
        intro = 1;
        const from = Math.min(Math.floor(shown), anchors.length - 1);
        const to = Math.min(from + 1, anchors.length - 1);
        const [a, b] = [anchors[from], anchors[to]];
        const part = shown - from;
        // With less motion the shapes change places without a flight
        const mix = still.matches ? Math.round(part) : clamp((part - 0.2) / 0.62);
        const t = mix * mix * (3 - 2 * mix);
        film.show(a.shape, b.shape, mix, a.room.map((value, i) => value + (b.room[i] - value) * t) as Layout["room"]);
      }
      film.render(seconds);
      dirty = false;

      // A slow graphics chip gets fewer pixels, not fewer frames
      if (took > 0 && took < 400) slow = took > 22 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 14 && ratio > 0.7) {
        slow = 0;
        ratio = Math.max(0.7, ratio * 0.75);
        // A new size empties the canvas
        film.resize(view.width, view.height, ratio);
        film.render(seconds);
      } else if (slow > 60) tired = true; // Then it only moves with the scrolling
      const moving = Math.abs(goal - shown) > 0 || intro < 1 || Math.abs(pointer.speed) > 0.002
        || Math.abs(pointer.x - pointer.atX) + Math.abs(pointer.y - pointer.atY) > 0.002;
      if ((!paused.current && !still.matches && !tired) || moving || dirty) request();
    }
    function request() {
      if (!frame && !gone) frame = requestAnimationFrame(tick);
    }
    wake.current = request;

    function point(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX / view.width - 0.5;
      pointer.y = event.clientY / view.height - 0.5;
      request();
    }
    // The shape of the opening can be turned by hand
    let before = 0;
    let when = 0;
    function grab(event: PointerEvent) {
      const handle = (event.target as Element).closest?.<HTMLElement>("[data-turn]");
      if (!handle || event.button) return;
      handle.setPointerCapture(event.pointerId);
      pointer.held = true;
      pointer.speed = 0;
      [before, when] = [event.clientX, event.timeStamp];
    }
    function drag(event: PointerEvent) {
      if (!pointer.held) return;
      const moved = (before - event.clientX) * 0.006;
      pointer.spin += moved;
      pointer.speed = clamp(moved / Math.max(0.008, (event.timeStamp - when) / 1000), -9, 9);
      [before, when] = [event.clientX, event.timeStamp];
      request();
    }
    const release = () => { pointer.held = false; };
    // A link in words that have faded out comes back when the keyboard reaches it
    function focus(event: FocusEvent) {
      const part = parts.find(({ element }) => element.contains(event.target as Node));
      if (!part || !(event.target as Element).matches(":focus-visible")) return;
      const middle = part.top + Math.max(0, part.height - pin) / 2;
      if (Math.abs(scrollY - middle) > view.height * 0.4) scrollTo({ top: part.first === 0 ? 0 : middle, behavior: "instant" });
    }

    const resized = () => { measure(); request(); };
    measure();
    captions();
    const sizes = new ResizeObserver(resized);
    sizes.observe(document.body);
    addEventListener("resize", resized);
    addEventListener("scroll", request, { passive: true });
    addEventListener("pointermove", point, { passive: true });
    addEventListener("pointermove", drag, { passive: true });
    addEventListener("pointerdown", grab);
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
    document.addEventListener("focusin", focus);
    document.addEventListener("visibilitychange", request);
    still.addEventListener("change", request);

    // The words come first; the engine loads when they stand
    import("../../lib/film/engine").then(({ createFilm }) => {
      if (gone) return;
      const names = [...new Set<ShapeName>(["swarm", ...anchors.map(({ shape }) => shape)])];
      film = createFilm(target, names);
      film.resize(view.width, view.height, ratio);
      last = performance.now();
      request();
      setReady(true);
    }).catch(() => {
      // Without WebGL there is a picture
      root.dataset.still = "";
    });

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      removeEventListener("resize", resized);
      removeEventListener("scroll", request);
      removeEventListener("pointermove", point);
      removeEventListener("pointermove", drag);
      removeEventListener("pointerdown", grab);
      removeEventListener("pointerup", release);
      removeEventListener("pointercancel", release);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("visibilitychange", request);
      still.removeEventListener("change", request);
      delete root.dataset.film;
      delete root.dataset.still;
      film?.dispose();
    };
  }, []);

  return (
    <>
      <div className="film no-print" aria-hidden="true">
        <canvas ref={canvas} data-ready={ready || undefined} />
      </div>
      {ready && (
        <button
          type="button"
          className="film-switch no-print"
          aria-label={running ? "Pause the animation" : "Play the animation"}
          onClick={() => {
            paused.current = running;
            setRunning(!running);
            wake.current();
          }}
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <path d={running ? "M6 4h2.800v12H6zM11.200 4H14v12h-2.800z" : "M6.500 3.800v12.400L16 10z"} />
          </svg>
        </button>
      )}
    </>
  );
}
