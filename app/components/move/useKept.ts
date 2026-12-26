import { useCallback, useSyncExternalStore, type SetStateAction } from "react";

const kept = new Map<string, unknown>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Like useState, but all components share the value of a name, and it is still there when the visitor comes back from
 * another page. A reload forgets it. `first` has to be the same object every time.
 */
export function useKept<T>(name: string, first: T) {
  const read = useCallback(() => (kept.has(name) ? kept.get(name) as T : first), [name, first]);
  const value = useSyncExternalStore(subscribe, read, () => first);
  const keep = useCallback((next: SetStateAction<T>) => {
    kept.set(name, typeof next === "function" ? (next as (before: T) => T)(read()) : next);
    for (const listener of listeners) listener();
  }, [name, read]);
  return [value, keep] as const;
}
