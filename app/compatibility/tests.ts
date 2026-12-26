/** Test names from the report, in words, and grouped by what they exercise */
const words: Record<string, string> = { bson: "BSON", id: "ID" };

const labels: Record<string, string> = {
  test_find_filter_projection_sort_limit: "Filter, projection, sort and limit",
};

export function testLabel(name: string): string {
  if (labels[name]) return labels[name];
  const text = name.replace(/^test_/, "").split("_").map((word) => words[word] ?? word).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const areas: { title: string; pattern: RegExp }[] = [
  { title: "Connecting", pattern: /ping|auth/ },
  { title: "Aggregation and indexes", pattern: /aggregat|index|duplicate/ },
  { title: "Types and validation", pattern: /bson|validation/ },
  { title: "Writing", pattern: /insert|create|save|update|delete/ },
  { title: "Reading", pattern: /find|cursor|count/ },
];
const order = ["Connecting", "Reading", "Writing", "Aggregation and indexes", "Types and validation", "Other"];

const areaOf = (name: string) => areas.find(({ pattern }) => pattern.test(name))?.title ?? "Other";

/** The tests of one result by area. The dots of a result follow the same order. */
export function groupTests(names: string[]): { title: string; tests: string[] }[] {
  return order
    .map((title) => ({ title, tests: names.filter((name) => areaOf(name) === title) }))
    .filter(({ tests }) => tests.length > 0);
}
