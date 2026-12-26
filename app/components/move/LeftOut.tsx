"use client";

import type { CopyPlan } from "../../lib/move/askServer";
import { highlightQuery } from "../../lib/playground/print";
import CommandSnippet from "../CommandSnippet";
import Icon from "../Icon";

/** The collections that the first command leaves out, and how each comes across */
export default function LeftOut({ steps }: Pick<CopyPlan, "steps">) {
  const few = steps.length <= 2;
  return (
    <div className="mt-8">
      <h4 className="t-subheading">
        {steps.length === 1 ? "One collection needs a command of its own" : `${steps.length} collections need a command of their own`}
      </h4>
      <p className="mt-1.5 max-w-[62ch] text-ink-2">
        The command above leaves {steps.length === 1 ? "it" : "them"} out. DocumentDB refuses a part of {steps.length === 1 ? "it" : "each"}, and
        the tools stop there.
      </p>
      <div className="mt-4 border-b border-rule">
        {steps.map(({ collection, notes, copy, then }) => (
          <div key={collection} className="border-t border-rule py-4">
            <p className="font-mono text-[0.94em] font-semibold [overflow-wrap:anywhere]">{collection}</p>
            {notes.map((note) => <p key={note} className="mt-1 max-w-[62ch] text-pretty">{note}</p>)}
            {(copy || then) && (
              <details open={few} className="group mt-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-accent [&::-webkit-details-marker]:hidden">
                  <Icon name="chevron" className="-ml-1 size-5 -rotate-90 transition-transform duration-150 group-open:rotate-0 motion-reduce:transition-none" />
                  Commands
                </summary>
                <div className="mt-1 space-y-4">
                  {copy && <CommandSnippet command={copy} label={`the command that copies ${collection}`} />}
                  {then && (
                    <div>
                      <p className="mb-2">{copy ? "After that, in" : "In"} <span className="font-mono text-[0.94em]">mongosh</span>, opened with the address of step 3:</p>
                      <CommandSnippet command={then} tokens={highlightQuery(then)} label={`the lines that finish ${collection}`} />
                    </div>
                  )}
                </div>
              </details>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
