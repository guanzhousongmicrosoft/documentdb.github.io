"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
// The Jekyll layout renders the same file
import footer from "../../blogs/_data/footer.json";
import { withBasePath } from "../services/sitePath";
import NavAnchor, { type SiteLink } from "./NavAnchor";

const siteMap: { title: string; links: SiteLink[] }[] = footer.columns;
const { copyright, policies } = footer;

export default function SiteFooter() {
  // The campaign page is always dark and fits one screen, so it keeps only the legal line
  const isLandingPage = usePathname()?.startsWith("/campaigns/landing");
  if (isLandingPage) {
    return (
      <footer className="border-t border-neutral-700 bg-neutral-900">
        <div className="px-4 py-4 text-center">
          <p className="text-sm text-neutral-400">
            {copyright} {policies}{" "}
            <a href="https://lfprojects.org" className="underline underline-offset-2">https://lfprojects.org</a>.
          </p>
        </div>
      </footer>
    );
  }

  return (
    <footer className="no-print border-t border-rule bg-sunken text-[0.9375rem]">
      <div className="wrap py-14 lg:py-20">
        <nav aria-label="Site map" className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-6">
          {siteMap.map(({ title, links }) => {
            const id = `site-map-${title.toLowerCase().replace(" ", "-")}`;
            return (
              <div key={title}>
                <p id={id} className="font-display text-[1.0625rem] font-bold">{title}</p>
                <ul aria-labelledby={id} className="mt-1.5 lg:mt-3">
                  {links.map((link) => (
                    <li key={link.href}>
                      <NavAnchor link={link} className="flex min-h-11 items-center text-ink-2 hover:text-ink hover:underline hover:underline-offset-4 lg:min-h-9" />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="mt-12 flex flex-col gap-x-10 gap-y-5 border-t border-rule pt-8 md:flex-row md:items-center lg:mt-16">
          <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2 self-start font-display text-[1.1875rem] font-bold tracking-tight max-[11rem]:text-[1rem] md:self-center">
            <Image src={withBasePath("/images/documentdb-logo-128.png")} alt="" width={32} height={32} unoptimized className="h-8 w-8" />
            DocumentDB
          </Link>
          <p className="max-w-[44rem] text-pretty text-[0.875rem] text-ink-3 [overflow-wrap:anywhere]">
            {copyright} {policies}{" "}
            <a href="https://lfprojects.org" className="link">https://lfprojects.org</a>.
          </p>
        </div>
      </div>
    </footer>
  );
}
