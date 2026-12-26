import { worst } from "../support/find";
import type { SupportEntry, SupportState } from "../support/types";
import { copyPlan, type AskedReport } from "./askServer";
import type { CodeReport, Use } from "./types";

const count = (value: number) => value.toLocaleString("en-US");

export type Sorted<E extends SupportEntry> = {
  /** Refused, without effect, or only after a setting is changed */
  trouble: { use: Use<E>; state: SupportState }[];
  unknown: Use<E>[];
  /** What works, and still gives another result or refuses a part. The note says when. */
  differs: Use<E>[];
  works: Use<E>[];
};

/**
 * $set is a stage and an update operator, and people count it as one name. Two uses of a name stay apart only when one of
 * them works and the other does not.
 */
export function oneEach<E extends SupportEntry>(uses: Use<E>[]): Use<E>[] {
  const found = new Map<string, Use<E>>();
  for (const use of uses) {
    const id = `${use.name} ${worst(use.entries)}`;
    const same = found.get(id);
    if (!same) {
      found.set(id, use);
      continue;
    }
    const places = use.places.filter(({ file, line }) => !same.places.some((one) => one.file === file && one.line === line));
    found.set(id, {
      name: use.name,
      entries: [...same.entries, ...use.entries],
      places: [...same.places, ...places],
      total: same.total + use.total - (use.places.length - places.length),
    });
  }
  return [...found.values()];
}

export function sortUses<E extends SupportEntry>(uses: Use<E>[]): Sorted<E> {
  const sorted: Sorted<E> = { trouble: [], unknown: [], differs: [], works: [] };
  for (const use of uses) {
    const state = worst(use.entries);
    if (!state) sorted.unknown.push(use);
    else if (state === "works") (use.entries.some(({ differs }) => differs) ? sorted.differs : sorted.works).push(use);
    else sorted.trouble.push({ use, state });
  }
  // What costs the most work comes first
  const weight = ({ use }: { use: Use<E> }) => (use.entries.some(({ name }) => heavy.has(name)) ? -1 : use.entries.some(({ name }) => light.has(name)) ? 1 : 0);
  sorted.trouble.sort((a, b) => weight(a) - weight(b));
  return sorted;
}

/** Nothing takes their place yet, so an app has to work in another way */
const heavy = new Set(["$changeStream", "Encrypted fields"]);
/** The options replicaSet and authMechanism stand in the address, which is new anyway */
const light = new Set(["replSetGetStatus", "SCRAM-SHA-1"]);

/** The answer in one line */
export function verdict(report: CodeReport | AskedReport): string {
  const { uses } = report;
  const { trouble, unknown, differs } = sortUses(uses);
  if (uses.length === 0) return report.from === "server" ? "The answer has no counters" : report.files > 0 ? "No MongoDB in here" : "No MongoDB query in this text";
  const open = trouble.length + unknown.length;
  if (open > 0) return `${count(open)} of the ${count(uses.length)} MongoDB features it uses ${open === 1 ? "needs" : "need"} attention`;
  const works = uses.length === 1 ? "The one MongoDB feature it uses works" : `All ${count(uses.length)} MongoDB features it uses work`;
  return differs.length > 0 ? `${works}, ${uses.length === 1 ? "" : `${count(differs.length)} `}with a difference` : works;
}

/** The entry that a row of the report is about: the one with this state, or the one that differs */
export const entryOf = <E extends SupportEntry>({ entries }: Use<E>, state: SupportState) =>
  entries.find((entry) => (state === "works" ? entry.differs : entry.state === state));

// mongorestore stops at a collection with one of these, or leaves out its indexes
const stopping = new Set([
  "Capped collections", "Clustered collections", "Time series collections", "Collections with a collation", "Indexes with a collation",
  "Text indexes", "Hidden indexes", "additionalProperties in a schema",
]);
/** What a plain copy cannot bring, by the names in the code. The commands for these need the answer of the database. */
export const stopsCopy = ({ uses }: Pick<CodeReport, "uses">) =>
  [...new Set(uses.filter(({ entries }) => entries.some(({ name }) => stopping.has(name))).map(({ name }) => name))];

/** The same report for a ticket or a pull request */
export function asMarkdown(report: CodeReport | AskedReport, version: string): string {
  const { trouble, unknown, differs, works } = sortUses(report.uses);
  const words: Record<SupportState, string> = { no: "not supported", setting: "needs setup", ignored: "accepted, but does nothing", works: "works" };
  const where = ({ places, total }: Use) => report.from === "server" ? `run ${total === 1 ? "once" : `${count(total)} times`}`
    : places.map(({ file, line }) => (file ? `\`${file}:${line}\`` : `line ${line}`)).join(", ") + (total > places.length ? ` and ${count(total - places.length)} more` : "");
  const plans = report.from === "code" ? [] : report.databases.map(({ name }) => ({ name, ...copyPlan(report, name, { collations: true }) }));
  const left = [
    ...(plans.some(({ before }) => before) ? ["- [ ] Turn on the collations of DocumentDB before the copy."] : []),
    ...plans.flatMap(({ name, steps }) => steps.map(({ collection, notes }) => `- [ ] \`${name}.${collection}\`: ${notes.join(" ")}`)),
  ];
  const title = report.from === "server" ? `MongoDB ${report.version}` : report.folder ?? "This code";
  return [
    `# ${title} on DocumentDB ${version}`,
    `${verdict(report)}.`,
    ...(trouble.length > 0 ? ["## To change", trouble.map(({ use, state }) => {
      const note = entryOf(use, state)?.note;
      return `- [ ] \`${use.name}\`: ${words[state]}${note ? `. ${note.replace(/\.$/, "")}` : ""} (${where(use)})`;
    }).join("\n")] : []),
    ...(left.length > 0 ? ["## For the copy", left.join("\n")] : []),
    ...(unknown.length > 0 ? ["## Not tried yet", unknown.map((use) => `- [ ] \`${use.name}\` (${where(use)})`).join("\n")] : []),
    ...(report.from === "server" && report.unread.length > 0 ? ["## Your account could not read", report.unread.map((part) => `- ${part}`).join("\n")] : []),
    ...(differs.length > 0 ? ["## Works, with a difference", differs.map((use) => `- [ ] \`${use.name}\`: ${entryOf(use, "works")!.note} (${where(use)})`).join("\n")] : []),
    ...(works.length > 0 ? ["## Works", works.map(({ name }) => `\`${name}\``).join(", ")] : []),
  ].join("\n\n") + "\n";
}
