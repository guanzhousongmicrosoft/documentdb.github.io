import { useCallback, useEffect, useState } from "react";
import { loadSearchIndex } from "../../lib/search/client";
import type { PreparedIndex } from "../../lib/search/score";

export type IndexState =
  | { status: "loading" | "failed"; index: null }
  | { status: "ready"; index: PreparedIndex };

/** Starts loading the index as soon as `wanted` is true */
export function useSearchIndex(wanted = true): IndexState & { retry: () => void } {
  const [state, setState] = useState<IndexState>({ status: "loading", index: null });
  const load = useCallback(() => {
    loadSearchIndex().then(
      (index) => setState({ status: "ready", index }),
      () => setState({ status: "failed", index: null }),
    );
  }, []);

  useEffect(() => {
    if (wanted) load();
  }, [wanted, load]);

  const retry = () => {
    setState({ status: "loading", index: null });
    load();
  };
  return { ...state, retry };
}
