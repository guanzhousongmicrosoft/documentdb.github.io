import Link from "next/link";
import { documentdbReleasePageUrl } from "../services/externalLinks";

export default function AnnouncementBar() {
  return (
    <aside aria-label="Announcement" className="no-print">
      <Link href={documentdbReleasePageUrl} className="group block bg-sunken text-[0.9375rem] text-ink-2">
        <span className="wrap flex min-h-11 flex-wrap items-center gap-x-2 py-1.5">
          DocumentDB 1.0 is here.{" "}
          <span className="link group-hover:decoration-current">See what&apos;s new</span>
        </span>
      </Link>
    </aside>
  );
}
