import type { ReactNode } from "react";
import { getSupport } from "../../lib/support/support";
import type { SupportState } from "../../lib/support/types";
import { Mark } from "../compatibility/StateMark";

const only = "Only the connection string";
const setting = <code className="font-mono text-[0.94em]">METEOR_<wbr />REACTIVITY_<wbr />ORDER=polling</code>;

/** Each was set up on DocumentDB, used through its own API, restarted, and read again. Overleaf stops before that. */
const apps: { name: string; version: string; state: SupportState; changed: ReactNode }[] = [
  { name: "LibreChat", version: "0.8.7", state: "works", changed: only },
  { name: "NodeBB", version: "4.17.3", state: "works", changed: <>{only}. The admin page with database statistics shows an error.</> },
  { name: "Komodo", version: "1.19.5", state: "works", changed: only },
  { name: "Agenda", version: "6.2.9", state: "works", changed: only },
  { name: "mongo-express", version: "1.0.2", state: "works", changed: only },
  { name: "UniFi Network Application", version: "10.6.111", state: "works", changed: <>{only}. Tried without a device.</> },
  { name: "Parse Server", version: "9.12.0", state: "setting", changed: "Collation turned on in DocumentDB" },
  { name: "Wekan", version: "13.95", state: "setting", changed: <>{setting}, because there are no change streams</> },
  { name: "Rocket.Chat", version: "9.1.2", state: "setting", changed: "Collation turned on in DocumentDB. Posting messages was not tried." },
  { name: "Payload CMS", version: "3.97.0", state: "setting", changed: "Join fields stay empty. The rest works." },
  { name: "Overleaf", version: "6.4.2", state: "no", changed: "Does not start. It asks for MongoDB 8.0, and DocumentDB answers as 7.0." },
];

export default function Apps() {
  return (
    <section className="mt-14">
      <h3 className="t-heading" id="apps">Apps we tried</h3>
      <p className="mt-1.5 max-w-[62ch] text-ink-2">
        Each one was set up on DocumentDB {getSupport().version}, used, restarted, and used again.
      </p>
      <table className="mt-5 w-full border-b border-rule text-left [overflow-wrap:anywhere]">
        <thead className="text-[0.9375rem] text-ink-2">
          <tr>
            <th scope="col" className="py-2 pr-6 pl-7 font-normal">App</th>
            <th scope="col" className="py-2 font-normal">What changed</th>
          </tr>
        </thead>
        <tbody>
          {apps.map(({ name, version, state, changed }) => (
            <tr key={name} className="border-t border-rule align-top">
              <th scope="row" className="w-[42%] py-2.5 pr-6 font-semibold">
                <span className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-2.5">
                  <Mark state={state} className="mt-[0.45rem] h-3.5 w-3.5" />
                  <span>{name} <span className="font-normal whitespace-nowrap text-ink-2">{version}</span></span>
                </span>
              </th>
              <td className="py-2.5">{changed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
