import { useLayoutEffect, useRef } from "react";

/**
 * For a group of radio buttons that can be used before the page's scripts have started.
 * The browser has moved the selection then, and React has not heard of it. Reports that choice once.
 */
export function useEarlyChoice(initial: string, onFound: (value: string) => void) {
  const group = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    const checked = Array.from(group.current!.querySelectorAll<HTMLInputElement>("input:checked"));
    const early = checked.find(({ value }) => value !== initial);
    if (early) onFound(early.value);
    // Only the first look counts. After it React hears every change.
  }, []);
  return group;
}
