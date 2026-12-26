"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { highlightPython } from "../../lib/ai/python";
import { answerLines, askStep, choicesFor, modelCommand, runCommand, scriptFile, startStep, storeStep } from "../../lib/ai/script";
import { firstPassword, keepPassword, makePassword, type Terminal } from "../../lib/quickStart";
import CommandSnippet from "../CommandSnippet";
import NavAnchor from "../NavAnchor";
import TelemetryNote from "../TelemetryNote";

const link = (label: string, href: string) => <NavAnchor className="link" link={{ label, href }} />;
const mono = "font-mono text-[0.92em] text-ink [overflow-wrap:anywhere]";

export default function RunIt() {
  const [settings, setSettings] = useState<{ password: string; terminal: Terminal } | null>(null);
  useEffect(() => {
    setSettings({ password: firstPassword(), terminal: /Win/.test(navigator.platform) ? "powershell" : "sh" });
  }, []);

  const choices = choicesFor(settings);
  const store = storeStep(choices);
  const storeTokens = useMemo(() => highlightPython(store), [store]);
  const askTokens = useMemo(() => highlightPython(askStep), []);

  return (
    <ol className="mt-12 space-y-14 lg:mt-16 lg:space-y-20">
      <Step
        title="1. Start DocumentDB"
        text={<>
          <p>
            One command starts it on port 10260. Only this computer can reach it. If it already runs, skip this step and
            put your own user name and password into step 3.
          </p>
          {settings ? (
            <div className="mt-3">
              <p>The password was made in your browser and is not sent anywhere. Step 3 uses the same one.</p>
              <button type="button" className="btn-quiet mt-3 px-3 text-[0.9375rem]" onClick={() => setSettings({ ...settings, password: keepPassword(makePassword()) })}>
                Make another password
              </button>
            </div>
          ) : (
            <p className="mt-3">Put your own user name and password here and in step 3.</p>
          )}
        </>}
      >
        <CommandSnippet command={startStep(choices)} label="the command that starts DocumentDB" />
        <TelemetryNote />
      </Step>
      <Step
        title="2. Get an embedding model"
        text={<p>
          {link("Ollama", "https://ollama.com/download")} runs an open embedding model on your machine, so your text never leaves it.
          Any model works. Size the index in step 3 to its output.
        </p>}
      >
        <CommandSnippet command={modelCommand} label="the commands that install the model and the Python packages" />
      </Step>
      <Step
        title="3. Store text with its embedding"
        text={<p>
          Save this as <code className={mono}>{scriptFile}</code>. It embeds each note, stores it next to its text, and adds
          an HNSW index that compares by cosine similarity. The {link("createIndexes reference", "/docs/reference/commands/indexing/createIndexes/")} lists the options.
        </p>}
      >
        <CommandSnippet command={store} tokens={storeTokens} label="the Python code that stores text with its embedding" />
      </Step>
      <Step
        title="4. Ask a question"
        text={<p>
          Add this to the end of <code className={mono}>{scriptFile}</code>, then run the file. It embeds the question and
          returns the two closest notes with their similarity scores. The {link("$vectorSearch reference", "/docs/reference/operators/aggregation/$vectorsearch/")} has every field.
        </p>}
      >
        <CommandSnippet command={askStep} tokens={askTokens} label="the Python code that asks a question" />
        <div className="mt-6">
          <CommandSnippet command={runCommand} label="the command that runs the script" />
        </div>
        <p className="mt-6">It prints</p>
        <pre className="code mt-2 rounded-xl bg-sunken px-4 py-3.5 text-[0.875rem] whitespace-pre-wrap [overflow-wrap:anywhere] sm:text-[0.9375rem]">
          <samp>
            {answerLines.map((line) => <span key={line} className="block pl-[6ch] -indent-[6ch]">{line}{"\n"}</span>)}
          </samp>
        </pre>
        <p className="mt-3 text-pretty text-ink-2">
          The first note answers the question, although it says PostgreSQL and the question says Postgres. The second is
          only the next closest, and its score shows it.
        </p>
        <p className="mt-6 text-[0.9375rem] leading-normal text-ink-2 text-pretty">
          More detail: the {link("Docker quick start", "/docs/getting-started/docker")} and
          the {link("Python setup", "/docs/getting-started/python-setup")}. The certificate check is off
          in <code className={mono}>tlsAllowInvalidCertificates</code> because the container signs its own. Do that only on your own computer.
        </p>
      </Step>
    </ol>
  );
}

function Step({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <li className="grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,21.5rem)_minmax(0,1fr)] xl:gap-x-16">
      <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <h3 className="t-heading">{title}</h3>
        <div className="mt-2 text-pretty text-ink-2">{text}</div>
      </div>
      <div className="min-w-0">{children}</div>
    </li>
  );
}
