"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { withBasePath } from "../../services/sitePath";
import { startCommand, staticChoices } from "../../lib/quickStart";

const command = startCommand(staticChoices).text;
const keys = [14, 14, 13, 12];

/** A laptop that opens as the page scrolls. Its screen grows until the command fills the view. */
export default function Laptop({ children }: { children: React.ReactNode }) {
  const section = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(command.length);
  const done = typed >= command.length;

  useEffect(() => {
    const target = section.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let [start, height] = [0, 0];
    // Measured when sizes change, so that scrolling itself never waits for the layout
    const measure = () => {
      start = target.getBoundingClientRect().top + scrollY;
      height = target.offsetHeight;
      request();
    };
    const update = () => {
      frame = 0;
      const top = start - scrollY;
      if (top > innerHeight || top + height < 0) return;
      const progress = Math.min(1, Math.max(0, -top / (height - innerHeight)));
      target.style.setProperty("--p", progress.toFixed(4));
      setTyped(Math.round(Math.min(1, Math.max(0, (progress - 0.42) / 0.4)) * command.length));
    };
    const request = () => { frame ||= requestAnimationFrame(update); };
    const sizes = new ResizeObserver(measure);
    sizes.observe(document.body);
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", request);
      sizes.disconnect();
      removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div ref={section} data-stops="0 0.9" className="laptop-run">
      <div className="laptop-pin">
        <div className="laptop-title">{children}</div>
        <div className="laptop" aria-hidden="true">
          <div className="laptop-lid">
            <div className="laptop-back"><Image src={withBasePath("/images/documentdb-logo-128.png")} alt="" width={128} height={128} unoptimized /></div>
            <div className="laptop-screen">
              <div className="laptop-bar"><i /><i /><i /><span>Terminal</span></div>
              <pre>
                <span className="text-[#66acff]">~ %</span> {command.slice(0, typed)}
                <b data-done={done || undefined} />
                {done && <span className="laptop-answer">{"\n\n"}<span className="text-[#66acff]">~ %</span>{" docker ps --format '{{.Names}}  {{.Ports}}'\ndocumentdb  127.0.0.1:10260->10260/tcp"}</span>}
              </pre>
            </div>
          </div>
          <div className="laptop-deck">
            <div className="laptop-keys">
              {keys.map((count, row) => <div key={row}>{Array.from({ length: count }, (_, i) => <i key={i} />)}</div>)}
              <div><i /><i /><i /><i /><i data-space /><i /><i /><i /><i /></div>
            </div>
            <div className="laptop-pad" />
            <div className="laptop-edge" />
          </div>
        </div>
      </div>
    </div>
  );
}
