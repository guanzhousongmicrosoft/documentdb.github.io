import type { ReactNode } from "react";
import type { SupportEntry, SupportState } from "../../lib/support/types";
import { getSupport } from "../../lib/support/support";
import { totals } from "../../compatibility/answers";
import { Mark } from "../compatibility/StateMark";
import NavAnchor from "../NavAnchor";

/** What apps depend on most, each with the names behind it in the list of what was tried */
const works: { label: string; names: string[] }[] = [
  { label: "Aggregation, with $lookup, $facet and window functions", names: ["aggregate", "$lookup", "$facet", "$graphLookup", "$setWindowFields", "$unionWith"] },
  { label: "Transactions", names: ["Transactions", "commitTransaction"] },
  { label: "Unique, compound, partial and TTL indexes", names: ["Unique indexes", "Compound indexes", "Partial indexes", "TTL indexes"] },
  { label: "Full-text and geospatial queries", names: ["$text", "$near", "$geoWithin"] },
  { label: "Vector search", names: ["Vector indexes", "$vectorSearch"] },
  { label: "Views and schema validation", names: ["Views", "Schema validation"] },
  { label: "Update operators and update pipelines", names: ["$set", "$push", "$inc", "$addToSet", "Update with a pipeline"] },
];
const refused: { label: string; names: string[]; instead: string }[] = [
  { label: "Change streams and Atlas triggers", names: ["$changeStream"], instead: "Nothing can subscribe to changes yet. Ask for changed documents at intervals, by a field with the time of the last change." },
  { label: "Capped and time series collections", names: ["Capped collections", "Time series collections"], instead: "Use ordinary collections, with a TTL index where old documents have to go." },
  { label: "Atlas Search", names: ["Text search with $search"], instead: "Use a text index and $text." },
  { label: "JavaScript on the server", names: ["$where", "$function", "mapReduce"], instead: "Use $expr or an aggregation." },
  { label: "keyValue in duplicate key errors", names: ["keyValue of a duplicate key"], instead: "Check for the code 11000, which stays. The message names the index, except after findOneAndUpdate." },
  { label: "X.509, LDAP and Kerberos logins", names: ["MONGODB-X509", "PLAIN", "GSSAPI"], instead: "Use a user name and a password." },
];
const setup: { label: string; names: string[]; instead: ReactNode }[] = [
  {
    label: "Collation", names: ["Collation"],
    instead: <>Works once you <NavAnchor link={{ label: "turn on four settings", href: "/docs/getting-started/move-from-mongodb#turn-on-collations" }} className="link" />.</>,
  },
];

/** A test fails when the list no longer says what stands here */
export const claims: { names: string[]; state: SupportState }[] = [
  ...works.map(({ names }) => ({ names, state: "works" as const })),
  ...refused.map(({ names }) => ({ names, state: "no" as const })),
  ...setup.map(({ names }) => ({ names, state: "setting" as const })),
];

const operators = (entries: SupportEntry[]) => entries.filter(({ kind }) => kind !== "command" && kind !== "option");

export default function Dependencies() {
  const { version, entries } = getSupport();
  const some = operators(entries);
  return (
    <>
      <h3 className="t-heading">What apps depend on most</h3>
      <div className="mt-5 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        <div>
          <h4 className="font-semibold">Works</h4>
          <ul className="mt-2 space-y-2">
            {works.map(({ label }) => (
              <li key={label} className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-2.5">
                <Mark state="works" className="mt-[0.45rem] h-3.5 w-3.5" />{label}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="font-semibold">Does not work yet</h4>
          <ul className="mt-2 space-y-2">
            {[...refused.map((item) => ({ ...item, state: "no" as const })), ...setup.map((item) => ({ ...item, state: "setting" as const }))].map(({ label, instead, state }) => (
              <li key={label} className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-2.5">
                <Mark state={state} className="mt-[0.45rem] h-3.5 w-3.5" />
                <span>{label}<span className="block text-[0.9375rem] leading-snug text-ink-2">{instead}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-6 text-ink-2">
        {totals(some).works} of {some.length} operators and stages work in DocumentDB {version}.{" "}
        <NavAnchor link={{ label: "Look one up", href: "/compatibility/" }} className="link" />
      </p>
    </>
  );
}
