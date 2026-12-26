"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Next.js keeps what a page shows in the browser's history, and ignores entries without it. A plain link to a section, such
 * as #copy, makes one of those: whoever came back to it from another page saw the address change, and the page stay.
 * This gives the new entry what the one before it has, because both show the same page.
 */
export default function SectionHistory() {
  const path = usePathname();

  useEffect(() => {
    let state = window.history.state;
    const remember = () => { state = window.history.state ?? state; };
    const complete = () => {
      if (!window.history.state && state) window.history.replaceState(state, "", window.location.href);
    };
    window.addEventListener("click", remember, true);
    window.addEventListener("hashchange", complete);
    return () => {
      window.removeEventListener("click", remember, true);
      window.removeEventListener("hashchange", complete);
    };
  }, [path]);

  return null;
}
