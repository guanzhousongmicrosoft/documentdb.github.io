"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { withBasePath } from "../../services/sitePath";
import Icon from "../Icon";

const loadDialog = () => import("./SearchDialog");
const preload = () => {
  loadDialog().catch(() => {});
};

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement
    && (target.isContentEditable || target.matches("input, textarea, select"));
}

/** Opens search. The dialog is fetched the first time; until then, and without JavaScript, the form goes to the search page. */
export default function SearchButton() {
  const button = useRef<HTMLButtonElement>(null);
  const [Dialog, setDialog] = useState<ComponentType<{ onClosed: () => void }> | null>(null);
  const [open, setOpen] = useState(false);

  const openSearch = useCallback(() => {
    loadDialog().then(
      (loaded) => {
        setDialog(() => loaded.default);
        setOpen(true);
      },
      () => window.location.assign(withBasePath("/search/")),
    );
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
      const commandK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
      if ((!slash && !commandK) || event.defaultPrevented || isTyping(event.target) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      openSearch();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openSearch]);

  const onClosed = () => {
    setOpen(false);
    // Opened from the keyboard, or in a browser that does not focus clicked buttons
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <form
        action={withBasePath("/search/")}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          openSearch();
        }}
      >
        <button
          ref={button}
          type="submit"
          aria-haspopup="dialog"
          aria-keyshortcuts="/ Meta+K Control+K"
          onPointerEnter={preload}
          onFocus={preload}
          className="flex h-11 w-11 items-center justify-center gap-2 rounded-lg text-ink-2 hover:text-ink md:h-10 md:w-72 md:justify-start md:border md:border-control md:px-3 lg:w-40 xl:w-72"
        >
          <Icon name="search" className="h-5 w-5 md:h-[1.125rem] md:w-[1.125rem]" />
          {/* From lg to xl the links of the toolbar need the room */}
          <span className="sr-only text-[0.9375rem] md:not-sr-only">Search<span className="lg:sr-only xl:not-sr-only"> docs, errors, operators</span></span>
          <kbd className="ml-auto hidden font-mono text-sm text-ink-3 md:block" aria-hidden="true">/</kbd>
        </button>
      </form>
      {open && Dialog ? <Dialog onClosed={onClosed} /> : null}
    </>
  );
}
