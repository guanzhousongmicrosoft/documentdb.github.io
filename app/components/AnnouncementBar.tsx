"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** For people who arrive on a page in the middle of the site. The home page says it itself. */
export default function AnnouncementBar() {
  if (usePathname() === "/") return null;
  return (
    <aside aria-label="Announcement" className="no-print">
      <Link href="/#check" className="group block bg-sunken text-[0.9375rem] text-ink-2">
        <span className="wrap flex min-h-11 flex-wrap items-center gap-x-2 py-1.5">
          Moving from MongoDB?{" "}
          <span className="link group-hover:decoration-current">Check your app first</span>
        </span>
      </Link>
    </aside>
  );
}
