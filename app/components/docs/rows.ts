/** Most reference pages are named after what you type. The few that cover several commands have a title instead. */
export const nameFont = (name: string) => (/\s/.test(name) ? "" : "font-mono text-[0.92em]");

/** One entry of a sidebar. The list is pulled out by the padding, so its text lines up with the page's edge. */
export const listEdge = "-ml-3";
export const row = "flex min-h-9 items-center rounded-lg px-3 py-1.5 text-[0.9375rem] leading-snug pointer-coarse:min-h-11";
export const rowState = (current: boolean) =>
  current ? "bg-soft font-semibold text-accent" : "text-ink-2 hover:bg-sunken hover:text-ink";
