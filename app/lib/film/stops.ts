/** Where scrolling comes to rest on a page with a film, and how it gets there */

export type Stop = {
  /** The scroll positions at which this part stands well. One position for a scene, a range for a long text. */
  from: number;
  to: number;
  /** A scene of the film: next to it are only transitions */
  scene: boolean;
};

export type Direction = 1 | -1;

/** So close to a scene counts as there, in screens */
const NEAR = 0.04;
/** So far beyond the end of a text it can still be read in peace */
const SLACK = 0.35;

const slack = (stop: Stop, screen: number) => (stop.scene ? NEAR : SLACK) * screen;

/** The next place in a direction, or null at the end. Long texts pass a screen at a time. */
export function step(stops: Stop[], y: number, direction: Direction, screen: number): number | null {
  for (const stop of direction > 0 ? stops : stops.toReversed()) {
    const eps = stop.scene ? NEAR * 2 * screen : 4;
    const [start, end] = direction > 0 ? [stop.from, stop.to] : [stop.to, stop.from];
    if ((start - y) * direction > eps) return start;
    const left = (end - y) * direction;
    // Even steps, so that the last one is not a tiny one
    if (left > eps) return y + (direction * left) / Math.ceil(left / (screen * 0.86));
  }
  return null;
}

/**
 * Where the page goes by itself when scrolling ends at y between two scenes, or null if it can stay. It goes on in the
 * same direction, except that a scene passed by a little on the way is what the reader was after.
 */
export function settle(stops: Stop[], y: number, origin: number, direction: Direction, screen: number): number | null {
  if (stops.some((stop) => y >= stop.from - slack(stop, screen) && y <= stop.to + slack(stop, screen))) return null;
  const after = stops.findIndex((stop) => stop.from > y);
  if (after < 1) return null;
  const [above, below] = [stops[after - 1], stops[after]];
  if (!above.scene && !below.scene) return null;
  const [behind, ahead] = direction > 0 ? [above.to, below.from] : [below.from, above.to];
  const passed = (behind - origin) * direction > NEAR * screen;
  return passed && Math.abs(y - behind) < 0.3 * Math.abs(ahead - behind) ? behind : ahead;
}

type Wheel = { deltaMode: number; deltaY: number; wheelDeltaY?: number };

/** A mouse wheel turns in notches. A trackpad sends a fine stream that already moves smoothly, and is left alone. */
export function isNotch(event: Wheel, zoomed = false): boolean {
  // Firefox gives lines for a wheel only to those who ask for the mode first
  if (event.deltaMode !== 0) return true;
  const turned = Math.abs(event.wheelDeltaY ?? 0);
  if (!turned) return false;
  const pixels = Math.abs(event.deltaY);
  const fine = Math.abs(turned - pixels * 3) < 0.02 * turned; // What Mac browsers do for trackpads, and for wheels
  if (!fine) return turned % 120 === 0 && pixels > 20;
  return !zoomed && !Number.isInteger(event.deltaY) && turned % 12 === 0;
}

/** Seconds for a glide over a distance in screens */
export const glideTime = (screens: number) => Math.min(2.4, 0.45 + 0.65 * screens);

/** The way from 0 to distance, u from 0 to 1. It starts at the speed the page already has, and never turns back. */
export function glide(distance: number, speed: number, seconds: number, u: number): number {
  const start = Math.sign(distance) * Math.min(3 * Math.abs(distance), Math.max(0, speed * seconds * Math.sign(distance)));
  return start * (u ** 3 - 2 * u ** 2 + u) + distance * (3 * u ** 2 - 2 * u ** 3);
}
