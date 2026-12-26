import { useCallback, useEffect, useState } from "react";
import { loadSearch, type SearchData } from "../../lib/search/client";

type State =
  | { status: "loading" | "failed"; data: null }
  | { status: "ready"; data: SearchData };

/** Loads what search needs, once for the whole visit */
export function useSearchData(): State & { retry: () => void } {
  const [state, setState] = useState<State>({ status: "loading", data: null });
  const load = useCallback(() => {
    loadSearch().then(
      (data) => setState({ status: "ready", data }),
      () => setState({ status: "failed", data: null }),
    );
  }, []);

  useEffect(load, [load]);

  const retry = () => {
    setState({ status: "loading", data: null });
    load();
  };
  return { ...state, retry };
}
