import { describe, expect, it } from "vitest";
import {
  describeRun, getEvidence, parseReport, releasesOf, runtimeOf, searchResults, toRows, type Report, type Result,
} from "../app/compatibility/report";
import { groupTests, testLabel } from "../app/compatibility/tests";

const row: Result = {
  integration: "nodejs",
  integration_label: "mongodb-node",
  repository: "https://github.com/mongodb/node-mongodb-native",
  documentdb_version: "1.2.0",
  documentdb_release_tag: "v1.2-0",
  upstream_version: "7.7.0",
  profile: "node24-linux-x64-async",
  demonstration: false,
  state: "Working",
  previous_state: "Working",
  freshness_days: 7,
  conclusive_at: "2026-12-22T12:57:21.275000+00:00",
  last_attempt: "2026-12-23T12:57:21Z",
  latest_attempt_state: "Not tested",
  run_url: "https://github.com/documentdb/documentdb-playground/actions/runs/123",
  error: "No validated profile result in this workflow attempt",
  passed: 1,
  expected: 1,
  scenarios: ["test_authenticated_ping"],
};

const report = { schema_version: 1, preview: false, latest_workflow: null, integrations: [row] };
const recent = Date.parse("2026-12-23T13:00:00Z");
const stale = Date.parse("2026-12-29T12:57:21.276Z");

describe("compatibility reports", () => {
  it("accepts an unpublished report and excludes intentional failure demonstrations", () => {
    expect(parseReport({ ...report, integrations: [] }).integrations).toEqual([]);
    expect(parseReport({
      ...report,
      integrations: [row, { ...row, demonstration: true, state: "Failing" }],
    }).integrations).toEqual([row]);
  });

  it("rejects malformed or unsupported evidence rather than displaying it as a valid report", () => {
    expect(() => parseReport({ ...report, schema_version: 2 })).toThrow();
    expect(() => parseReport({ ...report, integrations: [{ ...row, passed: 2 }] })).toThrow();
    expect(() => parseReport({ ...report, integrations: [{ ...row, run_url: "javascript:alert(1)" }] })).toThrow();
  });

  it("retains conclusive evidence after an incomplete attempt and ages it from the conclusive timestamp", () => {
    expect(getEvidence(row, recent)).toBe("Working");
    expect(getEvidence(row, stale - 1)).toBe("Working");
    expect(getEvidence(row, stale)).toBe("Stale");
    expect(getEvidence({ ...row, state: "Stale" }, recent)).toBe("Stale");
    expect(getEvidence({ ...row, state: "Not tested", conclusive_at: null }, stale)).toBe("Not tested");
  });

  it("keeps version pairs and profiles in rows of their own, with the newest release first", () => {
    const older = { ...row, documentdb_version: "0.117.0", documentdb_release_tag: "v0.117-0" };
    const newer = { ...row, documentdb_version: "1.10.0", documentdb_release_tag: "v1.10-0" };
    const otherProfile = { ...row, profile: "node24-linux-x64-sync" };
    const otherClient = { ...row, upstream_version: "7.10.0" };
    const results = [older, row, newer, otherProfile, otherClient];
    expect(releasesOf(results).map(({ tag }) => tag)).toEqual(["v1.10-0", "v1.2-0", "v0.117-0"]);
    const rows = toRows(results);
    expect(rows.map(({ version, results: cells }) => [version, cells.size])).toEqual([["7.10.0", 1], ["7.7.0", 3], ["7.7.0", 1]]);
    expect(rows[1].name).toBe("Node.js driver");
    expect(rows[1].results.get("0.117.0")).toBe(older);
  });

  it("finds drivers, versions and tests with one search", () => {
    const tests = ["test_create_indexes", "test_drop_index", "test_insert_one"];
    const node = { ...row, scenarios: tests };
    const python = { ...row, integration: "pymongo", integration_label: "pymongo", profile: "python312-linux-x64-sync", repository: "https://github.com/mongodb/mongo-python-driver", scenarios: ["test_insert_one"] };
    const find = (query: string) => searchResults([node, python], query).map(({ result, tests: found }) => [result.integration, [...found]]);
    expect(find("")).toEqual([["nodejs", []], ["pymongo", []]]);
    expect(find("NODE-MONGODB-NATIVE   ASYNC")).toEqual([["nodejs", []]]);
    expect(find("python 3.12")).toEqual([["pymongo", []]]);
    expect(find("index")).toEqual([["nodejs", ["test_create_indexes", "test_drop_index"]]]);
    expect(find("pymongo insert")).toEqual([["pymongo", ["test_insert_one"]]]);
    expect(find("transactions")).toEqual([]);
  });

  it("does not describe a run that stopped early as failing drivers", () => {
    const run_url = "https://github.com/documentdb/documentdb-playground/actions/runs/1";
    const run = (...rows: Partial<Result>[]): Report => ({
      preview: false,
      latest_workflow: { conclusion: "failure", started_at: "2026-12-25T12:34:34Z", run_url, errors: [] },
      integrations: rows.map((change) => ({ ...row, run_url, latest_attempt_state: "Working", ...change })),
    });
    expect(describeRun(run({}, {}))).toBe("All 2 driver and release pairs passed.");
    expect(describeRun(run({}, { latest_attempt_state: "Not tested" })))
      .toBe("1 of 2 driver and release pairs passed. 1 did not finish, so its result is from an earlier run.");
    expect(describeRun(run({}, { latest_attempt_state: "Not tested", conclusive_at: null })))
      .toBe("1 of 2 driver and release pairs passed. 1 did not finish.");
    expect(describeRun(run({}, { latest_attempt_state: "Failing" })))
      .toBe("1 of 2 driver and release pairs passed. 1 had a failing test.");
    expect(describeRun(run({ run_url: null }))).toBe("It published no new results.");
    expect(describeRun({ ...run(), latest_workflow: null })).toBeNull();
  });

  it("puts test names and profiles in words, and never loses an unknown one", () => {
    const names = ["test_bson_round_trip", "test_find_one_and_update", "test_something_new", "test_find_one", "test_schema_indexes"];
    const groups = groupTests(names);
    expect(groups.flatMap(({ tests }) => tests).sort()).toEqual([...names].sort());
    expect(groups.find(({ title }) => title === "Writing")?.tests).toEqual(["test_find_one_and_update"]);
    expect(testLabel("test_bson_round_trip")).toBe("BSON round trip");
    expect(runtimeOf("python312-linux-x64-sync")).toBe("Python 3.12");
    expect(runtimeOf("java21-linux-x64-spring-data")).toBe("Java 21");
    expect(runtimeOf("ruby-custom")).toBe("ruby-custom");
  });
});
