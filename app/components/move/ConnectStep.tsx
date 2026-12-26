"use client";

import { newAddress, oldAddress } from "../../lib/move/commands";
import { sortUses } from "../../lib/move/summary";
import { link } from "../install/dockerSetup";
import CodeChange from "./CodeChange";
import { useMove } from "./Stage";

const breakable = (text: string) => text.split(/(?<=[@?&/])(?=[^/])/).map((part, index) => <span key={index}>{index > 0 && <wbr />}{part}</span>);
const Code = ({ children }: { children: string }) => <code className="font-mono text-[0.94em]">{children}</code>;

/** What is left to do before the line can change, from the visitor's own report */
export function ConnectText() {
  const { report } = useMove();
  const { trouble, unknown } = sortUses(report?.uses ?? []);
  const open = trouble.length + unknown.length;
  if (open === 0) return <>If your app passed step 1, this is the only line of it that changes.</>;
  return <>Go through the {open === 1 ? "one point" : `${open} points`} from step 1 first. After that, this is the only line left to change.</>;
}

export default function ConnectStep() {
  const { docker, database, place, asked } = useMove();
  const before = oldAddress(database, place, asked?.signsIn);
  const after = newAddress(docker.shown, database);

  return (
    <div className="mt-6">
      <p className="mb-6 max-w-[62ch]">
        What your app writes to MongoDB after the copy is not in DocumentDB. On the day you switch, stop your app, delete the
        trial copy, copy again, and only then change this line. The guide has {link("the commands for that day", "/docs/getting-started/move-from-mongodb#go-live")}.
      </p>
      <CodeChange
        title=".env"
        before={<>MONGODB_URI={breakable(before.text)}</>}
        after={<>MONGODB_URI={breakable(after.text)}</>}
        text={after.text}
        button="Copy the new address"
      />
      <p className="mt-5 max-w-[62ch]">
        Keep <Code>retryWrites=false</Code>. When a connection breaks, drivers send a write again. MongoDB notices that,
        DocumentDB applies it twice. If your old address has <Code>replicaSet</Code> in it, leave that out: with it, a driver
        finds no server.
      </p>
      <p className="mt-3 max-w-[62ch]">
        <span className="font-mono text-[0.94em]">mongosh</span>, Compass and {link("VS Code", "/docs/getting-started/vscode-quickstart")} open the same address.
      </p>
      <p className="mt-3 max-w-[62ch] text-ink-2">
        {place === "local" ? (
          <>
            Both databases are on your computer here, so the address does without TLS. When DocumentDB runs on a server, give
            it {link("a certificate", "/docs/documentdb-local/#installing-certificates")} and add <Code>&amp;tls=true</Code>.
          </>
        ) : (
          <>
            DocumentDB is on your computer here, so only apps on this computer reach it. For an app on a server, run DocumentDB
            there with {link("a certificate", "/docs/documentdb-local/#installing-certificates")} and add <Code>&amp;tls=true</Code>.
          </>
        )}
      </p>
    </div>
  );
}
