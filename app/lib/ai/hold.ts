// On a slow connection the form shows before it works. A script in the HTML then
// keeps the last question, and the search takes it over as soon as it starts.

type HeldElement = HTMLElement & { held?: { question?: string; release: () => void } };

/** Written into the page as text, so it must not refer to anything outside itself */
function hold() {
  const search = document.querySelector<HeldElement>("[data-map]");
  if (!search) return;
  const submit = (event: Event) => {
    event.preventDefault();
    search.held!.question = search.querySelector("input")!.value;
  };
  const choose = (event: Event) => {
    const chosen = (event.target as Element).closest<HTMLElement>("[data-question]");
    if (chosen) search.held!.question = chosen.dataset.question;
  };
  search.addEventListener("submit", submit);
  search.addEventListener("click", choose);
  search.held = {
    release() {
      search.removeEventListener("submit", submit);
      search.removeEventListener("click", choose);
    },
  };
}

export const holdScript = `(${hold.toString()})()`;

/** What was asked before the search started, if anything */
export function takeHeld(search: HTMLElement | null): string | undefined {
  const held = (search as HeldElement | null)?.held;
  if (!held) return undefined;
  held.release();
  delete (search as HeldElement).held;
  return held.question;
}
