import Link from "next/link";
import type { ComponentProps } from "react";
import { withBasePath } from "../../services/sitePath";
import { isExternal } from "../NavAnchor";

/** A link to a search result, which can be a page of this app, a Jekyll page or another site */
export default function ResultLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  if (isExternal(href)) return <a href={href} target="_blank" rel="noopener noreferrer" {...props} />;
  if (/^\/(blogs|announcements)\//.test(href)) return <a href={withBasePath(href)} {...props} />;
  return <Link href={href} prefetch={false} {...props} />;
}
