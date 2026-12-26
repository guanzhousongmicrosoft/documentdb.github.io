import { describe, expect, it } from "vitest";
import { nameHeadline, queryHeadline, totals } from "../app/compatibility/answers";
import { examples } from "../app/compatibility/examples";
import { findNames, lookUp, typedName } from "../app/lib/support/find";
import support from "../app/lib/support/support.json";
import type { SupportEntry, SupportKind, SupportReport, SupportState } from "../app/lib/support/types";

const entry = (name: string, kind: SupportKind, state: SupportState, aliases?: string[]): SupportEntry => ({ name, kind, state, aliases });
const entries = [
  entry("$lookup", "stage", "works", ["join"]),
  entry("$match", "stage", "works", ["where"]),
  entry("$where", "query", "no"),
  entry("$natural", "query", "works"),
  entry("$natural", "expression", "no"),
  entry("Capped collections", "option", "no", ["capped"]),
  entry("Collation", "option", "setting"),
  entry("planCacheClear", "command", "ignored"),
  { ...entry("distinct", "command", "works"), differs: true },
];
const line = ({ name, text, more }: { name?: string; text: string; more?: string }) => [name, text, more && `(${more})`].filter(Boolean).join(" ");

describe("the answer in one line", () => {
  const forName = (typed: string) => {
    const { exact, similar } = lookUp(typed, entries);
    return line(nameHeadline(typed, exact, similar));
  };
  const forQuery = (text: string) => line(queryHeadline(findNames(text, entries)));

  it("answers for a name", () => {
    expect(forName("LOOKUP")).toBe("$lookup works");
    expect(forName("join")).toBe("$lookup works");
    expect(forName("where")).toBe("$where is not supported");
    expect(forName("capped")).toBe("Capped collections are not supported");
    expect(forName("collation")).toBe("Collation needs setup");
    expect(forName("planCacheClear")).toBe("planCacheClear is accepted but does nothing");
    expect(forName("$natural")).toBe("$natural has more than one use, and not all of them work");
    expect(forName("distinct")).toBe("distinct works, with a difference");
    expect(forName("wh")).toBe("2 names match “wh”, and 1 of them works");
    expect(forName("nothing like it")).toBe("“nothing like it” has not been checked");
  });

  it("answers for a query", () => {
    expect(forQuery("[{ $match: {} }, { $lookup: {} }]")).toBe("All 2 names in this text work");
    expect(forQuery("[{ $match: { $where: 1 } }, { $new: {} }]")).toBe("1 of 3 names in this text is not supported (1 has not been checked.)");
    expect(forQuery("[{ $match: {} }, { $new: {} }]")).toBe("1 of 2 names in this text works (1 has not been checked.)");
    expect(forQuery("{ $where: 1 }")).toBe("$where is not supported");
    expect(forQuery("db.orders.distinct('state')")).toBe("distinct works, with a difference");
    expect(forQuery("db.runCommand({ distinct: 'orders', query: { $lookup: 1 } })")).toBe("All 2 names in this text work (1 works with a difference.)");
    expect(forQuery("{ a: 1 }")).toBe("No stage, operator or command found in this text");
  });

  it("counts each state once", () => {
    expect(totals(entries)).toEqual({ works: 4, setting: 1, ignored: 1, no: 3 });
  });
});

describe("the examples to try", () => {
  const real = (support as SupportReport).entries;
  const [works, refused, pipeline] = examples;

  it("show a name that works, one that does not, and one unsupported part in a pipeline", () => {
    const states = (text: string) => lookUp(text, real).exact.map(({ state }) => state);
    expect(states(works.text)).toEqual(["works"]);
    expect(states(refused.text)).toEqual(["no"]);
    const lines = pipeline.text.split("\n").length;
    expect(lines >= 6 && lines <= 9).toBe(true);
    expect(typedName(pipeline.text)).toBeNull();
    const findings = findNames(pipeline.text, real);
    expect(findings.length).toBeGreaterThan(5);
    expect(findings.map(({ entries: matches }) => matches[0]?.state ?? "unknown").filter((state) => state !== "works")).toEqual(["no"]);
  });
});
