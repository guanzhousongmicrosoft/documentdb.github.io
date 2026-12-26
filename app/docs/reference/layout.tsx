import type { Metadata } from "next";
import DocsShell from "../../components/docs/DocsShell";
import { referenceTypes } from "../../components/docs/library";
import Index from "../../components/Index";
import { getMetadata } from "../../services/metadataService";

export const metadata: Metadata = getMetadata({
  title: "DocumentDB MQL Reference",
  description: "MongoDB Query Language (MQL) reference for DocumentDB.",
  extraKeywords: ["reference"],
});

export default function ReferenceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const types = referenceTypes().map(({ title, href, categories }) => ({
    title,
    href,
    categories: categories.map((category) => ({
      title: category.title,
      href: category.href,
      items: category.items.map((item): [string, string] => [item.title, item.href.slice(category.href.length + 1)]),
    })),
  }));
  return <DocsShell navigation={<Index types={types} />}>{children}</DocsShell>;
}
