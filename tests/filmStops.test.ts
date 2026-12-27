import { describe, expect, it } from 'vitest';
import { glide, glideTime, isNotch, settle, step, type Stop } from '../app/lib/film/stops';

const screen = 1000;
const scene = (at: number): Stop => ({ from: at, to: at, scene: true });
// Three scenes, a long text, a scene
const stops: Stop[] = [scene(0), scene(1200), scene(2400), { from: 3500, to: 5500, scene: false }, scene(6700)];

describe('buttons of the film', () => {
  it('go through every scene and read the long text a screen at a time', () => {
    const walk = (from: number, direction: 1 | -1) => {
      const seen = [from];
      for (let y: number | null = from; (y = step(stops, y, direction, screen)) !== null && seen.length < 20;) seen.push(Math.round(y));
      return seen;
    };
    const down = walk(0, 1);
    expect(down).toEqual([0, 1200, 2400, 3500, 4167, 4833, 5500, 6700]);
    expect(walk(6700, -1)).toEqual(down.toReversed());
  });
  it('go to the next scene from a place between two, or a little beside one', () => {
    expect(step(stops, 700, 1, screen)).toBe(1200);
    expect(step(stops, 700, -1, screen)).toBe(0);
    expect(step(stops, 1170, 1, screen)).toBe(2400);
  });
});

describe('scrolling that ends', () => {
  it('between two scenes goes on to the next in its direction', () => {
    expect(settle(stops, 100, 0, 1, screen)).toBe(1200);
    expect(settle(stops, 1100, 1200, -1, screen)).toBe(0);
  });
  it('a little beyond a scene it passed returns to it', () => {
    expect(settle(stops, 1400, 0, 1, screen)).toBe(1200);
    expect(settle(stops, 1900, 0, 1, screen)).toBe(2400);
  });
  it('on a scene, or in a text, stays', () => {
    for (const y of [0, 1190, 1235, 3500, 4100, 5800, 6700]) expect(settle(stops, y, 0, 1, screen)).toBeNull();
  });
  it('between two texts stays', () => {
    expect(settle([{ from: 0, to: 100, scene: false }, { from: 2000, to: 3000, scene: false }], 1000, 0, 1, screen)).toBeNull();
  });
});

describe('a mouse wheel or a trackpad', () => {
  it.each([
    ['Chrome on Windows', { deltaMode: 0, deltaY: 100, wheelDeltaY: -120 }, true],
    ['the same at 125%', { deltaMode: 0, deltaY: 80, wheelDeltaY: -120 }, true],
    ['Firefox', { deltaMode: 1, deltaY: 3, wheelDeltaY: -120 }, true],
    ['a slow notch on a Mac', { deltaMode: 0, deltaY: 4.000244140625, wheelDeltaY: -12 }, true],
    ['a trackpad on a Mac', { deltaMode: 0, deltaY: 40, wheelDeltaY: -120 }, false],
    ['a trackpad on Windows', { deltaMode: 0, deltaY: 7.5, wheelDeltaY: -9 }, false],
    ['a trackpad in Firefox', { deltaMode: 0, deltaY: 12 }, false],
  ])('%s', (_, event, notch) => {
    expect(isNotch(event)).toBe(notch);
  });
});

describe('a glide', () => {
  it.each([[1200, 0], [1200, 900], [1200, 90000], [-1200, -900], [-1200, 900]])('over %i at %i never turns back or goes too far', (distance, speed) => {
    const seconds = glideTime(1.2);
    let before = 0;
    for (let i = 0; i <= 100; i++) {
      const now = Math.abs(glide(distance, speed, seconds, i / 100));
      expect(now).toBeGreaterThanOrEqual(before - 1e-6);
      expect(now).toBeLessThanOrEqual(1200 + 1e-6);
      before = now;
    }
    expect(glide(distance, speed, seconds, 1)).toBeCloseTo(distance);
  });
});
