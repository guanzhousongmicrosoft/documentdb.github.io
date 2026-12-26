"use client";

import type { ReactNode } from "react";
import Icon from "../Icon";
import { useCopy } from "./useCopy";

type Props = {
  /** The file that holds the lines, or another name for the place */
  title: string;
  before: ReactNode;
  after: ReactNode;
  /** What the button copies */
  text: string;
  button: string;
};

const row = "grid grid-cols-[1.25rem_minmax(0,1fr)] px-4 py-2 sm:px-5";
const code = "whitespace-pre-wrap [overflow-wrap:anywhere]";

/** Lines before and after a change, set like a diff */
export default function CodeChange({ title, before, after, text, button }: Props) {
  const { copied, copy } = useCopy();
  return (
    <div className="overflow-hidden rounded-xl border border-rule bg-raised">
      <p className="border-b border-rule px-4 py-2.5 font-mono text-[0.875rem] text-ink-2 sm:px-5">{title}</p>
      <div className="code py-2 text-[0.875rem] sm:text-[0.9375rem]">
        <div className={`${row} text-ink-2`}>
          <span aria-hidden="true">−</span>
          <span className={code}><span className="sr-only">Before: </span>{before}</span>
        </div>
        <div className={`${row} bg-soft`}>
          <span aria-hidden="true" className="font-semibold text-accent">+</span>
          <span className={code}><span className="sr-only">After: </span>{after}</span>
        </div>
      </div>
      <button type="button" onClick={() => copy(text)} className="flex min-h-11 w-full items-center justify-center gap-2 border-t border-rule font-semibold text-accent hover:bg-sunken noscript:hidden">
        <Icon name={copied ? "check" : "copy"} />{copied ? "Copied" : button}
      </button>
    </div>
  );
}
