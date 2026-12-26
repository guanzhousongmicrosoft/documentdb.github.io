"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

type MovedNoticeProps = {
  /** Where this page's content now lives. */
  href: string;
  /** Human-readable name of the destination page. */
  title: string;
};

/**
 * Stands in for a page whose content has been superseded by another page.
 *
 * The obvious implementation is `redirect()` in the server component, and this
 * replaces exactly that. It cannot work here: the site is exported as static
 * HTML (`output: "export"`), so there is no server to issue a 3xx, and Next
 * renders the thrown redirect as an error document instead. The result was a
 * page that returned HTTP 200 with an empty `__next_error__` body while still
 * being listed in sitemap.xml and linked from two live pages, so both readers
 * and crawlers hit a dead end.
 *
 * Rendering real markup serves both: a crawler sees a working link to the
 * replacement, and a reader who followed a bookmark is forwarded once the
 * bundle hydrates.
 */
export default function MovedNotice({ href, title }: MovedNoticeProps) {
  const router = useRouter();

  useEffect(() => {
    router.replace(href);
  }, [href, router]);

  return (
    <main className="wrap min-h-[60vh] pb-24 pt-10 sm:pt-14">
      <h1 className="t-title">This page has moved</h1>
      <p className="t-lead mt-5 max-w-[34rem]">
        You can now read this in the {title}. It should open by itself in a moment.
      </p>
      <Link href={href} className="btn mt-8">
        Open the {title}
      </Link>
    </main>
  );
}
