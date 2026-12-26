import { withBasePath } from "../../services/sitePath";
import { prepareAnswers, type AnswerFile, type PreparedAnswers } from "./answers";
import { prepareIndex, type PreparedIndex } from "./score";
import type { SearchPage } from "./types";

export type SearchData = { index: PreparedIndex; answers: PreparedAnswers };

let pending: Promise<SearchData> | null = null;

async function load<T>(file: string): Promise<T> {
  const response = await fetch(withBasePath(file));
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

let answers: Promise<AnswerFile> | null = null;

/** The names that were tried on a real DocumentDB, and the errors that people meet */
export function loadAnswers(): Promise<AnswerFile> {
  answers ??= load<AnswerFile>("/search-answers.json").catch((error: unknown) => {
    answers = null;
    throw error;
  });
  return answers;
}

/** Fetches the index and the answers once per visit. A failed attempt is forgotten, so the next call tries again. */
export function loadSearch(): Promise<SearchData> {
  pending ??= Promise.all([
    load<SearchPage[]>("/search-index.json"),
    // Finding pages still works without the answers
    loadAnswers().catch((): AnswerFile => ({ version: "", names: [], errors: [] })),
  ])
    .then(([pages, file]) => ({ index: prepareIndex(pages), answers: prepareAnswers(file) }))
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

export const searchUrl = (query: string) => `/search/${query ? `?q=${encodeURIComponent(query)}` : ""}`;
