"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useLastQuery } from "../lib/playground/lastQuery";
import { highlightQuery } from "../lib/playground/print";
import {
  connectionString, firstDocumentCommand, PORT, questionCommand, removeCommand, SAMPLE_STORES, shellCommand, startCommand,
} from "../lib/quickStart";
import { documentdbVsCodeLocalQuickStartDeepLink } from "../services/externalLinks";
import CommandSnippet from "./CommandSnippet";
import { ChoicesForm, link, note, setupColumns, Step, useDockerSetup } from "./install/dockerSetup";

const TABS = [
  { id: "command", label: "Docker command", description: "Run it yourself" },
  { id: "guided", label: "Guided setup", description: "VS Code extension" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const storeCount = SAMPLE_STORES.toLocaleString("en-US");

export default function QuickStartTabs() {
  const [activeTab, setActiveTab] = useState<TabId>("command");
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const selectTab = (id: TabId) => {
    setActiveTab(id);
    tabRefs.current[id]?.focus();
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const current = TABS.findIndex((tab) => tab.id === activeTab);
    const last = TABS.length - 1;
    const next = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(TABS[next].id);
  };

  const panel = (id: TabId, children: ReactNode) => (
    <div
      role="tabpanel"
      id={`quickstart-panel-${id}`}
      aria-labelledby={`quickstart-tab-${id}`}
      // A class, not the hidden attribute: without JavaScript both ways are on the page
      className={`pt-10 lg:pt-14 ${id === activeTab ? "" : "hidden noscript:block"}`}
    >
      {children}
    </div>
  );

  return (
    <div>
      <p className="t-lead mt-5 max-w-[44rem]">
        One container gives you the database, a shell, and {storeCount} sample stores to ask about.
        Both ways need {link("Docker", "https://docs.docker.com/get-started/get-docker/")}.
      </p>

      <div
        role="tablist"
        aria-label="Ways to set up DocumentDB locally"
        className="mt-10 flex flex-wrap gap-x-6 border-b border-control sm:gap-x-12 noscript:hidden"
      >
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[tab.id] = element;
              }}
              type="button"
              role="tab"
              id={`quickstart-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`quickstart-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={onTabKeyDown}
              className={`-mb-px border-b-[3px] pt-2 pb-3 text-left transition-colors duration-150 ${
                isActive
                  ? "border-accent text-ink forced-colors:border-[Highlight]"
                  : "border-transparent text-ink-2 hover:border-control hover:text-ink forced-colors:border-b-0 forced-colors:pb-[0.9375rem]"
              }`}
            >
              <span className="block font-display text-[1.125rem] leading-snug font-semibold sm:text-[1.375rem]">{tab.label}</span>
              <span className="block text-[0.9375rem] text-ink-2">{tab.description}</span>
            </button>
          );
        })}
      </div>

      {panel("command", <DockerCommand />)}
      {panel("guided", <GuidedSetup />)}

      <p className="mt-16 border-t border-rule pt-6 text-ink-2">
        No Docker? Install DocumentDB on Linux from its packages: {link("Linux packages guide", "/docs/getting-started/packages")}.
      </p>
    </div>
  );
}

function DockerCommand() {
  const { shown, form, snippet } = useDockerSetup();
  const lastQuery = useLastQuery();

  const question = useMemo(() => {
    const command = shown.samples ? questionCommand(lastQuery) : firstDocumentCommand;
    return { command, tokens: highlightQuery(command) };
  }, [shown.samples, lastQuery]);

  return (
    // The command comes first and already works, so nobody has to pass the settings to reach it
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:grid-rows-[auto_1fr] xl:gap-x-24">
      <div className="min-w-0">
        <h3 className="t-heading hidden noscript:block">Use the Docker command</h3>
        <p className="mt-1.5 mb-8 hidden max-w-[42rem] text-ink-2 noscript:block">
          Replace the user name and password with your own before you run these commands. The
          name <code className="font-mono">root</code> is reserved.
        </p>
        <Step
          title="Start it"
          prominent
          text={<>Paste this into a terminal. Docker downloads the image and starts the database, which is ready about 12 seconds later. Only this computer can reach it.</>}
        >
          {snippet(startCommand(shown), "the command that starts DocumentDB", true)}
        </Step>
      </div>

      <div className="min-w-0 noscript:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ChoicesForm {...form} samplesNote="The same kind of data as at the top of this page, in full." />
      </div>

      <div className="min-w-0 space-y-12 lg:col-start-1">
        <Step
          title="Open a shell"
          text={<>The container brings its own shell, mongosh. You get a prompt that ends in <code className="font-mono text-ink">test&gt;</code>. If it cannot connect, the database is still starting: run the command again.</>}
        >
          {snippet(shellCommand(shown), "the command that opens a shell")}
        </Step>
        <Step
          title={shown.samples ? "Ask your question" : "Write a document"}
          text={shown.samples
            ? <>The query from the top of this page, as you last ran it. Paste it at the prompt: your own database has all {storeCount} stores.</>
            : <>Your database starts empty. At the prompt, insert a document and read it back.</>}
        >
          <CommandSnippet
            command={question.command}
            tokens={question.tokens}
            label={shown.samples ? "your query" : "the first document"}
          />
        </Step>
        <Step
          title="Or connect from code"
          text={<>Give this connection string to a MongoDB driver. The container signs its own certificate, so the string tells the driver to accept it. Do that only on your own computer.</>}
        >
          {snippet(connectionString(shown), "the connection string")}
        </Step>
        <Step
          title="Remove it again"
          text={<>Deletes the container and the data in it. Do this too before you start again with other choices.</>}
        >
          <CommandSnippet command={removeCommand} label="the command that removes DocumentDB" />
        </Step>
        <p className={note}>
          The {link("Docker setup guide", "/docs/getting-started/docker")} shows how to keep your data,
          use a certificate, and fix a container that does not start.
        </p>
      </div>
    </div>
  );
}

function GuidedSetup() {
  return (
    <div className={setupColumns}>
      <div>
        <h3 className="t-heading">Let the extension do it</h3>
        <p className="mt-1.5 text-pretty text-ink-2">
          DocumentDB for VS Code creates your local database, generates credentials, and saves a
          connection. Nothing is downloaded until you confirm.
        </p>
        <a
          href={documentdbVsCodeLocalQuickStartDeepLink}
          aria-describedby="quickstart-vscode-setup-caption"
          className="btn mt-6"
        >
          Set up in VS Code
        </a>
        <p id="quickstart-vscode-setup-caption" className={`mt-3 ${note}`}>
          Don&apos;t have VS Code? {link("Download it", "https://code.visualstudio.com/")} first.
        </p>
        <p className="mt-8 text-pretty">When setup finishes, select <strong>Open Connection</strong>. Your database opens in the sidebar.</p>
        <p className={`mt-3 ${note}`}>
          The {link("VS Code setup guide", "/docs/getting-started/vscode-quickstart")} describes each step.
        </p>
        <p className={`mt-3 ${note}`}>
          The image sends usage telemetry by default. See {link("what is sent", "/docs/documentdb-local#usage-telemetry")}.
        </p>
      </div>
      <GuidedResult />
    </div>
  );
}

/** What the extension leaves behind, drawn from the connection down to the disk */
function GuidedResult() {
  const parts = [
    {
      title: "A saved connection in VS Code",
      text: "It already holds the generated user name and password.",
      drawing: <ConnectionDrawing />,
    },
    {
      title: "A running container",
      text: `It listens on port ${PORT}, or the next free one. Start, stop, or delete it from the sidebar.`,
      drawing: <Drum height={84}><Bands /></Drum>,
    },
    {
      title: "A volume with your data",
      text: "It starts with the sample stores unless you turn them off. Documents stay when you stop the container, and go when you delete it.",
      drawing: <Drum height={34}><Documents /></Drum>,
    },
  ];
  return (
    <figure className="min-w-0">
      <figcaption className="t-heading">What you get</figcaption>
      <ul className="mt-6">
        {parts.map((part, index) => (
          <li key={part.title} className="flex gap-6 sm:gap-10">
            <div aria-hidden="true" className="flex w-28 shrink-0 flex-col items-center sm:w-40">
              {part.drawing}
              {index < parts.length - 1 && <span className="min-h-8 w-0.5 flex-1 bg-ink" />}
            </div>
            <div className="max-w-[26rem] pt-2 pb-10">
              <p className="t-subheading">{part.title}</p>
              <p className="mt-1 text-pretty text-ink-2">{part.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function ConnectionDrawing() {
  return (
    <svg viewBox="0 0 64 64" className="block w-16 fill-none">
      <circle cx="32" cy="32" r="31" className="fill-paper stroke-ink" strokeWidth="2" />
      <path
        d="M27 20c-5 0-6 2-6 6 0 4-1 5.5-4 6 3 .5 4 2 4 6 0 4 1 6 6 6M37 20c5 0 6 2 6 6 0 4 1 5.5 4 6-3 .5-4 2-4 6 0 4-1 6-6 6"
        className="stroke-accent" strokeWidth="3.5" strokeLinecap="round"
      />
    </svg>
  );
}

/** A database, or a layer of one: walls and caps in one line weight, with something on the front */
function Drum({ height, children }: { height: number; children: ReactNode }) {
  const bottom = 21 + height;
  return (
    <svg viewBox={`0 0 160 ${bottom + 21}`} className="block w-full fill-none">
      <path d={`M1 21v${height}c0 11 35 20 79 20s79-9 79-20V21`} className="fill-paper stroke-ink" strokeWidth="2" />
      {children}
      <ellipse cx="80" cy="21" rx="79" ry="20" className="fill-paper stroke-ink" strokeWidth="2" />
    </svg>
  );
}

function Bands() {
  return (
    <path
      d="M1 44c0 11 35 20 79 20s79-9 79-20v7c0 11-35 20-79 20S1 62 1 51ZM1 70c0 11 35 20 79 20s79-9 79-20v7c0 11-35 20-79 20S1 88 1 77Z"
      className="fill-ink"
    />
  );
}

/** One dot is one document. They follow the curve of the drum and crowd towards its edges. */
function Documents() {
  const dots = [0, 1].flatMap((row) =>
    Array.from({ length: 13 }, (_, index) => {
      const angle = ((index + row / 2) / 12.5 - 0.5) * 0.86 * Math.PI;
      const x = Math.sin(angle);
      const depth = Math.cos(angle);
      return { x: Math.round(80 + x * 77), y: Math.round(34 + row * 13 + depth * 20), size: 1.6 + depth * 2 };
    }));
  return (
    <g className="fill-ink-3">
      {dots.map((dot) => <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={dot.size.toFixed(1)} />)}
    </g>
  );
}
