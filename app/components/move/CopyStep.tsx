"use client";

import { useId, useState } from "react";
import { passwordProblem, startCommand, userProblem } from "../../lib/quickStart";
import Icon from "../Icon";
import { ChoiceFields, databaseTools, link, TerminalChoice } from "../install/dockerSetup";
import CopyDatabase from "./CopyDatabase";
import { useMove } from "./Stage";

export default function CopyStep() {
  const { docker, database, setDatabase, asked } = useMove();
  const { shown, form, snippet } = docker;
  const [open, setOpen] = useState(false);
  const settings = useId();
  const problem = form.ready
    ? userProblem(form.choices.user) ?? passwordProblem(form.choices.password, form.choices.terminal)
    : null;

  return (
    <div className="mt-8 space-y-10">
      {/* The old home page had this anchor, so there are links to it */}
      <section id="run-with-docker">
        <h3 className="t-heading">Start DocumentDB next to it</h3>
        <p className="mt-1.5 mb-4 max-w-[62ch] text-ink-2">
          This needs {link("Docker", "https://docs.docker.com/get-started/get-docker/")}. The database listens on port 10260, so
          your MongoDB keeps running on its own. For servers, there are {link("Linux packages", "/packages/?method=packages")} and
          a {link("Kubernetes operator", "/kubernetes-operator")}.
        </p>
        {snippet(startCommand(shown), "the command that starts DocumentDB")}
        {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={settings}
          disabled={!form.ready}
          onClick={() => setOpen(!open)}
          className="mt-2 flex min-h-11 items-center gap-1 text-left font-semibold text-accent noscript:hidden"
        >
          <Icon name="chevron" className={`-ml-1 size-5 transition-transform duration-150 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`} />
          Customize
        </button>
        <div id={settings} className={open ? "mt-3 rounded-xl bg-sunken p-5" : "hidden"}>
          <ChoiceFields {...form} inPairs />
          <div className="mt-6 max-w-[26rem]"><TerminalChoice {...form} /></div>
        </div>
      </section>

      <section>
        <h3 className="t-heading">Copy a database into it</h3>
        <p className="mt-1.5 mb-4 max-w-[62ch] text-ink-2">
          The {databaseTools} do this, as for any other copy. They only read from your MongoDB.
        </p>
        <CopyDatabase choices={shown} setup={docker} database={database} onDatabase={setDatabase} asked={asked} />
        <p className="mt-4 max-w-[62ch]">
          In our tests on a computer with 4 cores, 70 MB took 5 seconds and 2 GB took less than 3 minutes, indexes included. So
          100 GB take about two hours. The 300,000 documents of the first test also came back to MongoDB the same, byte for
          byte. The tools warn that the data “may be corrupted”. They say so whenever two versions differ.
        </p>
        <p className="mt-3 max-w-[62ch]">
          If you see a line with <span className="font-mono text-[0.94em]">Failed:</span>, the copy is not complete, even if the
          last line counts documents. The first such line says why. Look it up under{" "}
          {link("messages you may see", "/docs/getting-started/move-from-mongodb#messages-you-may-see")}.
        </p>
      </section>
    </div>
  );
}
