import { describe, expect, it } from "vitest";
import { details } from "../app/components/samples/details";
import { choose, describe as entryOf, optionsOf } from "../app/components/samples/gallery";
import { samples } from "../app/data/samples";

const entries = samples.map(entryOf);
const everything = { shows: "", language: "" };

describe("samples gallery", () => {
  it("gives every sample a short name and something it shows", () => {
    for (const entry of entries) {
      expect(entry.name).not.toContain(":");
      expect(entry.shows.length, entry.name).toBeGreaterThan(0);
    }
  });

  it("counts what each option leaves, also under the other filter", () => {
    const { shows, languages } = optionsOf(entries, everything);
    expect(languages.reduce((sum, { count }) => sum + count, 0)).toBe(entries.length);
    for (const { id, count } of shows) expect(choose(entries, { shows: id, language: "" })).toHaveLength(count);
    const python = optionsOf(entries, { shows: "", language: "python" });
    expect(python.shows.map(({ id }) => id)).toEqual(shows.map(({ id }) => id));
    for (const { id, count } of python.shows) expect(choose(entries, { shows: id, language: "python" })).toHaveLength(count);
  });

  it("only marks fields for filters that find the sample", () => {
    for (const { sample, shows } of entries) {
      const ids = shows.map(({ id }) => id);
      for (const field of details[sample.id]?.fields ?? []) {
        for (const id of field.shows ?? []) expect(ids, `${sample.id}: ${field.key}`).toContain(id);
      }
    }
  });

  it("shows a tag it does not know instead of dropping it", () => {
    const entry = entryOf({ ...samples[0], tags: ["Vector Search", "Brand New"] });
    expect(entry.shows.map(({ label }) => label)).toEqual(["Vector search"]);
    expect(entry.builtWith).toContain("Brand New");
  });
});
