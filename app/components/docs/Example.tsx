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

/** Sample documents and printed output longer than this show their first lines only. Commands and queries always show whole. */
const LONGEST = 16;
const FOLDED_NAMES = new Set(["JSON", "output", "text"]);

/** Set on a Run button by the script in DocsPage.tsx, when it was pressed before the page had started */
type EarlyButton = HTMLButtonElement & { early?: boolean };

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
      <span className="grid size-8 place-items-center rounded-md group-hover:bg-raised group-active:bg-raised">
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
  const frame = useRef<HTMLDivElement>(null);
  const [unfolded, setUnfolded] = useState(false);
  const lines = html.split("\n").length;
  const long = lines > LONGEST && FOLDED_NAMES.has(name);
  const folded = long && !unfolded;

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

  // A press that came before this component could hear it still counts
  useEffect(() => {
    const button = runButton.current as EarlyButton | null;
    if (button?.early) button.click();
  }, []);

  const toggleFold = () => {
    setUnfolded(folded);
    // Closing a long block from its end would leave the reader far below it
    if (!folded) requestAnimationFrame(() => frame.current?.scrollIntoView({ block: "nearest" }));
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
    <div ref={frame} className="example relative scroll-mt-20 my-6 min-w-0 rounded-[14px] bg-sunken text-ink has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent forced-colors:border [:is(h2,h3,h4)+&]:mt-0">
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
          className={`code tok-mark m-0 overflow-x-auto rounded-[14px] bg-transparent text-[0.875rem] sm:text-[0.9375rem] print:whitespace-pre-wrap ${PADDING} ${
            folded ? "max-h-[calc(1rem+19.2em)] overflow-y-hidden mask-b-from-[calc(100%-4rem)] print:max-h-none print:mask-none noscript:max-h-none noscript:mask-none" : ""}`}
        >
          {/* The space at the end lets the longest line scroll clear of the button */}
          <code ref={code} className="inline-block min-w-full pr-12 text-[length:inherit] print:block" dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      )}
      {/* Code that runs under the button fades out before it, and does not come back on its other side */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 h-[2.4375rem] w-19 rounded-tr-[14px] bg-sunken mask-l-from-[calc(100%-1.5rem)] noscript:hidden print:hidden"
      />
      <CopyButton name={name} read={read} say={say} />

      {long && (
        <button
          type="button"
          onClick={toggleFold}
          className="mx-4 mb-2 inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-accent decoration-1 underline-offset-4 hover:underline sm:mx-5 noscript:hidden print:hidden"
        >
          {folded ? `Show all ${lines} lines` : "Show fewer lines"}
        </button>
      )}

      {setup !== undefined && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-4 sm:px-5 noscript:hidden print:hidden">
          <button
            ref={runButton}
            type="button"
            data-run=""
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
