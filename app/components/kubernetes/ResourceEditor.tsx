"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  SERVICE_TYPES, SIZES, resourceLines, resourceText, startingSpec, type Spec,
} from "../../lib/kubernetes/cluster";
import Icon from "../Icon";

function Choice<Value extends string | number>({ label, values, value, onChange }: {
  label: string;
  values: Value[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <span role="group" aria-label={label} className="segments my-1 flex-wrap bg-rule/70 dark:bg-paper">
      {values.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`segment min-w-0 [overflow-wrap:anywhere] font-mono font-normal text-[0.875rem]! aria-pressed:font-semibold ${typeof option === "number" ? "min-w-11!" : ""}`}
        >
          {option}
        </button>
      ))}
    </span>
  );
}

/** The DocumentDB resource. The two lines that shape the cluster can be changed in place. */
export default function ResourceEditor({ spec, onChange }: { spec: Spec; onChange: (spec: Spec) => void }) {
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  const code = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const isChanged = (field?: keyof Spec) => field !== undefined && spec[field] !== startingSpec[field];
  const changes = Number(isChanged("instances")) + Number(isChanged("service"));

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(resourceText(spec));
      setFeedback("copied");
      timer.current = setTimeout(() => setFeedback(null), 2000);
    } catch {
      window.getSelection()?.selectAllChildren(code.current!);
      setFeedback("failed");
    }
  }

  function undo() {
    flushSync(() => onChange(startingSpec));
    // The button is gone now, so the keyboard goes on from the first choice it has reset
    code.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  return (
    <div className="rounded-[14px] bg-sunken forced-colors:border">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
        <h2 className="min-w-0 font-mono text-[0.9375rem] font-semibold [overflow-wrap:anywhere]">documentdb.yaml</h2>
        <button type="button" onClick={copy} className="btn-quiet bg-raised min-[14rem]:min-w-28 noscript:hidden">
          <Icon name={feedback === "copied" ? "check" : "copy"} />
          {feedback === "copied" ? "Copied" : "Copy"}
          <span className="sr-only"> documentdb.yaml</span>
        </button>
      </div>
      <div ref={code} className="code px-2 pb-2 pt-3 text-[0.875rem]">
        {resourceLines(spec).map(({ indent, key, value, field }) => (
          <div
            key={key}
            className={`flex flex-wrap items-center rounded-md px-3 leading-[1.75] ${isChanged(field) ? "bg-soft forced-colors:outline" : ""}`}
            style={{ paddingLeft: `calc(${indent * 2}ch + 0.75rem)` }}
          >
            <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span className="tok-key">{key}</span>
              <span className="tok-mark">:</span>
              {" "}
              {value && !field ? <span className={`inline-block ${/^\d+$/.test(value) ? "tok-number" : "tok-string"}`}>{value}</span> : null}
            </span>
            {field === "instances" ? (
              <Choice label={key} values={SIZES} value={spec.instances} onChange={(instances) => onChange({ ...spec, instances })} />
            ) : null}
            {field === "service" ? (
              <Choice label={key} values={SERVICE_TYPES} value={spec.service} onChange={(service) => onChange({ ...spec, service })} />
            ) : null}
          </div>
        ))}
      </div>
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 px-5 pb-2 text-[0.9375rem] text-ink-2">
        <div>
          <p role="status">
          {feedback === "failed"
            ? "Your browser did not allow copying. The text is selected, so you can copy it with the keyboard or the menu."
            : changes ? `${changes} ${changes === 1 ? "line" : "lines"} changed` : "Change a value and the cluster follows."}
          </p>
          {/* Where the drawing is above this panel, a change may happen out of sight */}
          {changes ? <a href="#cluster" className="link inline-flex min-h-11 items-center lg:hidden">See the cluster</a> : null}
        </div>
        {changes ? (
          <button type="button" onClick={undo} className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent hover:underline active:text-accent-press">
            <Icon name="reset" />
            Undo changes
          </button>
        ) : null}
      </div>
    </div>
  );
}
