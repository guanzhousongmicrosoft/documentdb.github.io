import type { Sample } from "../../types/Sample";

export type Option = { id: string; label: string };
export type Entry = {
  sample: Sample;
  name: string;
  shows: Option[];
  builtWith: string[];
};
export type Choice = { shows: string; language: string };

/** What a sample demonstrates, in the order of the filter, with the tags that say so */
const topics: { label: string; tags: string[] }[] = [
  { label: "Vector search", tags: ["Vector Search", "Semantic Search", "Embeddings"] },
  { label: "AI agents", tags: ["AI Agent", "Multi-Agent", "MCP", "AI Memory", "RAG"] },
  { label: "Local models", tags: ["Ollama"] },
  { label: "REST API", tags: ["REST API"] },
  { label: "Full-text search", tags: ["Full-Text Search", "Text Index"] },
  { label: "Aggregation", tags: ["Aggregation"] },
  { label: "Live updates", tags: ["WebSocket"] },
  { label: "Replication", tags: ["Replication", "Hybrid Cloud"] },
];

/** Tags that are true of every sample, or that its name and sentence already say */
const silent = new Set(["DocumentDB OSS", "Open Source", "Full Stack", "Fraud Detection", "Clinical NLP", "PDF"]);

export const slug = (text: string) =>
  text.toLowerCase().replace(/#/g, "-sharp").replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function describe(sample: Sample): Entry {
  const known = new Set(topics.flatMap(({ tags }) => tags));
  return {
    sample,
    name: sample.title.split(": ")[0],
    shows: topics
      .filter(({ tags }) => tags.some((tag) => sample.tags.includes(tag)))
      .map(({ label }) => ({ id: slug(label), label })),
    // Ollama is a topic and also a thing to install, so it is named in both places
    builtWith: [
      sample.language,
      ...sample.tags.filter((tag) => tag === "Ollama" || (!known.has(tag) && !silent.has(tag))),
    ],
  };
}

/** "Vector search, AI agents, full-text search" */
export const inSentence = (labels: string[]) => labels.map((label, index) =>
  (index === 0 ? label : label.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()))).join(", ");

export const firstSentence = (text: string) => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

const fits = (entry: Entry, { shows, language }: Choice) =>
  (!shows || entry.shows.some(({ id }) => id === shows)) && (!language || slug(entry.sample.language) === language);

export const choose = (entries: Entry[], choice: Choice) => entries.filter((entry) => fits(entry, choice));

export type CountedOption = Option & { count: number };

/** Every option that some sample has, with how many it would leave under the other filter */
export function optionsOf(entries: Entry[], choice: Choice): { shows: CountedOption[]; languages: CountedOption[] } {
  const offered = new Set(entries.flatMap(({ shows }) => shows.map(({ id }) => id)));
  const languages = [...new Set(entries.map(({ sample }) => sample.language))].sort();
  return {
    shows: topics
      .map(({ label }) => ({ id: slug(label), label }))
      .filter(({ id }) => offered.has(id))
      .map((option) => ({ ...option, count: choose(entries, { ...choice, shows: option.id }).length })),
    languages: languages.map((label) => ({
      id: slug(label), label, count: choose(entries, { ...choice, language: slug(label) }).length,
    })),
  };
}
