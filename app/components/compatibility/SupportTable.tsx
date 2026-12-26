"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import type { SupportState } from "../../lib/support/types";
import StateMark from "./StateMark";

export type Row = {
  key: string;
  name: string;
  href?: string;
  isCode: boolean;
  kind: string;
  state: SupportState | undefined;
  /** Lines of the pasted text */
  lines?: number[];
  know?: ReactNode;
  message?: string;
};
export type RowGroup = {
  id?: string;
  title?: string;
  rows: Row[];
  /** On a phone, how many rows stand there before the button that shows the rest */
  start?: number;
};

/** Lets a long name break between its words: transitionFrom Dedicated ConfigServer */
const breakable = (name: string) => name.length < 20 ? name
  : name.split(/(?<=[a-z])(?=[A-Z])/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);

/** The names of settings are longer than a phone is wide: documentdb. enable_ collated_ unique_ indexes */
const breakableNote = (note: string) => note.split(/(?<=[a-z][._])(?=[a-z])|(?<=[a-z]{4})(?=[A-Z][a-z]{2})/)
  .map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);

/** Operators and commands are code. Options such as "Collation" are words. */
export function Name({ name, href, isCode }: { name: string; href?: string; isCode?: boolean }) {
  const face = isCode ? "font-mono text-[0.94em]" : undefined;
  return href
    ? <Link href={href} prefetch={false} className={face ? `link ${face}` : "link"}>{breakable(name)}</Link>
    : face ? <span className={face}>{breakable(name)}</span> : breakable(name);
}

/** The server puts the whole index in front of some messages. What it says comes after that. */
const shorten = (message: string) => message.replace(/^Error in specification \{.*\}:\s*/, "… ");

// The browser drops the meaning of a table whose rows are not laid out as rows, so the roles are written out
/** A name can stand on hundreds of lines */
const shownLines = 5;

// Styles of every row and cell stand once, on the table: with hundreds of cells they would be most of the page
const cells = "[&_.row>*]:align-baseline max-lg:[&_.row>*]:p-0 lg:[&_.row>*]:py-2.5 lg:[&_.row>*]:pr-6 "
  + "max-lg:[&_.row]:flex max-lg:[&_.row]:flex-wrap max-lg:[&_.row]:items-baseline max-lg:[&_.row]:gap-x-4 max-lg:[&_.row]:py-4 [&_.row]:border-b [&_.row]:border-rule";

function Rows({ id, title, rows, start, onLine }: RowGroup & { onLine?: (line: number) => void }) {
  const [all, setAll] = useState(false);
  const columns = onLine ? 5 : 4;
  return (
    <tbody id={id} role="rowgroup" className="max-lg:block">
      {title && (
        <tr role="row" className="max-lg:block">
          <th role="rowheader" scope="rowgroup" colSpan={columns} className="pb-2 pt-10 font-semibold max-lg:block">{title}</th>
        </tr>
      )}
      {rows.map((row, i) => (
        <tr key={row.key} role="row" className={start !== undefined && i >= start && !all ? "row max-lg:[@media(scripting:enabled)]:hidden!" : "row"}>
          <th role="rowheader" scope="row" className="font-semibold max-lg:w-full">
            <Name name={row.name} href={row.href} isCode={row.isCode} />
          </th>
          {onLine && (
            <td role="cell" className="text-[0.9375rem] max-lg:order-3">
              <span className="lg:hidden">Line </span>
              {row.lines?.slice(0, shownLines).map((line, at) => (
                <span key={line}>
                  {at > 0 && ", "}
                  <button type="button" onClick={() => onLine(line)} className="min-h-6 min-w-6 rounded-sm text-left text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-current">
                    <span className="sr-only">Show line </span>{line}
                  </button>
                </span>
              ))}
              {row.lines && row.lines.length > shownLines && ` and ${row.lines.length - shownLines} more`}
            </td>
          )}
          <td role="cell" className="text-[0.9375rem] text-ink-2 max-lg:order-2">{row.kind}</td>
          <td role="cell" className="max-lg:order-1"><StateMark state={row.state} /></td>
          <td role="cell" className="max-lg:order-4 max-lg:w-full">
            {row.know && <p className="max-w-[70ch] max-lg:mt-1.5">{typeof row.know === "string" ? breakableNote(row.know) : row.know}</p>}
            {row.message && (
              <p className="code mt-1 max-w-[78ch] text-[0.875rem] text-ink-2">
                <span className="sr-only">The server answers: </span>{shorten(row.message)}
              </p>
            )}
          </td>
        </tr>
      ))}
      {start !== undefined && rows.length > start && !all && (
        <tr role="row" className="block lg:hidden noscript:hidden">
          <td role="cell" colSpan={columns} className="block pb-6 pt-1">
            <button type="button" onClick={() => setAll(true)} className="min-h-11 font-semibold text-accent">Show {rows.length - start} more</button>
          </td>
        </tr>
      )}
    </tbody>
  );
}

export default function SupportTable({ caption, groups, onLine }: {
  caption: string;
  groups: RowGroup[];
  /** Given for a pasted text: shows that line in the field */
  onLine?: (line: number) => void;
}) {
  return (
    <table role="table" className={`block w-full text-left [overflow-wrap:anywhere] lg:table lg:table-fixed ${cells}`}>
      <caption className="sr-only">{caption}</caption>
      <colgroup className="max-lg:hidden">
        <col className="w-[23%] xl:w-[21%]" />
        {onLine && <col className="w-[8%] xl:w-[7%]" />}
        <col className="w-[14%] xl:w-[11%]" />
        <col className="w-[21%] xl:w-[20%]" />
        <col />
      </colgroup>
      <thead role="rowgroup" className="text-[0.9375rem] text-ink-2 max-lg:sr-only">
        <tr role="row" className="border-b border-control">
          {["Name", ...(onLine ? ["Line"] : []), "Kind", "Answer", "What to know"].map((title) => (
            <th key={title} role="columnheader" scope="col" className="pb-2.5 pr-6 font-semibold">{title}</th>
          ))}
        </tr>
      </thead>
      {groups.filter(({ rows }) => rows.length > 0).map((group) => <Rows key={group.id ?? "rows"} {...group} onLine={onLine} />)}
    </table>
  );
}
