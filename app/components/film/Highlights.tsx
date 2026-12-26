"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const STAY = 7000;

type Highlight = { title: string; text: string; picture: ReactNode; link: ReactNode };

/** The gallery: one card at a time, which moves on by itself until somebody takes over */
export default function Highlights({ items }: { items: Highlight[] }) {
  const strip = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState(false);
  const wish = useRef(true);

  const go = (index: number) => {
    const list = strip.current!;
    const card = list.children[index] as HTMLElement;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2, behavior: calm ? "instant" : "smooth" });
  };

  useEffect(() => {
    const list = strip.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) wish.current = false;
    const inView = new IntersectionObserver(([entry]) => {
      setSeen(entry.isIntersecting);
      setPlaying(entry.isIntersecting && wish.current);
    }, { threshold: 0.45 });
    inView.observe(list);
    let frame = 0;
    const settle = () => {
      frame = 0;
      const middle = list.scrollLeft + list.clientWidth / 2;
      const far = Array.from(list.children as HTMLCollectionOf<HTMLElement>, (card) => Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle));
      setCurrent(far.indexOf(Math.min(...far)));
    };
    const request = () => { frame ||= requestAnimationFrame(settle); };
    list.addEventListener("scroll", request, { passive: true });
    return () => {
      inView.disconnect();
      cancelAnimationFrame(frame);
      list.removeEventListener("scroll", request);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (current < items.length - 1) go(current + 1);
      else {
        wish.current = false;
        setPlaying(false);
      }
    }, STAY);
    return () => clearTimeout(timer);
  }, [playing, current, items.length]);

  const stop = () => {
    wish.current = false;
    setPlaying(false);
  };

  return (
    <div className="highlights">
      <ul ref={strip} tabIndex={0} aria-label="What's new in 1.0" onPointerDown={stop} onKeyDown={stop} onWheel={(event) => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) stop(); }}>
        {items.map(({ title, text, picture, link }, i) => (
          <li key={title} data-active={(seen && i === current) || undefined}>
            <div className="highlight-words">
              <p><strong>{title}</strong> {text}</p>
              <p className="mt-4">{link}</p>
            </div>
            <div className="highlight-picture" aria-hidden="true">{picture}</div>
          </li>
        ))}
      </ul>
      <div className="highlight-controls no-print">
        <div className="highlight-dots">
          {items.map(({ title }, i) => (
            <button key={title} type="button" aria-label={title} aria-current={i === current || undefined} onClick={() => { stop(); go(i); }}>
              <span><i key={`${current}-${playing}`} data-run={(playing && i === current) || undefined} style={{ "--stay": `${STAY}ms` } as CSSProperties} /></span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="highlight-play"
          aria-label={playing ? "Pause the gallery" : "Play the gallery"}
          onClick={() => {
            if (playing) return stop();
            wish.current = true;
            if (current === items.length - 1) go(0);
            setPlaying(true);
          }}
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d={playing ? "M6 4h2.800v12H6zM11.200 4H14v12h-2.800z" : "M6.500 3.800v12.400L16 10z"} /></svg>
        </button>
      </div>
    </div>
  );
}
