"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./oneDocument.module.css";
import { pieceOf, tables, type Cell, type TableData } from "./oneDocumentData";

type Link = { d: string; ends: [number, number][] };

/** Elbow lines in the margin: out of the row with the key, along, and into the row it points at */
function drawLinks(root: HTMLElement): Link[] {
  const origin = root.getBoundingClientRect();
  const margin = parseFloat(getComputedStyle(root).paddingLeft);
  const middle = (element: Element) => {
    const { top, height } = element.getBoundingClientRect();
    return Math.round(top + height / 2 - origin.top);
  };

  return [...root.querySelectorAll<HTMLElement>("[data-points-to]")].flatMap((key) => {
    const from = key.closest("table")?.getBoundingClientRect();
    const target = root.querySelector(`[data-table="${key.dataset.pointsTo}"]`);
    const targetKey = target?.querySelector("[data-row-key]");
    if (!from || !target || !targetKey) return [];
    const to = target.getBoundingClientRect();
    // A key in the last column leaves on the right
    const right = key.closest("td")?.nextElementSibling === null;
    const edge = (box: DOMRect) => (right ? box.right : box.left) - origin.left;
    const away = right ? 1 : -1;
    const start = edge(from) + away * margin * 0.34;
    const end = edge(to) + away * margin * 0.34;
    const lane = right ? Math.max(edge(from), edge(to)) + margin * 0.86 : Math.min(edge(from), edge(to)) - margin * 0.86;
    const [y1, y2] = [middle(key), middle(targetKey)];
    const bend = Math.min(8, margin * 0.4) * -away;
    const rise = Math.abs(bend);
    return [{
      d: `M${start} ${y1}H${lane + bend}Q${lane} ${y1} ${lane} ${y1 - rise}V${y2 + rise}Q${lane} ${y2} ${lane + bend} ${y2}H${end}`,
      ends: [[start, y1], [end, y2]],
    }];
  });
}

function CellText({ cell, rowKey }: { cell: Cell; rowKey: boolean }) {
  if ("key" in cell) {
    return <span className={styles.still} data-points-to={cell.pointsTo} data-row-key={rowKey || undefined}>{cell.key}</span>;
  }
  const { place, parts } = cell.field;
  return parts.map((part, index) => (
    <span key={part}>
      {index > 0 && " "}
      <span className={styles.piece} data-piece={pieceOf(place, index)} data-row-key={rowKey || undefined}>{part}</span>
    </span>
  ));
}

// The roles are spelled out because the phone layout of the first table changes `display`, which would drop them
function Table({ table }: { table: TableData }) {
  return (
    <div className={styles.table} data-table={table.name}>
      <table role="table" aria-label={table.name}>
        <caption role="none" aria-hidden="true" className={styles.still}>{table.name}</caption>
        <thead role="rowgroup">
          <tr role="row" className={styles.still}>
            {table.columns.map(({ name, numeric }) => (
              <th key={name} role="columnheader" scope="col" data-column={name} data-numeric={numeric}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {table.rows.map((row, index) => (
            <tr key={index} role="row">
              {row.map((cell, column) => {
                const { name, numeric } = table.columns[column];
                return (
                  <td key={name} role="cell" data-column={name} data-numeric={numeric}>
                    <CellText cell={cell} rowKey={name === "id"} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function OneDocumentTables({ hidden }: { hidden: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<Link[]>([]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setLinks(drawLinks(element)));
    observer.observe(element);
    for (const table of element.querySelectorAll("table")) observer.observe(table);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={root} className={`${styles.form} ${styles.tables}`} data-form="tables" inert={hidden} aria-hidden={hidden}>
      {tables.map((table) => <Table key={table.name} table={table} />)}
      <svg className={`${styles.links} ${styles.still}`} aria-hidden="true">
        {links.map(({ d, ends }) => (
          <g key={d}>
            <path d={d} />
            {ends.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="3" />)}
          </g>
        ))}
      </svg>
    </div>
  );
}
