"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { Answer } from "../../compatibility/answers";
import { readServerAnswer, serverQuestion, serverReport } from "../../lib/move/askServer";
import { filesFromDrop, filesFromInput, scanFiles, type SourceFile } from "../../lib/move/scanCode";
import { highlightQuery } from "../../lib/playground/print";
import { loadAnswers } from "../../lib/search/client";
import type { AnswerFile } from "../../lib/search/answers";
import { findNames } from "../../lib/support/find";
import CommandSnippet from "../CommandSnippet";
import CheckReport from "./CheckReport";
import { useMove, type Report, type Way } from "./Stage";
import { useKept } from "./useKept";

const ways: { id: Way; label: string }[] = [
  { id: "code", label: "Your code" },
  { id: "server", label: "Your database" },
  { id: "query", label: "One query" },
];
const noTexts: Partial<Record<Way, string>> = {};

const failed = "The list of what works did not load. Check your connection and try again.";
/** What went wrong when the text is not the answer of a server */
const notAnswered = (text: string) => (/authenticat|authoriz/i.test(text)
  ? "MongoDB wants to know who you are. Open mongosh with your user name and password, and paste the lines again."
  : "This is not the answer yet. Copy the whole line that MongoDB printed, from the first { to the last }.");
const countOf = (value: number) => value.toLocaleString("en-US");

export default function CheckStep({ children }: { children: ReactNode }) {
  // Until someone chooses, the style sheet decides: a phone has no folder with code
  const { way: chosen, setWay: setChosen, report, setReport, setDatabase } = useMove();
  const [texts, setTexts] = useKept("texts", noTexts);
  const text = (chosen && texts[chosen]) ?? "";
  const [answers, setAnswers] = useState<AnswerFile | null>(null);
  const [progress, setProgress] = useState<{ files: number; matching: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const reading = useRef<AbortController | null>(null);
  const id = useId();

  useEffect(() => {
    if (!chosen) setChosen(matchMedia("(pointer: coarse)").matches ? "query" : "code");
  }, [chosen, setChosen]);

  const check = async (files: AsyncIterable<SourceFile> | Iterable<SourceFile>) => {
    reading.current?.abort();
    const run = new AbortController();
    reading.current = run;
    setProblem("");
    setReport("code", undefined);
    setProgress({ files: 0, matching: 0 });
    try {
      const list = await loadAnswers();
      setAnswers(list);
      const found = await scanFiles(files, list.names as Answer[], {
        signal: run.signal,
        onProgress: setProgress,
      });
      if (run.signal.aborted) return;
      if (found.files === 0) setProblem("There is no source code in this folder. Choose the one that your project is in.");
      else setReport("code", found);
    } catch {
      if (!run.signal.aborted) setProblem(failed);
    }
    if (reading.current === run) setProgress(null);
  };
  const latest = useRef(check);
  useEffect(() => {
    latest.current = check;
  });

  // The whole window takes the folder, so that nobody has to aim
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth -= 1;
      if (depth <= 0) setOver(false);
    };
    const move = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      setChosen("code");
      document.getElementById("check")?.scrollIntoView();
      void latest.current(filesFromDrop(event.dataTransfer!));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", move);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", move);
      window.removeEventListener("drop", drop);
    };
  }, [setChosen]);

  // Pasted text is read while it is typed
  const settled = useDeferredValue(useMemo(() => ({ way: chosen, text }), [chosen, text]));
  const isEmpty = !settled.text.trim();
  const isNoAnswer = settled.way === "server" && !isEmpty && !readServerAnswer(settled.text);
  const wantsList = !isEmpty || report !== undefined;
  useEffect(() => {
    if (wantsList && !answers) loadAnswers().then(setAnswers, () => setProblem(failed));
  }, [wantsList, answers]);
  const pasted = useMemo((): Report | null => {
    if (!answers || isEmpty || isNoAnswer) return null;
    const names = answers.names as Answer[];
    const answer = readServerAnswer(settled.text);
    if (answer) return serverReport(answer, names);
    const uses = findNames(settled.text, names).map(({ name, lines, entries }) =>
      ({ name, entries, total: lines.length, places: lines.map((line) => ({ file: "", line })) }));
    return { from: "code", files: 0, matching: 0, uses };
  }, [answers, settled, isEmpty, isNoAnswer]);
  // A text that was read before the visitor left the page or the tab has its report, and maybe another database chosen
  const read = useRef(texts);
  useEffect(() => {
    const { way, text: now } = settled;
    if (!way || (!pasted && !isEmpty) || (read.current[way] ?? "") === now) return;
    read.current = { ...read.current, [way]: now };
    setReport(way, pasted ?? undefined);
    if (!pasted) return;
    // The largest one is most likely the one to move
    if (pasted.from === "server" && pasted.databases.length > 0) setDatabase(pasted.databases[0].name);
  }, [pasted, settled, isEmpty, setReport, setDatabase]);

  const write = (next: string) => chosen && setTexts((before) => ({ ...before, [chosen]: next }));
  const choose = (way: Way) => {
    setProblem("");
    setChosen(way);
  };
  const clear = () => {
    write("");
    setProblem("");
    if (chosen) setReport(chosen, undefined);
  };
  const askDatabase = () => {
    choose("server");
    document.getElementById("check")?.scrollIntoView();
  };
  const shownIf = (way: Way) => {
    if (chosen) return chosen === way ? "" : "hidden";
    return way === "code" ? "pointer-coarse:hidden" : way === "query" ? "pointer-fine:hidden pointer-none:hidden" : "hidden";
  };

  const field = (label: string, placeholder: string, rows: number) => (
    <textarea
      aria-label={label}
      value={text}
      onChange={(event) => write(event.target.value)}
      placeholder={placeholder}
      rows={rows}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      className="input block resize-y py-3 font-mono text-[1rem] leading-7 lg:text-[0.9375rem]"
    />
  );

  return (
    <div className="mt-7">
      <div className="noscript:hidden">
        <div role="group" aria-label="What to check" className="segments flex w-full max-w-[30rem] max-[19rem]:flex-wrap">
          {ways.map((way) => (
            <button
              key={way.id}
              type="button"
              className={`segment flex-auto sm:flex-1 ${way.id === "code" ? "pointer-coarse:hidden" : ""}`}
              aria-pressed={chosen === way.id}
              onClick={() => choose(way.id)}
            >
              {way.label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <div className={shownIf("code")}>
            {!report && (
              <div className={`grid min-h-[15rem] place-content-center justify-items-center rounded-xl border-2 border-dashed px-6 py-9 text-center transition-colors duration-150 ${over ? "border-accent bg-soft" : "border-control"}`}>
                {progress ? (
                  <>
                    <p role="status" className="t-subheading">Reading {countOf(progress.files)} {progress.files === 1 ? "file" : "files"}</p>
                    <p className="mt-1 text-ink-2">{countOf(progress.matching)} with MongoDB in {progress.matching === 1 ? "it" : "them"}</p>
                    <button type="button" className="btn-quiet mt-5" onClick={() => { reading.current?.abort(); setProgress(null); }}>Stop</button>
                  </>
                ) : (
                  <>
                    <p className="t-heading">{over ? "Let go to check it" : "Drop your project’s folder here"}</p>
                    <button type="button" className="btn mt-5" onClick={() => picker.current?.click()}>Choose the folder</button>
                    <p id={`${id}-note`} className="mt-5 max-w-[26rem] text-[0.9375rem] text-ink-2">
                      Your code stays on this computer. The page reads it here and leaves out dependencies.
                    </p>
                  </>
                )}
                <input
                  ref={picker}
                  type="file"
                  multiple
                  hidden
                  // React has no name for this one
                  {...{ webkitdirectory: "" }}
                  onChange={(event) => {
                    const { files } = event.target;
                    // The list empties with the field
                    if (files?.length) void check(filesFromInput([...files]));
                    event.target.value = "";
                  }}
                />
              </div>
            )}
          </div>

          <div className={shownIf("server")}>
            {!report && (
              <>
                <p className="mb-4 max-w-[62ch]">
                  MongoDB counts every command, stage and operator that its apps use. Paste this into{" "}
                  <span className="font-mono text-[0.94em]">mongosh</span>, connected to your MongoDB. It only reads, and it reads no documents.
                </p>
                <CommandSnippet command={serverQuestion} tokens={highlightQuery(serverQuestion)} label="Question for MongoDB" />
                <p className="mb-2 mt-6 font-semibold">Then paste the answer here</p>
                {field("Answer of your MongoDB", "{\"…", 2)}
                {isNoAnswer && <p role="alert" className="mt-2">{notAnswered(settled.text)}</p>}
              </>
            )}
          </div>

          <div className={shownIf("query")}>
            {field("Query to check", "db.orders.aggregate([ …", 5)}
            <p className="mt-2 text-[0.9375rem] text-ink-2">A query, a pipeline, or the code around it. The text stays in this browser.</p>
          </div>
        </div>
        {problem && <p role="alert" className="mt-4 text-danger">{problem}</p>}
        {!report && (
          <p className="mt-6 max-w-[62ch] pointer-fine:hidden pointer-none:hidden">
            On a computer, you can also drop the folder of your app here. The page then names every operator and command that
            DocumentDB refuses, with the line where it stands.
          </p>
        )}
      </div>

      {report ? (
        <div className="mt-8"><CheckReport report={report} version={answers?.version ?? ""} onClear={clear} onAskDatabase={askDatabase} /></div>
      ) : (
        <div className="mt-12">{children}</div>
      )}
    </div>
  );
}
