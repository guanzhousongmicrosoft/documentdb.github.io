"use client";

import { useMemo } from "react";
import { useLastQuery } from "../../lib/playground/lastQuery";
import { highlightQuery } from "../../lib/playground/print";
import {
  connectionString, firstDocumentCommand, questionCommand, removeCommand, SAMPLE_STORES, shellCommand, startCommand,
} from "../../lib/quickStart";
import CommandSnippet from "../CommandSnippet";
import { ChoicesForm, link, note, setupColumns, Step, useDockerSetup } from "./dockerSetup";
import FirstClients from "./FirstClients";

const composeFile = (tag: string) =>
  `https://github.com/documentdb/documentdb/blob/${tag}/documentdb-local/examples/docker-compose/docker-compose.yml`;
const storeCount = SAMPLE_STORES.toLocaleString("en-US");

type Props = {
  setup: ReturnType<typeof useDockerSetup>;
  /** Tag of the release the page shows, for links into its source */
  tag: string;
};

export default function DockerSteps({ setup, tag }: Props) {
  const { shown, form, snippet } = setup;
  const lastQuery = useLastQuery();
  const question = useMemo(() => {
    const command = shown.samples ? questionCommand(lastQuery) : firstDocumentCommand;
    return { command, tokens: highlightQuery(command) };
  }, [shown.samples, lastQuery]);

  return (
    // The command comes first and already works, so on a phone nobody has to pass the settings to reach it
    <div className={`${setupColumns} lg:grid-rows-[auto_1fr]`}>
      <div className="min-w-0 lg:col-start-2">
        <Step
          title="1. Start it"
          prominent
          text={<>With {link("Docker", "https://docs.docker.com/get-started/get-docker/")} running, paste this into a terminal. The database is ready about 12 seconds after the download.</>}
        >
          {snippet(startCommand(shown), "the command that starts DocumentDB", true)}
          <p className={`mt-4 max-w-[42rem] ${note}`}>
            Prefer Compose? The project keeps a {link("Compose file", composeFile(tag))} with the same
            local port, a named volume, and a health check.
          </p>
        </Step>
      </div>
      <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <ChoicesForm {...form} samplesNote={`${storeCount} made-up stores to ask about. Without them the database starts empty.`} />
      </div>
      <div className="min-w-0 space-y-12 lg:col-start-2">
        <Step
          title="2. Open a shell"
          text={<>The container brings its own shell, mongosh. If it cannot connect, the database is still starting: run the command again.</>}
        >
          {snippet(shellCommand(shown), "the command that opens a shell")}
        </Step>
        <Step
          title="3. Ask it something"
          text={shown.samples
            ? <>Paste this at the prompt, which ends in <code className="font-mono text-ink">test&gt;</code>. It finds stores among the {storeCount}.</>
            : <>At the prompt, insert a document and read it back.</>}
        >
          <CommandSnippet command={question.command} tokens={question.tokens} label={shown.samples ? "a first query" : "the first document"} />
        </Step>
        <Step
          title="4. Connect your app"
          text={<>Give this to a MongoDB driver. The container signs its own certificate, and the string tells the driver to accept it. Do that only on your own computer.</>}
        >
          {snippet(connectionString(shown), "the connection string")}
          <FirstClients />
        </Step>
        <Step
          title="Remove it again"
          text={<>Deletes the container and the data in it. Do this too before you start again with other choices.</>}
        >
          <CommandSnippet command={removeCommand} label="the command that removes DocumentDB" />
        </Step>
        <p className={`max-w-[42rem] ${note}`}>
          The container sets the password again each time it starts. The {link("Docker guide", "/docs/getting-started/docker")} covers
          password files, volumes that already hold data, and image versions.
        </p>
      </div>
    </div>
  );
}
