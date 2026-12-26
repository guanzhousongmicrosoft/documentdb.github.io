import { gzipSync } from "node:zlib";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import CompatibilityPage from "../app/compatibility/page";
import { getSupport } from "../app/lib/support/support";

let html = "";
beforeAll(() => {
  html = renderToStaticMarkup(<CompatibilityPage />);
}, 30_000);

const text = (markup: string) => markup.replace(/<wbr\/?>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

describe("the compatibility page before JavaScript runs", () => {
  it("names everything that was checked, with a link to each reference page", () => {
    const { entries } = getSupport();
    const words = text(html);
    expect(entries.filter(({ name }) => !words.includes(name)).map(({ name }) => name)).toEqual([]);
    const pages = new Set(entries.flatMap(({ page }) => page ?? []));
    expect([...pages].filter((page) => !html.includes(`href="${page}"`) && !html.includes(`href="${page.replace(/\/(#|$)/, "$1")}"`))).toEqual([]);
  });

  it("says how much of each kind works, and has a place for every link inside the page", () => {
    const { entries, version } = getSupport();
    for (const kind of new Set(entries.map((entry) => entry.kind))) {
      const some = entries.filter((entry) => entry.kind === kind);
      expect(text(html)).toContain(`${some.filter(({ state }) => state === "works").length} of ${some.length}`);
    }
    expect(text(html)).toContain(version);
    for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) expect(html).toContain(`id="${id}"`);
  });

  it("has no notes that only JavaScript can show", () => {
    const words = text(html);
    expect(getSupport().entries.filter(({ note }) => note && !words.includes(note)).map(({ name }) => name)).toEqual([]);
  });

  it("stays light", () => {
    // The markup and the same answers as data. The header and the footer of the site come on top.
    const data = JSON.stringify(getSupport().entries.map((entry) => ({ ...entry, example: undefined })));
    const page = html + JSON.stringify(data);
    expect(page.length).toBeLessThan(320_000);
    expect(gzipSync(page).length).toBeLessThan(45_000);
  });
});
