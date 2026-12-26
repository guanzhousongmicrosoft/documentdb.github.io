import Link from "next/link";
import type { ReactNode } from "react";
import { withBasePath } from "../services/sitePath";

export type SiteLink = { label: string; href: string; section?: string };

export const isExternal = (href: string) => /^https?:\/\//.test(href);
// Jekyll builds these sections, so they are not Next.js routes
const isJekyll = (link: SiteLink) => Boolean(link.section) || /^\/(blogs|announcements)\//.test(link.href);

type Props = {
  link: SiteLink;
  className?: string;
  onClick?: () => void;
  current?: boolean;
  children?: ReactNode;
};

/** One link component for Next.js routes, Jekyll pages, in-page anchors and other sites */
export default function NavAnchor({ link, className, onClick, current, children }: Props) {
  const content = children ?? link.label;
  const shared = { className, onClick, "aria-current": current ? ("page" as const) : undefined };
  if (isExternal(link.href)) {
    return <a href={link.href} target="_blank" rel="noopener noreferrer" {...shared}>{content}</a>;
  }
  if (isJekyll(link) || link.href.startsWith("#")) {
    return <a href={withBasePath(link.href)} {...shared}>{content}</a>;
  }
  return <Link href={link.href} {...shared}>{content}</Link>;
}
