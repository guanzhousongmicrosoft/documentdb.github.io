export const searchGroups = ["Guides", "Reference", "Samples", "News"] as const;
export type SearchGroup = (typeof searchGroups)[number];

export type SearchSection = {
  title: string;
  /** Fragment on the page. Empty when the section has no id of its own. */
  anchor: string;
  text: string;
};

export type SearchPage = {
  title: string;
  /** Site path with a trailing slash and no base path, or a full URL for pages elsewhere */
  url: string;
  group: SearchGroup;
  path: string;
  description: string;
  /** Other names people type for this page */
  aliases?: string[];
  text?: string;
  sections?: SearchSection[];
};
