import type { ClipboardEvent } from "react";

/**
 * For code whose lines are blocks that also end in a line break. Browsers may count both, and an
 * extra empty line would cut a command in two, so this takes the text itself.
 */
export function copySelection(event: ClipboardEvent<HTMLPreElement>) {
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || range.collapsed || !event.currentTarget.contains(range.commonAncestorContainer)) return;
  event.clipboardData.setData("text/plain", range.cloneContents().textContent ?? "");
  event.preventDefault();
}
