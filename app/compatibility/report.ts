const playground = "https://github.com/documentdb/documentdb-playground";
const reportPath = "compatibility-data/site/status.json";

export const reportSource = `${playground}/blob/${reportPath}`;
export const methodology = `${playground}/tree/main/compatibility#coverage`;
const reportEndpoint = `https://raw.githubusercontent.com/documentdb/documentdb-playground/refs/heads/${reportPath}`;

export const evidenceStates = ["Working", "Failing", "Stale", "Not tested"] as const;
export type Evidence = (typeof evidenceStates)[number];

export type Result = {
  integration: string;
  integration_label: string;
  repository: string;
  documentdb_version: string;
  documentdb_release_tag: string;
  upstream_version: string;
  profile: string;
  demonstration: boolean;
  state: Evidence;
  previous_state: Evidence;
  freshness_days: number;
  conclusive_at: string | null;
  last_attempt: string | null;
  latest_attempt_state: Evidence;
  run_url: string | null;
  error: string | null;
  passed: number;
  expected: number;
  scenarios: string[];
};

type Workflow = {
  conclusion: string;
  started_at: string;
  run_url: string;
  errors: string[];
};

export type Report = {
  preview: boolean;
  latest_workflow: Workflow | null;
  integrations: Result[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isText);
}

function isHttpsUrl(value: unknown): value is string {
  return isText(value) && URL.canParse(value) && new URL(value).protocol === "https:";
}

function isDate(value: unknown): value is string {
  return isText(value) && Number.isFinite(Date.parse(value));
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isEvidence(value: unknown): value is Evidence {
  return evidenceStates.some((state) => state === value);
}

function isResult(value: unknown): value is Result {
  if (!isRecord(value)) return false;
  return isText(value.integration) &&
    isText(value.integration_label) &&
    isHttpsUrl(value.repository) &&
    isText(value.documentdb_version) &&
    isText(value.documentdb_release_tag) &&
    isText(value.upstream_version) &&
    isText(value.profile) &&
    typeof value.demonstration === "boolean" &&
    isEvidence(value.state) &&
    isEvidence(value.previous_state) &&
    isCount(value.freshness_days) &&
    (value.conclusive_at === null || isDate(value.conclusive_at)) &&
    (value.last_attempt === null || isDate(value.last_attempt)) &&
    isEvidence(value.latest_attempt_state) &&
    (value.run_url === null || isHttpsUrl(value.run_url)) &&
    (value.error === null || typeof value.error === "string") &&
    isCount(value.passed) &&
    isCount(value.expected) &&
    value.passed <= value.expected &&
    isTextList(value.scenarios);
}

function isWorkflow(value: unknown): value is Workflow {
  return isRecord(value) && isText(value.conclusion) && isDate(value.started_at) &&
    isHttpsUrl(value.run_url) && isTextList(value.errors);
}

export async function fetchReport(signal: AbortSignal): Promise<Report> {
  const response = await fetch(reportEndpoint, { signal, cache: "no-cache" });
  if (!response.ok) throw new Error("Compatibility report request failed");
  return parseReport(await response.json());
}

export function parseReport(value: unknown): Report {
  if (
    !isRecord(value) || value.schema_version !== 1 || typeof value.preview !== "boolean" ||
    (value.latest_workflow !== null && !isWorkflow(value.latest_workflow)) ||
    !Array.isArray(value.integrations) || !value.integrations.every(isResult)
  ) {
    throw new Error("Unsupported compatibility report");
  }
  return {
    preview: value.preview,
    latest_workflow: value.latest_workflow,
    integrations: value.integrations.filter((result) => !result.demonstration),
  };
}

export function getEvidence(result: Result, now: number): Evidence {
  if (
    result.conclusive_at &&
    now - Date.parse(result.conclusive_at) > result.freshness_days * 86_400_000
  ) {
    return "Stale";
  }
  return result.state;
}

export const compareVersions = new Intl.Collator("en", { numeric: true }).compare;

/** The names people use. The report has the names of the packages. */
const names: Record<string, string> = {
  nodejs: "Node.js driver",
  mongoose: "Mongoose",
  pymongo: "PyMongo",
  beanie: "Beanie",
  spring_data_mongodb: "Spring Data MongoDB",
};
export const nameOf = (result: Result) => names[result.integration] ?? result.integration_label;

const runtimes: Record<string, string> = { node: "Node.js", python: "Python", java: "Java" };

/** "Python 3.12" from a profile such as python312-linux-x64-sync */
export function runtimeOf(profile: string): string {
  const [, language, version] = /^([a-z]+)(\d+)-/.exec(profile) ?? [];
  if (!language || !runtimes[language]) return profile;
  return `${runtimes[language]} ${language === "python" ? version.replace(/^3(?=\d)/, "3.") : version}`;
}

/** One line of the matrix: a driver in one version on one runtime, with its result per release */
export type Row = { key: string; name: string; version: string; runtime: string; results: Map<string, Result> };

export function toRows(results: Result[]): Row[] {
  const rows = new Map<string, Row>();
  for (const result of results) {
    const key = [result.integration, result.upstream_version, result.profile].join(" ");
    const row = rows.get(key) ?? {
      key, name: nameOf(result), version: result.upstream_version, runtime: runtimeOf(result.profile), results: new Map(),
    };
    row.results.set(result.documentdb_version, result);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) =>
    a.name.localeCompare(b.name) || compareVersions(b.version, a.version) || a.key.localeCompare(b.key));
}

/** Newest first */
export const releasesOf = (results: Result[]) =>
  [...new Map(results.map((result) => [result.documentdb_version, result.documentdb_release_tag]))]
    .map(([version, tag]) => ({ version, tag }))
    .sort((a, b) => compareVersions(b.version, a.version));

const plainTest = (name: string) => name.replace(/^test_/, "").replaceAll("_", " ");

export type Match = { result: Result; tests: Set<string> };

/**
 * A search finds drivers, versions and tests at once. Words that describe the
 * driver narrow the rows; the words left over have to name a test, and those
 * tests come back with the result.
 */
export function searchResults(results: Result[], query: string): Match[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return results.flatMap((result) => {
    const about = [
      result.integration, result.integration_label, nameOf(result), result.upstream_version,
      result.profile, runtimeOf(result.profile), new URL(result.repository).pathname,
    ].join(" ").toLowerCase();
    const forTests = terms.filter((term) => !about.includes(term));
    if (forTests.length === 0) return [{ result, tests: new Set<string>() }];
    const tests = result.scenarios.filter((name) => forTests.every((term) => plainTest(name).includes(term)));
    return tests.length > 0 ? [{ result, tests: new Set(tests) }] : [];
  });
}

const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`;

/**
 * What the last run did, from the results themselves. The workflow counts as
 * failed when any job stops, even if every test that ran has passed.
 */
export function describeRun(report: Report): string | null {
  const workflow = report.latest_workflow;
  if (!workflow) return null;
  const current = report.integrations.filter(({ run_url }) => run_url === workflow.run_url);
  if (current.length === 0) return "It published no new results.";
  const amount = (state: Evidence) => current.filter((result) => result.latest_attempt_state === state).length;
  const total = count(current.length, "driver and release pair");
  const passed = amount("Working");
  const failing = amount("Failing");
  const unfinished = current.length - passed - failing;
  // One that has never finished has nothing earlier to show
  const covered = current.every(({ latest_attempt_state, conclusive_at }) => latest_attempt_state !== "Not tested" || conclusive_at);
  if (passed === current.length) return `All ${total} passed.`;
  if (unfinished === current.length) return covered ? "No test finished, so these are earlier results." : "No test finished.";
  return [
    `${passed} of ${total} passed.`,
    failing > 0 && `${failing} had a failing test.`,
    unfinished > 0 && `${unfinished} did not finish${covered ? `, so ${unfinished === 1 ? "its result is" : "their results are"} from an earlier run` : ""}.`,
  ].filter(Boolean).join(" ");
}

/** Why a result is not current, in words */
export function whyStale(result: Result, now: number): string {
  const age = result.conclusive_at ? Math.floor((now - Date.parse(result.conclusive_at)) / 86_400_000) : 0;
  return age >= result.freshness_days
    ? `The last finished run is ${count(age, "day")} old. A result counts for ${count(result.freshness_days, "day")}.`
    : "The tests, the release image or the package changed after this run, so it has to run again.";
}
