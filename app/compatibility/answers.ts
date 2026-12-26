import { worst, type Finding } from "../lib/support/find";
import type { SupportAnswer, SupportEntry, SupportKind, SupportState } from "../lib/support/types";

export const stateWords: Record<SupportState, string> = {
  works: "Works",
  setting: "Needs setup",
  ignored: "Accepted but does nothing",
  no: "Not supported",
};

export const kindWords: Record<SupportKind, { one: string; many: string }> = {
  command: { one: "Command", many: "Commands" },
  stage: { one: "Stage", many: "Aggregation stages" },
  query: { one: "Query operator", many: "Query operators" },
  expression: { one: "Expression", many: "Expressions" },
  accumulator: { one: "Accumulator", many: "Accumulators" },
  update: { one: "Update operator", many: "Update operators" },
  option: { one: "Option", many: "Options" },
};
export const kindOrder = Object.keys(kindWords) as SupportKind[];

/** What a component shows. Examples stay on the server: they would only add weight to the page. */
export type Answer = Omit<SupportAnswer, "example">;

const verbs: Record<SupportState, [one: string, many: string]> = {
  works: ["works", "work"],
  setting: ["needs setup", "need setup"],
  ignored: ["is accepted but does nothing", "are accepted but do nothing"],
  no: ["is not supported", "are not supported"],
};
export const says = (state: SupportState, count: number) => verbs[state][count === 1 ? 0 : 1];

/** The answer in one line. The name stands in front of the text, so it can have its own typeface. */
export type Headline = { name?: string; isWords?: boolean; text: string; more?: string };

export function totals(entries: SupportEntry[]): Record<SupportState, number> {
  const count = { works: 0, setting: 0, ignored: 0, no: 0 };
  for (const { state } of entries) count[state] += 1;
  return count;
}

const plain = (name: string) => name.toLowerCase().replace(/^\$/, "");

function manyNames(typed: string, entries: SupportEntry[]): Headline {
  const { works } = totals(entries);
  const share = works === entries.length ? "and all of them work" : works === 0 ? "and none of them works" : `and ${works} of them ${says("works", works)}`;
  return { text: `${entries.length} names match “${typed}”, ${share}` };
}

export function nameHeadline(typed: string, exact: SupportEntry[], similar: SupportEntry[]): Headline {
  // Someone who typed "where" means $where more than $match, which also answers to it
  const named = exact.filter(({ name }) => plain(name) === plain(typed));
  const best = named.length > 0 ? named : exact;
  if (best.length > 0) {
    const names = new Set(best.map(({ name }) => name));
    if (names.size > 1) return manyNames(typed, best);
    const { name, kind, state } = best[0];
    if (best.some((entry) => entry.state !== state)) return { name, text: "has more than one use, and not all of them work" };
    // "Capped collections" and "Indexes with a collation" are plural, "Collation" is not
    const answer = says(state, kind === "option" && /^\w+s\b|s$/.test(name) ? 2 : 1);
    return { name, text: best.some((entry) => entry.differs) ? `${answer}, with a difference` : answer, isWords: kind === "option" };
  }
  if (similar.length === 0) return { text: `“${typed}” has not been checked` };
  if (similar.length === 1) return { text: `1 name contains “${typed}”` };
  return manyNames(typed, similar);
}

export function queryHeadline(findings: Finding<SupportEntry>[]): Headline {
  const all = findings.length;
  if (all === 0) return { text: "No stage, operator or command found in this text" };
  const count = { works: 0, setting: 0, ignored: 0, no: 0, unknown: 0 };
  for (const { entries } of findings) count[worst(entries) ?? "unknown"] += 1;

  // A name can work and still give another result than on MongoDB. The headline must not hide that.
  const differs = findings.filter(({ entries }) => worst(entries) === "works" && entries.some((entry) => entry.differs)).length;
  const unknown = count.unknown > 0 ? `${count.unknown} ${count.unknown === 1 ? "has" : "have"} not been checked` : "";
  const problems = (["no", "setting", "ignored"] as const).filter((state) => count[state] > 0);
  if (all === 1) {
    const state = worst(findings[0].entries);
    return { name: findings[0].name, text: state ? `${says(state, 1)}${differs ? ", with a difference" : ""}` : "has not been checked" };
  }
  const other = differs > 0 ? `${differs} ${says("works", differs)} with a difference` : "";
  if (problems.length === 0) {
    const more = [other, unknown].filter(Boolean).join(", ");
    return {
      text: unknown ? `${count.works} of ${all} names in this text ${says("works", count.works)}` : `All ${all} names in this text work`,
      more: more ? `${more}.` : undefined,
    };
  }
  const [first, ...rest] = problems;
  const others = [...rest.map((state) => `${count[state]} more ${says(state, count[state])}`), other, unknown].filter(Boolean);
  return {
    text: `${count[first]} of ${all} names in this text ${says(first, count[first])}`,
    more: others.length > 0 ? `${others.join(", ")}.` : undefined,
  };
}
