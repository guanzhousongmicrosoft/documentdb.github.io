"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./oneDocument.module.css";
import { fields, lines, pieceOf, type Field, type Token } from "./oneDocumentData";
import { createFlight, type Form } from "./oneDocumentFlight";
import OneDocumentTables from "./oneDocumentTables";

const FORMS: { form: Form; label: string; count: string; cost: string }[] = [
  { form: "tables", label: "As tables", count: "Five tables.", cost: "Reading one store back takes four joins." },
  { form: "document", label: "As one document", count: "One document.", cost: "Reading one store back takes one lookup." },
];

// Long enough to take in the five tables before they come together
const HOLD = 1100;

const NEXT = ["ArrowDown", "ArrowRight"];
const PREVIOUS = ["ArrowUp", "ArrowLeft"];

// On a narrow phone a long value may start on a line of its own
const isLong = (token: Token) => token.type === "field" && token.field.parts.join(" ").length > 20;

const isOnPath = (path: string, selected?: Field) =>
  selected !== undefined && (selected.path === path || selected.path.startsWith(`${path}.`));

function Value({ field, selected, checked, tabStop }: { field: Field; selected?: Field; checked: boolean; tabStop: boolean }) {
  const { place, path, quoted, parts } = field;
  const quote = quoted && <span className={styles.still}>&quot;</span>;
  return (
    <span
      role="radio"
      aria-checked={checked}
      aria-label={`${path}: ${parts.join(" ")}`}
      tabIndex={tabStop ? 0 : -1}
      data-place={place}
      data-lit={selected?.path === path || undefined}
      className={`${styles.value} ${quoted ? "tok-string" : "tok-number"}`}
    >
      {parts.map((part, index) => (
        <span key={part}>
          {index > 0 && " "}
          <span className={styles.group}>
            {index === 0 && quote}
            <span className={styles.piece} data-piece={pieceOf(place, index)}>{part}</span>
            {index === parts.length - 1 && quote}
          </span>
        </span>
      ))}
    </span>
  );
}

type OneDocumentProps = {
  /** Between the sections of an article: one column, under a heading one level down */
  inArticle?: boolean;
};

export default function OneDocument({ inArticle = false }: OneDocumentProps) {
  const Heading = inArticle ? "h3" : "h2";
  const figure = useRef<HTMLElement>(null);
  const flight = useRef<ReturnType<typeof createFlight>>(null);
  const chosen = useRef(false);
  const [form, setForm] = useState<Form>("document");
  const [pointed, setPointed] = useState<string>();
  const [picked, setPicked] = useState<string>();

  const selected = fields.find(({ place }) => place === (pointed ?? picked));
  const tabStop = picked ?? fields[0].place;

  function show(next: Form) {
    setForm(next);
    setPicked(undefined);
    setPointed(undefined);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) flight.current?.go(next);
  }

  useEffect(() => {
    const element = figure.current;
    if (!element) return;
    const moves = createFlight(element);
    flight.current = moves;
    let width = element.offsetWidth;
    const resize = new ResizeObserver(() => {
      if (element.offsetWidth !== width) moves.settle();
      width = element.offsetWidth;
    });
    resize.observe(element);
    return () => {
      resize.disconnect();
      moves.settle();
    };
  }, []);

  // Without JavaScript the document shows. With it, the figure turns to the
  // tables while it is still off screen and plays once when it comes into view.
  useEffect(() => {
    const element = figure.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ready = false;
    let hold = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (chosen.current || (!ready && entry.isIntersecting)) {
        observer.disconnect();
        return;
      }
      if (!ready) {
        ready = true;
        setForm("tables");
        return;
      }
      const wellInView = entry.intersectionRatio > 0.75
        || entry.intersectionRect.height > 0.65 * (entry.rootBounds?.height ?? window.innerHeight);
      if (!wellInView) {
        clearTimeout(hold);
        hold = 0;
      } else if (!hold) {
        hold = window.setTimeout(() => {
          observer.disconnect();
          if (!chosen.current) show("document");
        }, HOLD);
      }
    }, { threshold: Array.from({ length: 21 }, (_, index) => index / 20) });
    observer.observe(element);
    return () => {
      clearTimeout(hold);
      observer.disconnect();
    };
  }, []);

  function choose(next: Form) {
    chosen.current = true;
    if (next !== form) show(next);
  }

  const placeUnder = (target: EventTarget) =>
    (target instanceof Element ? target.closest<HTMLElement>("[data-place]")?.dataset.place : undefined);

  function handlePointer(event: PointerEvent) {
    // Values pass under a resting pointer while they travel
    if (figure.current && "moving" in figure.current.dataset) return;
    const place = placeUnder(event.target);
    if (event.pointerType === "mouse" && place) setPointed(place);
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      setPicked(undefined);
      return;
    }
    const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
    const index = radios.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    let next: number;
    if (NEXT.includes(event.key)) next = (index + 1) % radios.length;
    else if (PREVIOUS.includes(event.key)) next = (index - 1 + radios.length) % radios.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = radios.length - 1;
    else if (event.key === " ") next = index;
    else return;
    event.preventDefault();
    setPointed(undefined);
    setPicked(radios[next].dataset.place);
    radios[next].focus();
  }

  function renderToken(token: Token, index: number) {
    if (token.type === "mark") return <span key={index} className={`${styles.still} tok-mark`}>{token.text}</span>;
    if (token.type === "key") {
      return (
        <span
          key={index}
          className={`${styles.still} ${styles.key} tok-key`}
          data-lit={isOnPath(token.path, selected) || undefined}
          data-place={fields.some(({ place }) => place === token.place) ? token.place : undefined}
        >
          {token.name}
        </span>
      );
    }
    const { field } = token;
    return (
      <span key={index}>
        {isLong(token) && <wbr />}
        <Value field={field} selected={selected} checked={picked === field.place} tabStop={tabStop === field.place} />
      </span>
    );
  }

  return (
    <div className={`${styles.layout} ${inArticle ? "" : styles.beside}`}>
      <div className={styles.intro}>
        <Heading className={inArticle ? "t-heading" : "t-title"}>One store is one document</Heading>
        <p className={inArticle ? "mt-3 text-pretty text-ink-2" : "t-lead mt-6"}>
          In tables, one store is spread over five of them and tied together with keys. In a document
          database it stays whole. You read it, change it and send it to your app in one piece, and
          the next store can have different fields.
        </p>
        <div className="segments mt-8 max-[11rem]:flex-wrap" role="group" aria-label="Show the store">
          {FORMS.map((option) => (
            <button
              key={option.form}
              type="button"
              className="segment pointer-coarse:min-h-11"
              aria-pressed={form === option.form}
              onClick={() => choose(option.form)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <figure ref={figure} className={styles.figure}>
        <div className={styles.stage}>
          <OneDocumentTables hidden={form !== "tables"} />
          <div
            className={`${styles.form} ${styles.document} code`}
            data-form="document"
            role="radiogroup"
            aria-label="The store as one document. Choose a value to see its path in a query."
            inert={form !== "document"}
            aria-hidden={form !== "document"}
            onPointerOver={handlePointer}
            onPointerLeave={() => setPointed(undefined)}
            onClick={(event) => setPicked(placeUnder(event.target))}
            onFocus={(event) => setPicked(placeUnder(event.target))}
            onKeyDown={handleKeys}
          >
            {lines.map(({ depth, groups }, row) => (
              <div key={row} className={styles.line} style={{ "--depth": depth } as CSSProperties}>
                {groups.map((group, index) => (
                  <span key={index}>
                    {index > 0 && " "}
                    <span className={group.some(isLong) ? undefined : styles.group}>
                      {group.map(renderToken)}
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <figcaption className={styles.foot}>
          <span className={styles.captions}>
            {FORMS.map((option) => (
              <span key={option.form} className={styles.caption} data-off={form !== option.form || undefined} aria-hidden={form !== option.form}>
                <strong className="font-semibold text-ink">{option.count}</strong> {option.cost}
              </span>
            ))}
          </span>
          <span className={styles.path} data-off={form !== "document" || undefined} aria-hidden={form !== "document"}>
            {selected ? (
              <>
                Path in a query: <code className="font-mono text-accent">
                  {selected.path.split(".").map((step, index) => (
                    <span key={step}>{index > 0 && <>.<wbr /></>}{step}</span>
                  ))}
                </code>
              </>
            ) : "Choose a value to see its path in a query."}
          </span>
        </figcaption>
      </figure>
    </div>
  );
}
