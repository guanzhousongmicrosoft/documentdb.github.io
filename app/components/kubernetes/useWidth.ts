import { useEffect, useState, type RefObject } from "react";

/** The width of an element in whole pixels, or the guess until it is measured */
export function useWidth(element: RefObject<HTMLElement | null>, guess: number) {
  const [width, setWidth] = useState(guess);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element.current!);
    return () => observer.disconnect();
  }, [element]);
  return width;
}
