"use client";

import { useId, useMemo } from "react";
import { copyPlan, type AskedReport } from "../../lib/move/askServer";
import { copyAddresses, copyCommand, DATABASE, databaseName, needsUser, places, type PlaceId } from "../../lib/move/commands";
import { highlightQuery } from "../../lib/playground/print";
import type { Choices } from "../../lib/quickStart";
import CommandSnippet from "../CommandSnippet";
import { link, type useDockerSetup } from "../install/dockerSetup";
import LeftOut from "./LeftOut";
import { useKept } from "./useKept";

type Props = {
  /** The user name, password and terminal of the new database */
  choices: Choices;
  setup: ReturnType<typeof useDockerSetup>;
  database: string;
  onDatabase: (name: string) => void;
  /** What the visitor's server said, when they asked it */
  asked?: AskedReport | null;
};

/** The command that copies a database, with the two things it has to know: which one, and where it is */
export default function CopyDatabase({ choices, setup, database, onDatabase, asked }: Props) {
  const [place, setPlace] = useKept<PlaceId>("place", "local");
  const id = useId();
  const { onFocusChange } = setup.form;
  const signsIn = asked?.signsIn;
  const plan = useMemo(
    () => (asked ? copyPlan(asked, databaseName(database), { ...copyAddresses(choices, place, asked.signsIn), collations: true }) : null),
    [asked, database, choices, place],
  );
  const unlisted = asked?.databases.some(({ name, unlisted }) => unlisted && name === databaseName(database));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-4 noscript:hidden">
        <div className="max-w-full">
          <label htmlFor={`${id}-name`} className="mb-1.5 block font-semibold">Name of the database</label>
          <input
            id={`${id}-name`}
            className="input w-[14rem] max-w-full font-mono"
            value={database}
            placeholder={DATABASE}
            onChange={(event) => onDatabase(event.target.value)}
            onFocus={() => onFocusChange("database")}
            onBlur={() => onFocusChange(null)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={`${id}-changed`}
          />
        </div>
        <div role="group" aria-labelledby={`${id}-place`} className="max-w-full">
          <p id={`${id}-place`} className="mb-1.5 font-semibold">Where it is now</p>
          <div className="segments max-[19rem]:flex-wrap">
            {places.map(({ id: one, label }) => (
              <button key={one} type="button" className="segment" aria-pressed={place === one} onClick={() => setPlace(one)}>{label}</button>
            ))}
          </div>
        </div>
      </div>
      <p id={`${id}-changed`} role="status" className="mb-4 max-w-[62ch] text-[0.9375rem] text-ink-2 empty:hidden">
        {database.trim() !== "" && databaseName(database) !== database.trim() && (
          <>Here, a name has only letters, digits, - and _. The command uses <span className="font-mono text-[0.94em] text-ink">{databaseName(database)}</span>.</>
        )}
      </p>
      {plan?.before && (
        <div className="mb-6">
          <p className="mb-3 max-w-[62ch]">
            This database uses collations. DocumentDB has them {link("switched off", "/docs/getting-started/move-from-mongodb#turn-on-collations")},
            so turn them on before the copy.
          </p>
          <CommandSnippet command={plan.before} label="the command that turns on collations" />
        </div>
      )}
      {unlisted && (
        <p className="mb-3 max-w-[62ch]">Your account could not list the collections of this database, so the copy can stop at one of them.</p>
      )}
      {setup.snippet(copyCommand(choices, place, database, plan?.leaveOut, signsIn), "the command that copies the database")}
      <p className="mt-3 max-w-[62ch] text-[0.9375rem] text-ink-2">
        {needsUser(place, signsIn)
          ? `Put in your own user name${place === "server" ? " and host" : place === "atlas" ? " and cluster" : ""}. The tools ask for the password.`
          : <>If your MongoDB has users, write <span className="font-mono text-[0.94em]">&lt;USER&gt;@localhost:27017/?authSource=admin</span>. The tools ask for the password.</>}
      </p>
      {plan && plan.steps.length > 0 && <LeftOut steps={plan.steps} />}
      {plan?.forOwnIndexes && (
        <div className="mt-8">
          <h4 className="t-subheading">If your app creates its indexes itself</h4>
          <p className="mt-1.5 mb-3 max-w-[62ch] text-ink-2">
            Mongoose does, for example. MongoDB wrote out every part of the collations, and DocumentDB takes the short form in your
            code for another index. Delete the copies in <span className="font-mono text-[0.94em]">mongosh</span>, opened with the
            address of step 3. Your app makes them again.
          </p>
          <CommandSnippet command={plan.forOwnIndexes} tokens={highlightQuery(plan.forOwnIndexes)} label="the lines that delete the copied indexes" />
        </div>
      )}
    </>
  );
}
