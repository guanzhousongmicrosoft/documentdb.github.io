"use client";

import { useEffect, useRef, useState } from "react";
import { glide, glideTime, isNotch, settle, step, type Direction, type Stop } from "../../lib/film/stops";

type Motion =
  | { kind: "wheel"; target: number }
  | { kind: "glide"; from: number; to: number; speed: number; seconds: number; start: number };

/** The parts of the page, from its own markup: scenes, the points in data-stops, and everything else as text to read */
function findStops(main: HTMLElement, bar: number): Stop[] {
  const screen = innerHeight;
  const end = Math.max(0, document.documentElement.scrollHeight - screen);
  const stops: Stop[] = [];
  const add = (from: number, to: number, scene: boolean) => {
    const last = stops.at(-1);
    const start = Math.min(end, Math.max(0, Math.round(from)));
    if (last && start <= last.to) return;
    stops.push({ from: start, to: Math.min(end, Math.max(start, Math.round(to))), scene });
  };
  const parts = Array.from(main.children as HTMLCollectionOf<HTMLElement>).flatMap((child) => {
    if (child.matches(".film, .film-switch, .film-steps")) return [];
    const inner = child.matches("[data-shapes], [data-stops]") ? [] : child.querySelectorAll<HTMLElement>("[data-stops], [data-cover]");
    return inner.length ? Array.from(inner) : [child];
  });
  for (const part of parts) {
    const top = part.getBoundingClientRect().top + scrollY;
    const height = part.offsetHeight;
    const travel = Math.max(0, height - (part.firstElementChild as HTMLElement | null ?? part).offsetHeight);
    if (part.dataset.stops) {
      for (const at of travel ? part.dataset.stops.split(" ") : ["0"]) add(top + travel * Number(at), 0, true);
    } else if (part.dataset.shapes) {
      const shapes = part.dataset.shapes.split(" ").length;
      if (!stops.length) add(0, 0, true);
      // A sentence that lights up is complete a little later
      const at = part.dataset.side === "around" ? 0.75 : (shapes - 0.5) / shapes;
      if (stops[0].to > 0 || top > screen / 2 || shapes > 1) add(top + travel * at, 0, true);
    } else if (part.dataset.cover === "center" && height < (screen - bar) * 1.2) {
      // If it is a little too high, its beginning counts
      const middle = top - bar - Math.max(8, (screen - bar - height) / 2);
      add(middle, middle, false);
    } else add(top - bar, top + height - screen, false);
  }
  const last = stops.at(-1);
  if (last && !last.scene) last.to = end;
  else if (last && end - last.to > 8) add(end, end, false);
  return stops;
}

/**
 * Scrolling on a page with a film. Wheel notches become one movement, a trackpad keeps its own, and when either ends
 * between two scenes the page goes on to a whole one. The buttons, Space and the page keys go a screen at a time.
 */
export default function ScrollGuide() {
  const buttons = useRef<HTMLDivElement>(null);
  const go = useRef<(direction: Direction) => void>(() => {});
  const [open, setOpen] = useState({ up: false, down: true });

  useEffect(() => {
    const main = buttons.current!.closest<HTMLElement>("main")!;
    const toolbar = document.querySelector<HTMLElement>(".toolbar");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let stops: Stop[] = [];
    let motion: Motion | null = null;
    let frame = 0;
    let last = 0;
    let y = scrollY;
    let speed = 0;
    // The gesture in progress
    let armed = false;
    let origin = 0;
    let direction: Direction = 1;
    let quiet = 0;
    let inputAt = 0;
    let scrollAt = 0;
    let before = scrollY;
    let touching = false;
    let [amount, peak] = [0, 0];

    const limit = (value: number) => Math.min(document.documentElement.scrollHeight - innerHeight, Math.max(0, value));

    function measure() {
      stops = findStops(main, toolbar?.offsetHeight ?? 0);
      show();
    }
    function show() {
      const at = motion?.kind === "glide" ? motion.to : scrollY;
      const [up, down] = [step(stops, at, -1, innerHeight) !== null, step(stops, at, 1, innerHeight) !== null];
      setOpen((old) => (old.up === up && old.down === down ? old : { up, down }));
    }
    function request() {
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    function halt() {
      motion = null;
      speed = 0;
    }
    function glideTo(to: number, from = scrollY) {
      armed = false;
      if (still.matches) return scrollTo({ top: to, behavior: "instant" });
      const far = Math.abs(to - from);
      if (far < 1) return halt();
      const usual = glideTime(far / innerHeight);
      // Whoever is fast already arrives sooner
      const seconds = Math.max(0.35, Math.min(usual, (2.6 * far) / Math.max(1, Math.abs(speed))));
      motion = { kind: "glide", from, to: limit(to), speed, seconds, start: performance.now() };
      y = from;
      show();
      request();
    }
    /** The gesture is over. True if the page moves on by itself. */
    function finish(at: number) {
      armed = false;
      const to = settle(stops, at, origin, direction, innerHeight);
      if (to !== null) glideTo(to, motion ? y : scrollY);
      return to !== null;
    }
    function begin(way: Direction, wait: number) {
      const now = performance.now();
      if (!armed || now - inputAt > 400) origin = motion?.kind === "glide" ? motion.from : scrollY;
      armed = true;
      direction = way;
      quiet = wait;
      inputAt = now;
      request();
    }

    function tick(now: number) {
      frame = 0;
      const pass = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (motion) {
        // Something else moved the page: a link, the scroll bar, the search in the page
        if (Math.abs(scrollY - y) > 80) halt();
        else {
          const old = y;
          if (motion.kind === "wheel") {
            y += (motion.target - y) * (1 - Math.exp(-pass * 11));
            if (Math.abs(motion.target - y) < 0.6) y = motion.target;
          } else {
            const u = Math.min(1, Math.max(0, (now - motion.start) / 1000 / motion.seconds));
            y = u === 1 ? motion.to : motion.from + glide(motion.to - motion.from, motion.speed, motion.seconds, u);
          }
          scrollTo({ top: y, behavior: "instant" });
          speed = (y - old) / pass;
          if (motion.kind === "glide" && y === motion.to) halt();
          else if (motion.kind === "wheel") {
            const { target } = motion;
            if (armed && now - inputAt > quiet) finish(target);
            if (motion?.kind === "wheel" && y === target && !armed) halt();
          }
        }
      } else if (armed && !touching && now - Math.max(inputAt, scrollAt) > quiet) finish(scrollY);
      if (motion || armed) frame = requestAnimationFrame(tick);
    }

    /** Whatever scrolls by itself, or lies above the page, keeps its wheel */
    function foreign(target: EventTarget | null) {
      if (document.querySelector("dialog[open]")) return true;
      for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
        if (node.matches(".toolbar, dialog, textarea, select")) return true;
        if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY) && !node.matches(".highlights ul")) return true;
      }
      return false;
    }

    function wheel(event: WheelEvent) {
      const notch = isNotch(event, !Number.isInteger(devicePixelRatio));
      const { deltaX, deltaY } = event;
      if (still.matches || event.ctrlKey || event.shiftKey || event.defaultPrevented || !deltaY || Math.abs(deltaX) > Math.abs(deltaY) || foreign(event.target)) return;
      const way = deltaY > 0 ? 1 : -1;
      const now = performance.now();
      const gap = now - inputAt;
      if (notch && event.cancelable) {
        event.preventDefault();
        let pixels = deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
        // A slow notch on a Mac is only four pixels
        if (gap > 90 && Math.abs(pixels) < 60) pixels = 60 * way;
        const base = motion?.kind === "wheel" && Math.sign(motion.target - y) !== -way ? motion.target : motion ? y : scrollY;
        begin(way, 120);
        if (!motion) y = scrollY;
        motion = { kind: "wheel", target: limit(base + pixels) };
        return;
      }
      // A trackpad moves the page itself. What it still sends after the fingers have left must not stop the glide.
      const size = Math.abs(deltaY);
      const fading = gap < 120 && way === direction && size <= amount * 1.25 + 1;
      amount = size;
      if (motion?.kind === "glide" && !armed && fading) {
        inputAt = now;
        return;
      }
      peak = gap < 120 && way === direction ? Math.max(peak, size) : size;
      halt();
      begin(way, 150);
      if (fading && peak >= 40 && size <= 4) finish(scrollY);
    }

    function scrolled() {
      const now = scrollY;
      if (!motion && now !== before) {
        scrollAt = performance.now();
        if (armed) direction = now > before ? 1 : -1;
      }
      before = now;
      show();
    }
    function touch(event: TouchEvent) {
      touching = event.touches.length > 0;
      if (event.type === "touchstart") {
        if (buttons.current!.contains(event.target as Node)) return;
        halt();
        armed = false;
        origin = scrollY;
      } else if (event.type === "touchmove" && !still.matches && !foreign(event.target)) {
        const from = origin;
        begin(direction, 130);
        origin = from;
      } else inputAt = performance.now();
    }
    function press(event: PointerEvent) {
      if (event.pointerType === "touch" || buttons.current!.contains(event.target as Node)) return;
      halt();
      armed = false;
    }
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || still.matches || foreign(event.target)) return;
      const target = event.target as HTMLElement;
      if (target.isContentEditable || target.matches("input, [role=radio], [role=tab]")) return;
      const space = event.key === " " && !target.closest("button, summary, [role=button]");
      if (space || event.key === "PageDown" || event.key === "PageUp") {
        event.preventDefault();
        go.current(event.key === "PageUp" || (space && event.shiftKey) ? -1 : 1);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        halt();
        begin(event.key === "ArrowDown" ? 1 : -1, 260);
      } else if (!["Shift", "Enter", " "].includes(event.key)) {
        halt();
        armed = false;
      }
    }

    go.current = (way) => {
      const at = motion?.kind === "glide" ? motion.to : motion ? y : scrollY;
      const to = step(stops, at, way, innerHeight);
      if (to === null) return;
      if (Math.sign(speed) !== way) speed = 0;
      glideTo(to, motion ? y : scrollY);
    };

    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(document.body);
    addEventListener("resize", measure);
    addEventListener("wheel", wheel, { passive: false });
    addEventListener("scroll", scrolled, { passive: true });
    addEventListener("pointerdown", press, { passive: true });
    addEventListener("keydown", key);
    const touches = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    touches.forEach((name) => addEventListener(name, touch, { passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      removeEventListener("resize", measure);
      removeEventListener("wheel", wheel);
      removeEventListener("scroll", scrolled);
      removeEventListener("pointerdown", press);
      removeEventListener("keydown", key);
      touches.forEach((name) => removeEventListener(name, touch));
    };
  }, []);

  return (
    <div ref={buttons} role="group" aria-label="Move through the page" className="film-steps no-print">
      <button type="button" aria-label="Previous screen" aria-disabled={!open.up} onClick={() => go.current(-1)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 12.5 5.5-5.5 5.5 5.5" /></svg>
      </button>
      <button type="button" aria-label="Next screen" aria-disabled={!open.down} onClick={() => go.current(1)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 7.5 5.5 5.5 5.5-5.5" /></svg>
      </button>
    </div>
  );
}
