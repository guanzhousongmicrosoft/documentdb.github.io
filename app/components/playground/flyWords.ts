// When the query changes its language, the words that both versions share move
// from their old place to their new one. That shows, without a sentence about
// it, that the SQL contains the very same question.

type Word = { text: string; left: number; top: number; colour: string };

const LENGTH_MS = 600;
/** The words have landed by this share of the length. After that the text itself takes their place. */
const LANDED = 0.8;
const EASING = "cubic-bezier(0.45, 0, 0.1, 1)";

/** The words in an element, with their places on the screen */
export function wordsIn(element: HTMLElement): Word[] {
  const words: Word[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const colour = getComputedStyle(node.parentElement!).color;
    for (const { 0: text, index } of node.data.matchAll(/[\w$^]+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + text.length);
      const boxes = range.getClientRects();
      // A word that is broken over two lines has no single place
      if (boxes.length === 1) words.push({ text, left: boxes[0].left, top: boxes[0].top, colour });
    }
  }
  return words;
}

/** Moves the words of `before` that also stand in `target`, and fades the rest of `target` in around them */
export function flyWords(before: Word[], target: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = target.getBoundingClientRect();
  const sky = document.createElement("div");
  sky.className = "code pointer-events-none absolute inset-0 text-base tracking-[-0.03em] pointer-fine:text-[0.9375rem] pointer-fine:tracking-normal";
  sky.setAttribute("aria-hidden", "true");
  const waiting = [...before];
  for (const word of wordsIn(target)) {
    const index = waiting.findIndex(({ text }) => text === word.text);
    if (index === -1) continue;
    const [from] = waiting.splice(index, 1);
    const copy = document.createElement("span");
    copy.textContent = word.text;
    copy.className = "absolute whitespace-pre leading-none";
    copy.style.left = `${word.left - box.left}px`;
    copy.style.top = `${word.top - box.top}px`;
    copy.style.lineHeight = "normal";
    sky.append(copy);
    copy.animate(
      [
        { transform: `translate(${from.left - word.left}px, ${from.top - word.top}px)`, color: from.colour, easing: EASING },
        { transform: "none", color: word.colour, opacity: 1, offset: LANDED },
        { transform: "none", color: word.colour, opacity: 0 },
      ],
      { duration: LENGTH_MS, fill: "both" },
    );
  }
  target.parentElement!.append(sky);
  target.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1, offset: 0.95 }, { opacity: 1 }], LENGTH_MS)
    .finished.catch(() => {}).then(() => sky.remove());
}
