"use client";

import { useId, useState } from "react";
import type { AskedReport } from "../../lib/move/askServer";
import { copyTime, size } from "../../lib/move/sizes";
import { Mark } from "../compatibility/StateMark";
import { useMove } from "./Stage";

const shown = 8;
const count = (value: number) => value.toLocaleString("en-US");

/** The databases of the visitor's server. The chosen one fills the commands of the next step. */
export default function Databases({ databases, obstacles }: Pick<AskedReport, "databases" | "obstacles">) {
  const { database: chosen, setDatabase } = useMove();
  const [all, setAll] = useState(false);
  const name = useId();
  if (databases.length === 0) return null;
  const total = databases.reduce((sum, { bytes }) => sum + bytes, 0);

  return (
    <fieldset className="mt-10">
      <legend className="t-subheading">Which database moves first?</legend>
      <div className="mt-3 border-b border-rule">
        {(all ? databases : databases.slice(0, shown)).map((database) => {
          const refused = new Set(obstacles.filter((one) => one.database === database.name).map(({ collection }) => collection)).size;
          const [state, words] = database.unlisted ? [undefined, "Your account cannot list its collections"] as const
            : refused === 0 ? ["works", "Copies as it is"] as const
              : ["setting", refused === 1 ? "One collection needs a hand" : `${refused} collections need a hand`] as const;
          return (
            <label key={database.name} className="grid min-h-11 cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)] items-baseline gap-x-3 border-t border-rule py-3 hover:bg-sunken">
              <input type="radio" name={name} className="translate-y-0.5 accent-[var(--accent)]" checked={chosen === database.name} onChange={() => setDatabase(database.name)} />
              <span className="flex flex-wrap items-baseline gap-x-6 gap-y-0.5">
                <span className="min-w-[10rem] flex-1 [overflow-wrap:anywhere]">
                  <span className="font-mono text-[0.94em] font-semibold">{database.name}</span>
                  {!database.unsized && (
                    <span className="ml-3 text-[0.9375rem] text-ink-2">
                      {[`${count(database.documents)} ${database.documents === 1 ? "document" : "documents"}`, size(database.bytes), copyTime(database.bytes)].filter(Boolean).join(", ")}
                    </span>
                  )}
                </span>
                <span className="flex basis-full items-baseline gap-x-2 text-[0.9375rem] text-ink-2 sm:basis-auto">
                  <Mark state={state} className="h-3.5 w-3.5 translate-y-0.5" />{words}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {databases.length > 1 && total >= 1e9 && (
        <p className="mt-3 max-w-[62ch] text-[0.9375rem] text-ink-2">
          Together {size(total)}, {copyTime(total)} for the copy. Your app stops for that long. If it cannot, move one database
          at a time, the smallest first.
        </p>
      )}
      {!all && databases.length > shown && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 min-h-11 font-semibold text-accent hover:underline">
          Show {databases.length - shown} more
        </button>
      )}
    </fieldset>
  );
}
