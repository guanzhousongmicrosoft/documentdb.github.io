import type { ReactNode } from "react";
import { highlightSql } from "../../lib/playground/print";
import CommandSnippet from "../CommandSnippet";
import NavAnchor from "../NavAnchor";
import Stack from "../stack/Stack";

const join = `SELECT c.region, count(*)
FROM documentdb_api.collection('shop', 'orders') AS o
JOIN customers AS c ON c.email = o.document->>'customer'
GROUP BY c.region;`;

// The guide has the same command, and the one that brings the data back
const backup = `docker exec documentdb pg_basebackup -p 9712 -U documentdb \\
  -D - -Ft -X fetch --checkpoint=fast > documentdb.tar`;

export default function Underneath() {
  return (
    <>
      <Stack>
        <h2 id="underneath" className="t-title">Underneath, it&nbsp;is&nbsp;PostgreSQL</h2>
        <p className="t-lead mt-5 max-w-[34rem]">
          Your collections are PostgreSQL tables. Watch and secure them the way you do any other PostgreSQL.
        </p>
      </Stack>
      <div className="mt-16 space-y-12 lg:mt-24">
        <Use
          title="Back it up while it runs"
          text={
            <>
              This writes the whole server into one file. For a single database, keep using mongodump. A pg_dump leaves out the
              names of the collections, so do not rely on one.{" "}
              <NavAnchor link={{ label: "Backup and restore", href: "/docs/getting-started/move-from-mongodb#backups" }} className="link" />
            </>
          }
        >
          <CommandSnippet command={backup} label="the command that writes a backup" />
        </Use>
        <Use title="Join a collection with a table" text="In psql, the documents of your app are there for SQL, next to any other table.">
          <CommandSnippet command={join} tokens={highlightSql(join)} label="SQL that joins a collection with a table" />
        </Use>
      </div>
    </>
  );
}

function Use({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start">
      <div>
        <h3 className="t-heading">{title}</h3>
        <p className="mt-2 max-w-[34rem] text-pretty text-ink-2">{text}</p>
      </div>
      {children}
    </div>
  );
}
