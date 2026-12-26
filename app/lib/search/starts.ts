import { headingAnchor } from "../docsAnchors";

/** Shown before anything is typed: the jobs people most often come to the docs for */
export const startingPoints = [
  { title: "Run it with Docker", path: "Guides, Docker Quick Start", url: "/docs/getting-started/docker/" },
  { title: "Install on Ubuntu", path: "Guides, Linux Packages Quick Start", url: "/docs/getting-started/packages/" },
  { title: "Connect from Python", path: "Guides, Python Quick Start", url: "/docs/getting-started/python-setup/" },
  { title: "Connect from Node.js", path: "Guides, Node.js Quick Start", url: "/docs/getting-started/nodejs-setup/" },
  { title: "Look up an aggregation operator", path: "Reference, Operators, Aggregation", url: "/docs/reference/operators/aggregation/" },
  {
    title: "Fix a connection problem",
    path: "Guides, Docker Quick Start, Troubleshooting",
    url: `/docs/getting-started/docker/#${headingAnchor("Troubleshooting and debugging")}`,
  },
];
