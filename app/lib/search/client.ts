import { withBasePath } from "../../services/sitePath";
import { prepareIndex, type PreparedIndex } from "./score";
import type { SearchPage } from "./types";

let pending: Promise<PreparedIndex> | null = null;

/** Fetches the index once per visit. A failed attempt is forgotten, so the next call tries again. */
export function loadSearchIndex(): Promise<PreparedIndex> {
  pending ??= fetch(withBasePath("/search-index.json"))
    .then((response) => {
      if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
      return response.json() as Promise<SearchPage[]>;
    })
    .then(prepareIndex)
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

export const searchUrl = (query: string) => `/search/${query ? `?q=${encodeURIComponent(query)}` : ""}`;
