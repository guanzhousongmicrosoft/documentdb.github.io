"use client";

import { useCallback, useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent } from "react";
import type { SearchResults } from "../../lib/search/score";
import { withBasePath } from "../../services/sitePath";
import Icon from "../Icon";
import { fieldFrame, fieldInput } from "./fieldFrame";
import type { SearchPanelHandle, SearchPanelProps } from "./SearchPanel";

type Props = {
  /** Passed by the dialog, which has loaded it already. A field on a page fetches it on first use. */
  Panel?: ComponentType<SearchPanelProps>;
  placeholder?: string;
  onClose?: () => void;
  onResults?: (results: SearchResults | null) => void;
};

const loadPanel = () => import("./SearchPanel");

/**
 * The search field and its list of results. In the dialog the list is always there;
 * on a page it drops down once there is something to search for. Without JavaScript
 * the form sends the query to the search page.
 */
export default function SearchBox({ Panel: readyPanel, placeholder = "Search guides and reference", onClose, onResults }: Props) {
  const inDialog = Boolean(readyPanel);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<SearchPanelHandle>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(inDialog);
  const [activeId, setActiveId] = useState<string>();
  const [LoadedPanel, setLoadedPanel] = useState<ComponentType<SearchPanelProps> | null>(null);

  const Panel = readyPanel ?? LoadedPanel;
  const showPanel = Panel !== null && (inDialog || (open && query.trim() !== ""));

  const prepare = useCallback(() => {
    if (!inDialog) loadPanel().then((loaded) => setLoadedPanel(() => loaded.default), () => {});
  }, [inDialog]);

  // Someone may have typed before the page became interactive
  useEffect(() => {
    if (!input.current?.value) return;
    setQuery(input.current.value);
    setOpen(true);
    prepare();
  }, [prepare]);

  const change = (text: string) => {
    setQuery(text);
    setOpen(true);
    prepare();
    if (!text) onResults?.(null);
  };

  const refill = (text: string) => {
    change(text);
    input.current?.focus();
  };

  const close = useCallback(() => {
    if (onClose) onClose();
    else setOpen(false);
  }, [onClose]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter also ends a word in Japanese, Chinese and Korean input
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!showPanel) {
        setOpen(true);
        return;
      }
      event.preventDefault();
      panel.current?.move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && showPanel && panel.current?.choose()) {
      event.preventDefault();
    } else if (event.key === "Escape" && !inDialog && showPanel) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div
      className={inDialog ? "flex min-h-0 flex-1 flex-col" : "relative"}
      onBlur={(event) => {
        if (!inDialog && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <form
        action={withBasePath("/search/")}
        role="search"
        className={inDialog
          ? "flex h-[3.75rem] shrink-0 items-center gap-3 border-b border-rule pl-4 pr-2"
          : fieldFrame}
      >
        <Icon name="search" className="h-5 w-5 text-ink-3 max-[20rem]:hidden" />
        <input
          ref={input}
          name="q"
          type="text"
          value={query}
          onChange={(event) => change(event.target.value)}
          onFocus={prepare}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoFocus={inDialog}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          role="combobox"
          aria-label="Search the site"
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls={showPanel ? listId : undefined}
          aria-activedescendant={showPanel ? activeId : undefined}
          className={fieldInput}
        />
        {query ? (
          <button
            type="button"
            onClick={() => refill("")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-2 hover:text-ink max-[20rem]:hidden"
          >
            <Icon name="close" className="h-4 w-4" />
            <span className="sr-only">Clear the search field</span>
          </button>
        ) : null}
        {inDialog ? (
          <button type="button" onClick={close} className="min-h-11 shrink-0 rounded-md px-3 text-[0.9375rem] font-medium text-accent">
            Close
          </button>
        ) : null}
      </form>

      {showPanel ? (
        <div
          data-scroll
          className={`overflow-y-auto overscroll-contain p-2 ${inDialog
            ? "min-h-0 flex-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            : "absolute inset-x-0 top-full z-30 mt-2 max-h-[min(28rem,60vh)] rounded-xl border border-rule bg-raised shadow-menu"}`}
        >
          <Panel
            ref={panel}
            listId={listId}
            query={query}
            onActive={setActiveId}
            onQuery={refill}
            onFollow={close}
            onResults={onResults}
          />
        </div>
      ) : null}
    </div>
  );
}
