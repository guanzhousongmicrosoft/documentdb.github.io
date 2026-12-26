import type { Element } from "hast";
import Link from "next/link";
import { Fragment, isValidElement, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { resolveMarkdownLink } from "../lib/markdownLinks";
import { withBasePath } from "../services/sitePath";
import Code from "./Code";
import remarkDocs from "./docs/remarkDocs";

type MarkdownProps = {
  content: string;
  sourcePath: string;
  /** Lets the reader copy the address of a section from its heading */
  linkHeadings?: boolean;
};

type HeadingProps = ComponentProps<"h2"> & ExtraProps & { "data-alias"?: string };

const remarkPlugins = [remarkGfm, remarkDocs];

function heading(Tag: "h2" | "h3", linked: boolean) {
  return function Heading({ children, id, "data-alias": alias }: HeadingProps) {
    return (
      <Tag id={id} className="group">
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

/** Short names stay in one piece unless the text is very large. Long paths and signatures break where their parts meet. */
function InlineCode({ children }: { children?: ReactNode }) {
  if (typeof children !== "string") return <code>{children}</code>;
  if (children.length <= longestWholeCode) return <code className="min-[20rem]:whitespace-nowrap">{children}</code>;
  return (
    <code>
      {children.split(/(?<=[(/=@])(?![(/=@])/).map((part, index) => <Fragment key={index}>{index ? <wbr /> : null}{part}</Fragment>)}
    </code>
  );
}

const manyColumns = 5;

/** A table with many columns keeps room for sentences and scrolls inside its frame, also by keyboard */
function Table({ children, node }: { children?: ReactNode } & ExtraProps) {
  const cells = (parent?: Element) => (parent?.children ?? []).filter((child): child is Element => child.type === "element");
  const columns = cells(cells(cells(node)[0])[0]).length;
  if (columns < manyColumns) return <div className="table-scroll"><table className="table">{children}</table></div>;
  return (
    <>
      <p className="mb-0! text-[0.9375rem] text-ink-2">Scroll sideways to see all {columns} columns.</p>
      <div className="table-scroll" role="region" aria-label="Wide table" tabIndex={0}>
        <table className="table min-w-[78rem] [&_td:last-child]:min-w-[26rem]">{children}</table>
      </div>
    </>
  );
}

function Note({ children, "data-kind": kind }: ComponentProps<"blockquote"> & { "data-kind"?: string }) {
  return (
    <div className="note" data-kind={kind} role="note">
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
export default function Markdown({ content, sourcePath, linkHeadings = false }: MarkdownProps) {
  const components: Components = {
    h2: heading("h2", linkHeadings),
    h3: heading("h3", linkHeadings),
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
