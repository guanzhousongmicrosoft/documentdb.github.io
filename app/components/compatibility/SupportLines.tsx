import Link from "next/link";
import { stateWords } from "../../compatibility/answers";
import { stateOrder } from "../../lib/support/find";
import { getSupport } from "../../lib/support/support";
import type { SupportAnswer, SupportKind } from "../../lib/support/types";
import { Mark } from "./StateMark";

const asA: Record<SupportKind, string> = {
  command: "as a command",
  stage: "as a stage",
  query: "in a query",
  expression: "as an expression",
  accumulator: "as an accumulator",
  update: "in an update",
  option: "as an option",
};
const list = new Intl.ListFormat("en", { type: "conjunction" });

/** The names that a reference page explains, by its address */
function namesOn(url: string): SupportAnswer[] {
  const wanted = decodeURIComponent(url).toLowerCase();
  return getSupport().entries.filter(({ page }) => page && decodeURIComponent(page.split("#")[0]).toLowerCase() === wanted);
}

/** Whether DocumentDB takes what the page explains. People who come from MongoDB ask this before anything else. */
export default function SupportLines({ url }: { url: string }) {
  const { version } = getSupport();
  const entries = namesOn(url);
  if (entries.length === 0) return null;
  const several = new Set(entries.map(({ name }) => name)).size > 1;
  const states = stateOrder.filter((state) => entries.some((entry) => entry.state === state)).reverse();

  return (
    <div className="mb-8 max-w-[44rem] border-y border-rule py-2.5">
      {states.map((state) => {
        const those = entries.filter((entry) => entry.state === state);
        const notes = [...new Set(those.flatMap(({ note }) => note ?? []))];
        const scope = several ? list.format(those.map(({ name }) => name))
          : states.length > 1 ? list.format([...new Set(those.map(({ kind }) => asA[kind]))]) : "";
        return (
          <div key={state} className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-2.5 py-1">
            <Mark state={state} className="mt-[0.4rem] h-4 w-4" />
            <span className="[overflow-wrap:anywhere]">
              <b className="font-semibold">{stateWords[state]}</b>
              {several ? <>: <span className="font-mono text-[0.94em]">{scope}</span></> : scope && ` ${scope}`}
              {state === states[0] && <> in <Link href="/compatibility/" className="link">DocumentDB {version}</Link></>}.
              {/* A page with many names has the details in its text */}
              {!several && notes.map((note) => ` ${note}`)}
            </span>
          </div>
        );
      })}
      <p className="!mb-1 !mt-1 pl-7 text-[0.9375rem] text-ink-2">
        Moving an app from MongoDB? <Link href="/#check" className="link">Check everything it uses at once</Link>
      </p>
    </div>
  );
}
