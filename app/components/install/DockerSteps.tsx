"use client";

import { useId, useState } from "react";
import { connectionString, passwordProblem, removeCommand, replaceCommand, shellCommand, startCommand, userProblem } from "../../lib/quickStart";
import { highlightQuery } from "../../lib/playground/print";
import CommandSnippet from "../CommandSnippet";
import Icon from "../Icon";
import { ChoicesForm, link, note, setupColumns, Step, useDockerSetup } from "./dockerSetup";
import FirstClients from "./FirstClients";

const composeFile = (tag: string) =>
  `https://github.com/documentdb/documentdb/blob/${tag}/documentdb-local/examples/docker-compose/docker-compose.yml`;

const firstDocument = `db.orders.insertOne({ item: "widget", qty: 5 })
db.orders.find({ item: "widget" })`;

type Props = {
  setup: ReturnType<typeof useDockerSetup>;
  /** Tag of the release the page shows, for links into its source */
  tag: string;
};

export default function DockerSteps({ setup, tag }: Props) {
  const { shown, form, snippet } = setup;
  const [open, setOpen] = useState(false);
  const settings = useId();
  const problem = form.ready
    ? userProblem(form.choices.user) ?? passwordProblem(form.choices.password, form.choices.terminal)
    : null;

  return (
    // The commands already work, so on a phone the settings stay folded and nobody has to pass them
    <div className={`${setupColumns} max-lg:gap-y-6`}>
      <div className="min-w-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={settings}
          disabled={!form.ready}
          onClick={() => setOpen(!open)}
          className="-mx-2 flex min-h-11 flex-wrap items-center gap-x-3 rounded-lg px-2 py-2 text-left lg:hidden noscript:hidden"
        >
          <span className="inline-flex items-center gap-1 font-semibold text-accent">
            <Icon name="chevron" className={`-ml-1 size-5 transition-transform duration-150 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`} />
            Customize
          </span>
          <span className={note}>User name, password, terminal</span>
        </button>
        <div id={settings} className={`lg:contents ${open ? "mt-4" : "max-lg:hidden"}`}>
          <ChoicesForm {...form} />
        </div>
      </div>
      <div className="min-w-0 space-y-12">
        <Step
          title="1. Start it"
          prominent
          text={<>With {link("Docker", "https://docs.docker.com/get-started/get-docker/")} running, paste this into a terminal. The database is ready a few seconds after the download, and it is empty.</>}
        >
          {snippet(startCommand(shown), "the command that starts DocumentDB", true)}
          {problem && <p className="mt-3 max-w-[42rem] text-[0.9375rem] leading-normal text-pretty text-danger">This will not start yet. {problem}</p>}
          <p className={`mt-4 max-w-[42rem] ${note}`}>
            Your data is kept in the volume <code className="font-mono text-[0.94em]">documentdb-data</code>. For a newer
            image or other settings, run <code className="font-mono text-[0.94em]">{replaceCommand}</code> and start it
            again: the data stays. Prefer Compose? The project keeps a {link("Compose file", composeFile(tag))}.
          </p>
        </Step>
        <Step
          title="2. Open a shell"
          text={<>The container brings its own shell, mongosh. If it cannot connect, the database is still starting: run the command again.</>}
        >
          {snippet(shellCommand(shown), "the command that opens a shell")}
        </Step>
        <Step title="3. Insert a document and read it back" text={<>Paste this at the prompt.</>}>
          <CommandSnippet command={firstDocument} tokens={highlightQuery(firstDocument)} label="the first document" />
        </Step>
        <Step title="4. Connect your app" text={<>Give this to your driver.</>}>
          {snippet(connectionString(shown), "the connection string")}
          <FirstClients />
        </Step>
        <Step
          title="Remove it again"
          text={<>Deletes the container and the data in it.</>}
        >
          <CommandSnippet command={removeCommand} label="the command that removes DocumentDB" />
        </Step>
        <p className={`max-w-[42rem] ${note}`}>
          The {link("Docker guide", "/docs/getting-started/docker")} covers password files, volumes that already hold data, and
          image versions.
        </p>
      </div>
    </div>
  );
}
