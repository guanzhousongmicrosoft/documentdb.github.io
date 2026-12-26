"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Answer } from "../../lib/docs/examplesRuntime";
import Icon from "../Icon";

type Session = typeof import("./ExampleSession");
export type Problem = { message: string; index?: number; text?: string };

type Props = {
  /** The highlighted code */
  html: string;
  /** What the block holds, as in "stores.find example" */
  name: string;
  scrolls: boolean;
  /** Statements that prepare the data. Undefined when the code does not run here. */
  setup?: string;
};

const PADDING = "px-4 pt-4 pb-4 sm:px-5";
const PATIENCE = 250;

/** True once `active` has lasted long enough to be worth a message */
function useLasting(active: boolean) {
  const [lasting, setLasting] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setLasting(true), PATIENCE);
    return () => {
      clearTimeout(timer);
      setLasting(false);
    };
  }, [active]);
  return lasting;
}

function CopyButton({ name, read, say }: { name: string; read: () => string; say: (text: string) => void }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(read());
      setCopied(true);
      say(`Copied the ${name}`);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      say("Copying is blocked here. Select the text instead.");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy the ${name}`}
      title={`Copy the ${name}`}
      className="group absolute top-1 right-1.5 grid size-11 place-items-center rounded-lg text-ink-2 hover:text-ink noscript:hidden print:hidden"
    >
      {/* Covers the end of the first line only, though the button itself is larger */}
      <span className="grid size-7 place-items-center rounded-md bg-sunken group-hover:bg-raised group-active:bg-raised pointer-fine:size-8">
        <Icon name={copied ? "check" : "copy"} className={copied ? "h-5 w-5 text-ok" : "h-5 w-5"} />
      </span>
    </button>
  );
}

/** A block of code. One that runs on the sample data gets a Run button, and its answer in the same frame. */
export default function Example({ html, name, scrolls, setup }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The reader's own version, or null while the original shows */
  const [text, setText] = useState<string | null>(null);
  const [result, setResult] = useState<{ answer: Answer; code: string; run: number } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [said, setSaid] = useState({ text: "", count: 0 });
  const code = useRef<HTMLElement>(null);
  const runButton = useRef<HTMLButtonElement>(null);
  const original = useRef("");
  const id = useId();
  const slow = useLasting(busy);

  const say = (message: string) => setSaid(({ count }) => ({ text: message, count: count + 1 }));
  const read = () => text ?? code.current?.textContent ?? "";

  const run = async (query = read()) => {
    if (busy) return;
    setBusy(true);
    try {
      const loaded = session ?? (await import("./ExampleSession"));
      const data = await loaded.pageData();
      setSession(loaded);
      setFailed(false);
      const answered = loaded.ask(data, id, query, setup ?? "");
      if ("problem" in answered) {
        setProblem(answered.problem);
        say(answered.problem.message);
      } else {
        setProblem(null);
        setResult((last) => ({ answer: answered, code: query, run: (last?.run ?? 0) + 1 }));
        say(answered.outcome.summary);
      }
    } catch {
      setFailed(true);
      say("The sample data did not load.");
    } finally {
      setBusy(false);
    }
  };

  const toggleEditing = () => {
    if (text === null) {
      original.current = read();
      setText(original.current);
      return;
    }
    setText(null);
    setProblem(null);
    if (text !== original.current) run(original.current);
  };

  const onReset = () => {
    setResult(null);
    setProblem(null);
    say("The sample data is back as it was.");
    // The button that was pressed is gone now
    runButton.current?.focus();
  };

  const toggle = text === null ? "Change it" : "Back to the original";
  return (
    <div className="example relative my-6 min-w-0 rounded-[14px] bg-sunken text-ink has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent forced-colors:border [:is(h2,h3,h4)+&]:mt-0">
      {session && text !== null ? (
        <session.Editor
          value={text}
          onChange={setText}
          onRun={() => run()}
          label={`Your version of the ${name}`}
          problemId={`${id}-problem`}
          problem={problem}
          padding={`${PADDING} pr-14 leading-[1.6] sm:pr-14`}
        />
      ) : (
        <pre
          {...(scrolls ? { tabIndex: 0, role: "group", "aria-label": name } : {})}
          className={`code tok-mark m-0 overflow-x-auto rounded-[14px] bg-transparent text-[0.875rem] sm:text-[0.9375rem] print:whitespace-pre-wrap ${PADDING}`}
        >
          {/* The space at the end lets the longest line scroll clear of the button */}
          <code ref={code} className="inline-block min-w-full pr-12 text-[length:inherit]" dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      )}
      <CopyButton name={name} read={read} say={say} />

      {setup !== undefined && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-4 sm:px-5 noscript:hidden print:hidden">
          <button
            ref={runButton}
            type="button"
            onClick={() => run()}
            aria-label={failed ? undefined : `Run the ${name}`}
            aria-disabled={busy}
            className="btn-quiet min-w-20 bg-raised pointer-fine:min-h-10 pointer-fine:py-1.5"
          >
            {failed ? "Try again" : "Run"}
          </button>
          {session && (
            <>
              <button type="button" onClick={toggleEditing} aria-label={`${toggle}: ${name}`} className={session.QUIET}>
                {toggle}
              </button>
              <session.ResetButton onReset={onReset} />
              {text !== null && <session.Shortcut />}
            </>
          )}
          {slow && <p className="m-0 text-[0.9375rem] text-ink-2">Loading the sample data…</p>}
          {failed && !busy && (
            <p className="m-0 text-[0.9375rem] text-danger">The sample data did not load. Check your connection.</p>
          )}
        </div>
      )}

      <p role="status" className="sr-only">
        {/* A new key each time, so that the same words twice are announced twice */}
        <span key={said.count}>{said.text}</span>
      </p>

      {session && problem && <session.Message id={`${id}-problem`} problem={problem} />}
      {session && result && !problem && (
        <session.Result key={result.run} answer={result.answer} code={result.code} run={result.run} />
      )}
    </div>
  );
}
