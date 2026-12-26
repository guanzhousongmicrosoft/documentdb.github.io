import Link from "next/link";
import { isValidElement, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { resolveMarkdownLink } from "../lib/markdownLinks";
import { withBasePath } from "../services/sitePath";
import Code from "./Code";
import Breakable from "./docs/Breakable";
import remarkDocs from "./docs/remarkDocs";
import tables from "./docs/table.module.css";

type MarkdownProps = {
  content: string;
  sourcePath: string;
  /** Lets the reader copy the address of a section from its heading */
  linkHeadings?: boolean;
  /** Stands between the title and the text */
  underTitle?: ReactNode;
  /** The text stands under a heading of the page. Its own headings keep their looks and count one level lower. */
  nested?: boolean;
};

type HeadingProps = ComponentProps<"h2"> & ExtraProps & { "data-alias"?: string };

const remarkPlugins = [remarkGfm, remarkDocs];

function heading(Tag: "h2" | "h3", linked: boolean, nested: boolean) {
  return function Heading({ children, id, "data-alias": alias }: HeadingProps) {
    return (
      <Tag id={id} className="group" aria-level={nested ? Number(Tag[1]) + 1 : undefined}>
        {alias ? <span id={alias} className="absolute" /> : null}
        {linked ? (
          <a href={`#${id}`} className="text-inherit">
            {children}
            <span aria-hidden="true" className="ml-[0.3em] font-normal text-accent opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">#</span>
          </a>
        ) : children}
      </Tag>
    );
  };
}

function CodeBlock({ children, page }: { children: ReactNode; page: string }) {
  // The <code> inside is not drawn, only read
  const code = isValidElement<{ children?: ReactNode; className?: string }>(children) ? children.props : {};
  return (
    <Code
      code={String(code.children ?? "").replace(/\n$/, "")}
      language={code.className?.replace("language-", "") || "javascript"}
      page={page}
    />
  );
}

const longestWholeCode = 24;

/** Short names stay in one piece unless the text is very large. Long ones break where their parts meet. */
function InlineCode({ children }: { children?: ReactNode }) {
  if (typeof children !== "string") return <code>{children}</code>;
  if (children.length <= longestWholeCode) return <code className="min-[20rem]:whitespace-nowrap">{children}</code>;
  return <code><Breakable>{children}</Breakable></code>;
}

type TableProps = ComponentProps<"table"> & ExtraProps & { "data-form"?: string };

/** remarkDocs.ts decides which tables change their form where they do not fit */
function Table({ children, role, "data-form": form }: TableProps) {
  return (
    <div className={`table-scroll ${form ? tables.frame : ""}`}>
      <table role={role} className={`table ${tables.table} ${form ? tables[form] : ""}`}>{children}</table>
    </div>
  );
}

function Note({ children, "data-kind": kind }: ComponentProps<"blockquote"> & { "data-kind"?: string }) {
  return (
    // A border instead of a fill: a filled box is code
    <div
      className="note wide"
      data-kind={kind}
      role="note"
    >
      {kind ? <p className="note-title">{kind[0].toUpperCase() + kind.slice(1)}</p> : null}
      {children}
    </div>
  );
}

function MarkdownLink({ href, children, page }: { href?: string; children?: ReactNode; page: string }) {
  const resolved = resolveMarkdownLink(href, page);
  // A rewritten href names a page of this app, so next/link applies the base path itself. Any other
  // root-relative href may be a page Next does not own (/blogs/, /install.sh) and stays a plain link.
  if (resolved && resolved !== href) return <Link href={resolved}>{children}</Link>;
  if (/^https?:\/\//i.test(resolved ?? "")) {
    return <a href={resolved} target="_blank" rel="noopener noreferrer">{children}</a>;
  }
  return <a href={resolved && /^\/(?!\/)/.test(resolved) ? withBasePath(resolved) : resolved}>{children}</a>;
}

/** The documentation's Markdown as reading text. Rendered at build time, so the browser gets only HTML. */
export default function Markdown({ content, sourcePath, linkHeadings = false, underTitle, nested = false }: MarkdownProps) {
  const components: Components = {
    h1: ({ children, id }) => <><h1 id={id}>{children}</h1>{underTitle}</>,
    h2: heading("h2", linkHeadings, nested),
    h3: heading("h3", linkHeadings, nested),
    code: ({ children }) => <InlineCode>{children}</InlineCode>,
    pre: ({ children }) => <CodeBlock page={sourcePath}>{children}</CodeBlock>,
    blockquote: ({ node: _node, ...props }) => <Note {...props} />,
    a: ({ href, children }) => <MarkdownLink href={href} page={sourcePath}>{children}</MarkdownLink>,
    table: Table,
  };
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>{content}</ReactMarkdown>
    </div>
  );
}
