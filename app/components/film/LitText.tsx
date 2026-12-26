import type { CSSProperties } from "react";

/** A sentence that lights up word by word as its section passes (--p, set by the film) */
export default function LitText({ children, from = 0.34, to = 0.58 }: { children: string; from?: number; to?: number }) {
  const words = children.split(" ");
  return words.map((word, i) => (
    <span key={i} className="lit" style={{ "--at": (from + ((to - from) * i) / words.length).toFixed(4) } as CSSProperties}>{word}{i < words.length - 1 && " "}</span>
  ));
}
