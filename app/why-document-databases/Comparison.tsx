const cellsOf = (row: string) => row.split("|").slice(1, -1).map((cell) => cell.trim());
const isBold = (cell: string) => /^\*\*.*\*\*$/.test(cell);

/**
 * A Markdown table that compares things, one per row, in plain and bold text.
 * On a phone each row becomes a block: its first cell is the heading, and the
 * others stand under it with the name of their column. The roles keep it a
 * table for screen readers, whatever its parts are displayed as.
 */
export default function Comparison({ source }: { source: string }) {
  const [head, , ...rows] = source.trim().split("\n").map(cellsOf);
  return (
    <div className="prose">
      <div className="table-scroll max-sm:border-t max-sm:border-rule">
        <table className="table" role="table">
          <thead role="rowgroup" className="max-sm:sr-only">
            <tr role="row">{head.map((name) => <th key={name} scope="col" role="columnheader">{name}</th>)}</tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {rows.map((cells) => (
              <tr key={cells[0]} role="row" className="max-sm:block max-sm:border-b max-sm:border-rule max-sm:py-4">
                {cells.map((cell, index) => (
                  <td key={head[index]} role="cell" className={`max-sm:block max-sm:border-0! max-sm:p-0! ${index ? "max-sm:mt-2.5!" : "max-sm:text-[1.0625rem]"}`}>
                    {index > 0 && <span aria-hidden="true" className="block text-[0.875rem] text-ink-2 sm:hidden">{head[index]}</span>}
                    {isBold(cell) ? <strong>{cell.slice(2, -2)}</strong> : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
