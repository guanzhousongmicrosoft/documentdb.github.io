/** How many letters to add, leave out, replace or swap with their neighbour */
export function steps(a: string, b: string): number {
  const table = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      table[i][j] = Math.min(table[i - 1][j] + 1, table[i][j - 1] + 1, table[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) table[i][j] = Math.min(table[i][j], table[i - 2][j - 2] + 1);
    }
  }
  return table[a.length][b.length];
}

/** The closest of the names, or undefined when none is close enough to be meant. Of two, the one as long as what was typed. */
export function closestTo(name: string, names: Iterable<string>): string | undefined {
  const typed = name.toLowerCase();
  let best: { name: string; steps: number } | undefined;
  for (const other of names) {
    const away = steps(typed, other.toLowerCase());
    if (away > Math.max(1, Math.floor(typed.length / 4))) continue;
    const isBetter = !best || away < best.steps || (away === best.steps && other.length === name.length && best.name.length !== name.length);
    if (isBetter) best = { name: other, steps: away };
  }
  return best?.name;
}
