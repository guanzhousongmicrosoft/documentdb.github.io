import type { CSSProperties, ReactNode } from "react";
import type { ShapeName } from "../../lib/film/shapes";

type BeatProps = {
  /** What the documents build while this part passes, in order */
  shapes: ShapeName[];
  /** Where the words stand. The shape takes the other side. */
  side?: "left" | "right" | "below" | "around";
  /** Height in screens. The words stay for all but the last one. */
  screens?: number;
  id?: string;
  labelledBy?: string;
  children: ReactNode;
};

/** One part of the film: words that stay in place while the shape behind them changes */
export default function Beat({ shapes, side = "left", screens = 1.25, id, labelledBy, children }: BeatProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} data-shapes={shapes.join(" ")} data-side={side} className="film-beat" style={{ "--screens": screens } as CSSProperties}>
      <div className="film-pin">
        <div data-caption className="wrap film-words">{children}</div>
      </div>
    </section>
  );
}
