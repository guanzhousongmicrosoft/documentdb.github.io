import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import type { ShapeName } from "../../lib/film/shapes";
import { withBasePath } from "../../services/sitePath";
import FilmCanvas from "./FilmCanvas";
import ScrollGuide from "./ScrollGuide";

/** Shapes that have a picture in public/images/film */
type Still = "database" | "vectors" | "cluster" | "version";

/** The film and its first part. The shape comes together when the page opens, and can be turned by hand. */
export default function Opening({ shapes, screens = 1.15, children }: { shapes: [Still, ...ShapeName[]]; screens?: number; children: ReactNode }) {
  return (
    <>
      <FilmCanvas />
      <ScrollGuide />
      <section data-shapes={shapes.join(" ")} data-side="left" className="film-beat film-opening" style={{ "--screens": screens } as CSSProperties}>
        <div className="film-pin">
          {/* Only for browsers without scripts or 3D */}
          <Image src={withBasePath(`/images/film/${shapes[0]}.webp`)} alt="" width={1100} height={960} loading="lazy" unoptimized className="film-still" />
          <div data-turn className="film-turn" />
          <div data-caption className="wrap film-words">{children}</div>
        </div>
      </section>
    </>
  );
}
