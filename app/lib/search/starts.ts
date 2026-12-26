import { headingAnchor } from "../docsAnchors";

/** Shown before anything is typed: the jobs people most often come to the docs for */
export const startingPoints = [
  { title: "Move from MongoDB", path: "Guides, Move from MongoDB", url: "/docs/getting-started/move-from-mongodb/" },
  { title: "See what works and what does not", path: "Compatibility", url: "/compatibility/" },
  { title: "Run it with Docker", path: "Guides, Docker Quick Start", url: "/docs/getting-started/docker/" },
  { title: "Install on Ubuntu", path: "Guides, Linux Packages Quick Start", url: "/docs/getting-started/packages/" },
  { title: "Look up an aggregation operator", path: "Reference, Operators, Aggregation", url: "/docs/reference/operators/aggregation/" },
  {
    title: "Fix a connection problem",
    path: "Guides, Docker Quick Start, Troubleshooting",
    url: `/docs/getting-started/docker/#${headingAnchor("Troubleshooting and debugging")}`,
  },
];
