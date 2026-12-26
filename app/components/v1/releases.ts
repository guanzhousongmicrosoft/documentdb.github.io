// Releases since 1.0, from the release notes, the changelog, and the versioning post
export type ReleaseId = "1.0" | "1.1" | "1.2" | "1.3";

export type Release = {
  id: ReleaseId;
  track: "support" | "development";
  /** Calendar day, YYYY-MM-DD. A release that was skipped has none. */
  day?: string;
  title: string;
  text: string[];
  notes?: string;
  image?: string;
  installer?: { flag: string; note: string };
  /** Where this page has the full steps for it */
  steps?: string;
};

export const tracks = {
  support: { name: "Long-term support", rule: "Patches only" },
  development: { name: "Development", rule: "Each release replaces the last" },
};

export const releases: Release[] = [
  {
    id: "1.0",
    track: "support",
    day: "2026-10-19",
    title: "1.0 stays the same",
    text: [
      "Choose it if you want fixes and no new features. It gets patches, such as 1.0-1. Security fixes are always included, other fixes case by case. Read its known issues in the release notes first.",
      "Support ends three months after the next major version. The project aims for one of those each year.",
    ],
    notes: "/docs/getting-started/release-notes-1.0",
    image: "pg17-1.0.0",
    installer: { flag: "--version 1.0.0", note: "Installs exactly 1.0.0, which apt and dnf never upgrade." },
    steps: "#run",
  },
  {
    id: "1.1",
    track: "development",
    title: "1.1 was skipped",
    text: ["There is nothing to install. Its changes are part of 1.2."],
  },
  {
    id: "1.2",
    track: "development",
    day: "2026-11-12",
    title: "1.2 has been replaced",
    text: [
      "On the development track a release is deprecated as soon as the next one is out. If you run 1.2, move to 1.3.",
    ],
    notes: "/docs/getting-started/release-notes-1.2",
    image: "pg17-1.2.0",
    installer: { flag: "--version 1.2.0", note: "Installs exactly 1.2.0, which apt and dnf never upgrade." },
  },
  {
    id: "1.3",
    track: "development",
    day: "2026-12-21",
    title: "1.3 is the newest",
    text: [
      "Choose it if you want new features and can update often. Every fix arrives in the next release, so plan to move when 1.4 comes out.",
      "You can go from 1.0 to 1.3 directly, but not back: 1.0 does not run correctly on data that 1.3 has updated.",
    ],
    notes: "/docs/getting-started/release-notes-1.3",
    image: "pg17-1.3.0",
    installer: { flag: "", note: "Installs from the latest channel, and apt or dnf follow it to new releases." },
  },
];
