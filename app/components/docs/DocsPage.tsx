import Link from "next/link";
import type { ReactNode } from "react";
import Breadcrumb, { type Crumb } from "../Breadcrumb";
import type { PageHeading } from "./headings";
import type { DocsPageLink, Neighbours } from "./library";
import OnThisPage from "./OnThisPage";

const fewestHeadings = 3;
/**
 * Remembers a press on Run that comes before the scripts of the page. Example.tsx
 * answers it when it starts. As inner HTML it runs with the first page only.
 */
const earlyPresses = '<script>addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-run]");if(b)b.early=true})</script>';

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Neighbour({ label, page, className = "" }: { label: string; page: DocsPageLink; className?: string }) {
  return (
    <p className={className}>
      <span className="block text-[0.9375rem] text-ink-3">{label}</span>
      <Link href={page.href} className="link inline-block py-1 text-[1.125rem] font-semibold [overflow-wrap:anywhere]">{page.title}</Link>
    </p>
  );
}

/** The parts every article and reference page shares around its text */
export default function DocsPage({ crumbs, headings = [], neighbours: { previous, next } = {}, edit, modified, appliesTo, children }: {
  crumbs: Crumb[];
  headings?: PageHeading[];
  neighbours?: Neighbours;
  edit?: string;
  modified?: string;
  appliesTo?: string;
  children: ReactNode;
}) {
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-x-12">
      {headings.length >= fewestHeadings ? <OnThisPage headings={headings} afterSection className="xl:col-start-2" /> : null}
      <div className="min-w-0 pt-6 lg:pt-10 xl:col-start-1 xl:row-start-1">
        <Breadcrumb items={crumbs} />
        <div hidden dangerouslySetInnerHTML={{ __html: earlyPresses }} />
        <article>{children}</article>
        {edit ? (
          <footer className="mt-16 max-w-[44rem] border-t border-rule pt-6 lg:mt-20">
            {previous || next ? (
              <nav aria-label="Next and previous page" className="mb-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {previous ? <Neighbour label="Previous" page={previous} /> : null}
                {next ? <Neighbour label="Next" page={next} className="sm:col-start-2 sm:text-right" /> : null}
              </nav>
            ) : null}
            <p className="flex flex-wrap items-center gap-x-6 text-[0.9375rem] text-ink-3">
              <a href={edit} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-11 items-center">Edit this page on GitHub</a>
              {modified ? <span>Last updated <time dateTime={modified}>{dateFormat.format(new Date(modified))}</time></span> : null}
              {appliesTo ? <span>{appliesTo}</span> : null}
            </p>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
