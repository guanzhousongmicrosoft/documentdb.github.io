import { describe, expect, it } from 'vitest';
import { checks } from '../scripts/support-examples.mjs';
import { headingAnchor } from '../app/lib/docsAnchors';
import report from '../app/lib/support/support.json';
import { getSupport } from '../app/lib/support/support';
import type { SupportEntry } from '../app/lib/support/types';
import { getArticleByPath } from '../app/services/articleService';
import { getAllReferenceParams, getReferenceByPath } from '../app/services/referenceService';

const entries = report.entries as SupportEntry[];
const { entries: answers } = getSupport();
const idOf = ({ kind, name }: { kind: string; name: string }) => `${kind} ${name}`;
const answer = (kind: string, name: string) => answers.find((entry) => entry.kind === kind && entry.name === name);

describe('What works here', () => {
  it('says which release was asked, and when', () => {
    expect(report).not.toHaveProperty('stub');
    expect(report.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(report.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has each name once for each kind', () => {
    const ids = entries.map(idOf);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('comes from the examples, so the next release can be asked the same', () => {
    expect(entries.map(idOf).sort()).toEqual(checks.map(idOf).sort());
  });

  it('explains every state that is not "works"', () => {
    const silent = entries.filter(({ state, message, note }) => (state === 'no' ? !message : state !== 'works' && !note));
    expect(silent.map(idOf)).toEqual([]);
  });

  it('has a short example for what can be used, and none for what cannot', () => {
    const usable = ({ state }: SupportEntry) => state === 'works' || state === 'setting';
    expect(entries.filter((entry) => usable(entry) !== Boolean(entry.example)).map(idOf)).toEqual([]);
    expect(entries.filter(({ example }) => (example?.split('\n').length ?? 0) > 5).map(idOf)).toEqual([]);
  });

  it('never shows the id of a single request in a message', () => {
    expect(entries.filter(({ message }) => message?.includes('ActivityId')).map(idOf)).toEqual([]);
  });

  it('links to pages and sections that exist', () => {
    const pages = new Set(getAllReferenceParams().map(({ type, category, name }) => [type, category, decodeURIComponent(name)].join('/')));
    const guide = getArticleByPath('getting-started', ['move-from-mongodb'])!.content;
    const anchors = Array.from(guide.matchAll(/^##+ (.+)$/gm), ([, heading]) => headingAnchor(heading));
    const missing = answers.filter(({ page }) => {
      if (!page) return false;
      const [path, anchor] = page.split('#');
      if (path === '/docs/getting-started/move-from-mongodb/') return !anchors.includes(anchor);
      const parts = path.split('/').filter(Boolean).slice(2);
      if (!pages.has(parts.join('/'))) return true;
      if (anchor === undefined) return false;
      // Looking up a page reads all of them, so only the links to a section do
      const [type, category, name] = parts;
      const headings = getReferenceByPath(type, category, name)!.content.matchAll(/^## (.+)$/gm);
      return !Array.from(headings, ([, heading]) => headingAnchor(heading)).includes(anchor);
    });
    expect(missing.map(idOf)).toEqual([]);
  });

  it('finds the page of the right use, and pages that several names share', () => {
    expect(answer('stage', '$lookup')?.page).toBe('/docs/reference/operators/aggregation/$lookup/');
    expect(answer('command', 'createUser')?.page).toBe('/docs/reference/commands/security/user-commands/#create-user');
    expect(answer('command', 'hostInfo')?.page).toBe('/docs/reference/commands/diagnostic/compatibility/');
    expect(answer('update', '$[]')?.page).toBe('/docs/reference/operators/array-update/$positional-all/');
    // The page of $mod is about the query operator
    expect(answer('query', '$mod')?.description).toBeTruthy();
    expect(answer('expression', '$mod')?.description).toBeUndefined();
  });
});
