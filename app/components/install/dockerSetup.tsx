"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import {
  defaultChoices, firstPassword, keepPassword, makePassword, passwordProblem, staticChoices, userProblem,
  type Choice, type Choices, type Command, type Terminal,
} from "../../lib/quickStart";
import { documentdbLocalPrivacyUrl } from "../../services/externalLinks";
import CommandSnippet from "../CommandSnippet";
import NavAnchor from "../NavAnchor";

const TERMINALS: { id: Terminal; label: string }[] = [
  { id: "sh", label: "macOS, Linux, WSL" },
  { id: "powershell", label: "PowerShell" },
];

/** Settings beside the steps they change */
export const setupColumns = "grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] xl:gap-x-24";
export const note = "text-[0.9375rem] leading-normal text-ink-2 text-pretty";

export const link = (label: string, href: string) => <NavAnchor className="link" link={{ label, href }} />;

/** The visitor's choices for the Docker commands, and the commands with those choices marked */
export function useDockerSetup() {
  // Null until the page has loaded, when the static placeholders give way to working values
  const [choices, setChoices] = useState<Choices | null>(null);
  const [focus, setFocus] = useState<Choice | null>(null);

  useEffect(() => {
    setChoices({
      ...defaultChoices,
      password: firstPassword(),
      terminal: /Win/.test(navigator.platform) ? "powershell" : "sh",
    });
  }, []);

  return {
    shown: choices ?? staticChoices,
    form: {
      choices: choices ?? defaultChoices,
      ready: choices !== null,
      onChange: (change: Partial<Choices>) => setChoices((current) => current && { ...current, ...change }),
      onFocusChange: setFocus,
    },
    // The part of each command that came from the field in focus
    snippet: (command: Command, label: string, prominent = false) => (
      <CommandSnippet
        command={command.text}
        label={label}
        prominent={prominent}
        marks={command.places.filter((place) => place.choice === focus)}
      />
    ),
  };
}

export function Step({ title, text, prominent = false, children }: { title: string; text?: ReactNode; prominent?: boolean; children?: ReactNode }) {
  return (
    <section>
      <h3 className={prominent ? "t-heading" : "t-subheading"}>{title}</h3>
      {text && <p className={`mt-1.5 max-w-[42rem] text-pretty text-ink-2 ${prominent ? "" : "text-[0.9375rem] leading-normal"}`}>{text}</p>}
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

type FormProps = {
  choices: Choices;
  ready: boolean;
  onChange: (change: Partial<Choices>) => void;
  onFocusChange: (choice: Choice | null) => void;
};

/** Everything but the terminal, which is less a setting than a fact about the reader */
export function ChoiceFields({ samplesNote, inPairs = false, choices, ready, onChange, onFocusChange }: FormProps & {
  /** What the sample stores are, in the words of the page */
  samplesNote: ReactNode;
  /** Two fields next to each other where there is room */
  inPairs?: boolean;
}) {
  const id = useId();
  const nameProblem = ready ? userProblem(choices.user) : null;
  const secretProblem = ready ? passwordProblem(choices.password, choices.terminal) : null;
  const pointsAt = (choice: Choice) => ({ onFocus: () => onFocusChange(choice), onBlur: () => onFocusChange(null) });
  const fieldNote = (problem: string | null, text: string) => (
    <p aria-live="polite" className={`mt-2 text-[0.9375rem] leading-snug ${problem ? "text-danger" : "text-ink-2"}`}>{problem ?? text}</p>
  );

  return (
    <div className={`grid gap-x-10 ${inPairs ? "gap-y-6 md:grid-cols-2" : "gap-y-5"}`}>
      <div>
        <label htmlFor={`${id}-user`} className="mb-1.5 block font-semibold">User name</label>
        <input
          id={`${id}-user`}
          className="input font-mono aria-invalid:border-danger"
          value={choices.user}
          onChange={(event) => onChange({ user: event.target.value })}
          aria-invalid={nameProblem !== null}
          aria-describedby={`${id}-user-note`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...pointsAt("user")}
        />
        <div id={`${id}-user-note`}>{fieldNote(nameProblem, "")}</div>
      </div>

      <div>
        <label htmlFor={`${id}-password`} className="mb-1.5 block font-semibold">Password</label>
        <div className="flex flex-wrap gap-2" {...pointsAt("password")}>
          <input
            id={`${id}-password`}
            className="input w-0 min-w-0 flex-[1_1_10rem] font-mono aria-invalid:border-danger"
            value={choices.password}
            onChange={(event) => onChange({ password: event.target.value })}
            aria-invalid={secretProblem !== null}
            aria-describedby={`${id}-password-note`}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <button
            type="button"
            className="btn-quiet shrink-0 px-3 text-[0.9375rem]"
            onClick={() => onChange({ password: keepPassword(makePassword()) })}
          >
            Make another
          </button>
        </div>
        <div id={`${id}-password-note`}>{fieldNote(secretProblem, "Made in your browser. It is not sent anywhere.")}</div>
      </div>

      <div className={`grid gap-x-10 gap-y-4 ${inPairs ? "md:col-span-2 md:grid-cols-subgrid md:items-start" : "mt-1"}`}>
        <Checkbox
          label="Load the sample stores"
          checked={choices.samples}
          onChange={(samples) => onChange({ samples })}
          {...pointsAt("samples")}
        >
          {samplesNote}
        </Checkbox>
        <Checkbox
          label="Send usage telemetry"
          checked={choices.telemetry}
          onChange={(telemetry) => onChange({ telemetry })}
          {...pointsAt("telemetry")}
        >
          The image reports its version, platform, and CPU architecture at startup and every hour.
          See {link("what is sent", "/docs/documentdb-local#usage-telemetry")} and
          the {link("privacy statement", documentdbLocalPrivacyUrl)}.
        </Checkbox>
      </div>
    </div>
  );
}

/** Commands continue on the next line in a different way in each kind of terminal */
export function TerminalChoice({ choices, ready, onChange }: FormProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="noscript:hidden">
      <p id={id} className="mb-1.5 font-semibold">Terminal</p>
      <div className="segments grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] bg-rule dark:bg-paper">
        {TERMINALS.map((terminal) => (
          <button
            key={terminal.id}
            type="button"
            className="segment min-h-11 px-2"
            aria-pressed={choices.terminal === terminal.id}
            disabled={!ready}
            onClick={() => onChange({ terminal: terminal.id })}
          >
            {terminal.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** All of it in one column, for a page that has the settings open beside the steps */
export function ChoicesForm({ samplesNote, ...form }: FormProps & { samplesNote: ReactNode }) {
  return (
    <fieldset disabled={!form.ready} className="min-w-0 noscript:hidden lg:[@media(min-height:50rem)]:sticky lg:[@media(min-height:50rem)]:top-24">
      <legend className="t-heading">Your settings</legend>
      <p className="mt-1.5 mb-7 text-pretty text-ink-2">The commands work as they are. Change something here, and they follow.</p>
      <ChoiceFields {...form} samplesNote={samplesNote} />
      <div className="mt-6"><TerminalChoice {...form} /></div>
    </fieldset>
  );
}

type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onFocus: () => void;
  onBlur: () => void;
  children: ReactNode;
};

function Checkbox({ label, checked, onChange, onFocus, onBlur, children }: CheckboxProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3">
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        onFocus={onFocus}
        onBlur={onBlur}
        aria-describedby={`${id}-note`}
        className="size-5 self-center accent-accent"
      />
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center font-semibold">{label}</label>
      <p id={`${id}-note`} className={`col-start-2 -mt-1.5 ${note}`}>{children}</p>
    </div>
  );
}
