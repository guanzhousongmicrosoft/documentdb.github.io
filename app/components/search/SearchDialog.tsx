"use client";

import { useCallback, useEffect, useRef } from "react";
import SearchBox from "./SearchBox";
import SearchPanel from "./SearchPanel";

/** Opens as soon as it is rendered. `onClosed` runs after the browser has put focus back. */
export default function SearchDialog({ onClosed }: { onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, [close]);

  return (
    <dialog
      ref={dialog}
      aria-label="Search"
      onClose={onClosed}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="mx-auto mt-[10vh] max-h-[min(42rem,80vh)] w-[min(40rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden rounded-[0.875rem] border border-rule bg-raised text-ink shadow-menu backdrop:bg-black/40 open:flex max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:rounded-none max-sm:border-0"
    >
      <SearchBox Panel={SearchPanel} onClose={close} />
      <p aria-hidden="true" className="hidden shrink-0 gap-5 border-t border-rule px-5 py-2.5 text-sm text-ink-3 sm:flex">
        <span><kbd className="font-mono">↑↓</kbd> to move</span>
        <span><kbd className="font-mono">↵</kbd> to open</span>
        <span><kbd className="font-mono">esc</kbd> to close</span>
      </p>
    </dialog>
  );
}
