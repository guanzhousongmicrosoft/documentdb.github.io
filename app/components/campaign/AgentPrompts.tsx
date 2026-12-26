"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import NavAnchor from "../NavAnchor";
import { galleryRevision, samplePrompts, SAMPLES_GALLERY_URL } from "./promptContent";

/** One prompt at a time, with the one button that matters: it copies the text for a coding agent */
export default function AgentPrompts() {
  const [selected, setSelected] = useState<(typeof samplePrompts)[number]>(samplePrompts[0]);
  const [feedback, setFeedback] = useState<{ id: string; error: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const text = useRef<HTMLPreElement>(null);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);

  const current = feedback?.id === selected.id ? feedback : null;
  const copied = current !== null && !current.error;

  async function copy() {
    clearTimeout(timeout.current);
    try {
      await navigator.clipboard.writeText(selected.prompt);
      setFeedback({ id: selected.id, error: false });
      timeout.current = setTimeout(() => setFeedback(null), 4000);
    } catch {
      // The text has to show before it can be selected
      setOpen(true);
      setFeedback({ id: selected.id, error: true });
      requestAnimationFrame(() => {
        if (text.current) window.getSelection()?.selectAllChildren(text.current);
      });
    }
  }

  return (
    <div>
      <div role="group" aria-label="Choose an app" className="segments noscript:hidden">
        {samplePrompts.map((sample) => (
          <button key={sample.id} type="button" className="segment" aria-pressed={sample === selected} onClick={() => setSelected(sample)}>
            {sample.label}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <h3 className="t-heading">{selected.title}</h3>
          <p className="mt-2 max-w-[36rem] text-pretty text-ink-2">{selected.description}</p>
          <button
            type="button"
            onClick={copy}
            aria-label={`${copied ? "Copied" : "Copy"} the prompt: ${selected.label}`}
            data-agent-prompt={selected.folder}
            className="btn mt-6 min-w-44 noscript:hidden"
          >
            <Icon name={copied ? "check" : "copy"} />
            {copied ? "Copied" : "Copy prompt"}
          </button>
          <p role="status" className={`mt-3 text-[0.9375rem] text-pretty ${current?.error ? "text-danger" : "text-ink-2"}`}>
            {current?.error
              ? "Your browser did not allow copying. The prompt below is selected, so you can copy it with the keyboard or the menu."
              : copied ? "Now paste it into your coding agent, not into a shell." : "It goes into a coding agent that can run commands on your computer."}
          </p>
        </div>
        <dl className="min-w-0 self-start border-t border-rule">
          {[["You get", selected.expected], ["You need", selected.needs]].map(([term, detail]) => (
            <div key={term} className="flex flex-wrap gap-x-4 border-b border-rule py-3">
              <dt className="w-24 shrink-0 font-semibold">{term}</dt>
              <dd className="min-w-0 flex-[1_1_10rem] text-pretty text-ink-2">{detail}</dd>
            </div>
          ))}
          <div className="flex flex-wrap gap-x-4 border-b border-rule py-3">
            <dt className="w-24 shrink-0 font-semibold">Source</dt>
            <dd className="min-w-0 flex-[1_1_10rem]">
              <NavAnchor
                link={{ label: selected.folder, href: `${SAMPLES_GALLERY_URL}/tree/${galleryRevision}/${selected.folder}` }}
                className="link [overflow-wrap:anywhere]"
              />
            </dd>
          </div>
        </dl>
      </div>

      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group mt-10 border-y border-rule">
        <summary className="flex min-h-12 list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
          Read the whole prompt
          <Icon name="chevron" className="h-4 w-4 group-open:rotate-180" />
        </summary>
        <pre ref={text} className="code max-w-[60rem] pt-2 pb-8 text-[0.875rem] whitespace-pre-wrap [overflow-wrap:anywhere]">{selected.prompt}</pre>
      </details>
    </div>
  );
}
