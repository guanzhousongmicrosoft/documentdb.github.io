"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import "./film.css";

/** Comes into place when it is first seen. Without scripts, or with less motion, it is simply there. */
export default function Reveal({ children, delay = 0, className = "", cover }: { children: ReactNode; delay?: number; className?: string; cover?: "center" }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = element.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      target.dataset.seen = "";
      observer.disconnect();
    }, { rootMargin: "0px 0px -12% 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return <div ref={element} data-cover={cover} className={`reveal ${className}`} style={{ "--delay": `${delay}ms` } as CSSProperties}>{children}</div>;
}
