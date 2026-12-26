"use client";

import type { SearchResults } from "../../lib/search/score";
import SearchBox from "./SearchBox";

/** A large search field for a page. Results drop down below it as the visitor types. */
export default function SearchField({ placeholder, onResults }: { placeholder?: string; onResults?: (results: SearchResults | null) => void }) {
  return <SearchBox placeholder={placeholder} onResults={onResults} />;
}
