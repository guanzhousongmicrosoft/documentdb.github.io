import { useSyncExternalStore } from "react";
import { firstQuestion } from "./questions";

// The playground writes the last query that ran, and the quick start offers it
// again once the visitor has a database of their own.
let current = firstQuestion.query;
const listeners = new Set<() => void>();

export function setLastQuery(query: string) {
  current = query;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLastQuery() {
  return useSyncExternalStore(subscribe, () => current, () => firstQuestion.query);
}
