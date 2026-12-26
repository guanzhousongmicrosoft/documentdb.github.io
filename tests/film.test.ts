import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AIPage from '../app/ai/page';
import KubernetesOperatorPage from '../app/kubernetes-operator/page';
import Home from '../app/page';
import ReleasePage from '../app/v1/page';
import { builders, shapeNames, SHEETS } from '../app/lib/film/shapes';

describe('shapes of the film', () => {
  it.each(shapeNames)('builds %s from the documents there are', (name) => {
    const { sheets, frame } = builders[name]();
    expect(sheets.length).toBeGreaterThan(SHEETS / 2);
    // What goes beyond would be missing from the picture
    expect(sheets.length).toBeLessThanOrEqual(SHEETS);
    expect(Math.min(...frame)).toBeGreaterThan(0);
    for (const { at, turn, size, color, glow, beat, axis, spin } of sheets) {
      const numbers = [...at, ...turn, ...size, ...color, ...axis, glow, beat, spin];
      if (!numbers.every(Number.isFinite)) throw new Error(`${name}: ${numbers}`);
      if (Math.abs(Math.hypot(...turn) - 1) > 1e-6) throw new Error(`${name}: not a turn: ${turn}`);
      if (beat >= 1 || Math.min(...size) <= 0) throw new Error(`${name}: ${beat} ${size}`);
    }
  });

  it('builds the same shape on every visit', () => {
    expect(builders.vectors().sheets).toEqual(builders.vectors().sheets);
  });
});

describe.each([['home', Home], ['ai', AIPage], ['kubernetes', KubernetesOperatorPage], ['v1', ReleasePage]])('film of the %s page', (_, page) => {
  const html = renderToStaticMarkup(createElement(page));

  it('names shapes that exist, and hides the drawing from screen readers', () => {
    const used = Array.from(html.matchAll(/data-shapes="([^"]+)"/g), ([, names]) => names.split(' ')).flat();
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(shapeNames).toContain(name);
    expect(html).toMatch(/<div class="film no-print" aria-hidden="true"><canvas/);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it('has all words in the page itself, so that they do not wait for the film', () => {
    expect(html).not.toContain('opacity:0');
  });
});
