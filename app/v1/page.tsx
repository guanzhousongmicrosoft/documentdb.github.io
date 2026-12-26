import type { ReactNode } from "react";
import CommandSnippet from "../components/CommandSnippet";
import NavAnchor from "../components/NavAnchor";
import TelemetryNote from "../components/TelemetryNote";
import VersionTracks from "../components/v1/VersionTracks";
import {
  documentdbDiscordUrl,
  documentdbKubernetesOperatorQuickStartUrl,
  documentdbReleaseAnnouncementUrl,
  documentdbVsCodeLocalQuickStartDeepLink,
} from "../services/externalLinks";
import { getMetadata, siteUrl } from "../services/metadataService";

const pageTitle = "DocumentDB 1.0 - Generally Available";
const pageDescription =
  "DocumentDB 1.0 is generally available: the MIT-licensed, MongoDB-compatible document database built on PostgreSQL. Install it with Docker, Linux packages, VS Code, or Kubernetes.";
const baseMetadata = getMetadata({
  title: pageTitle,
  description: pageDescription,
  path: "/v1/",
  extraKeywords: ["DocumentDB 1.0", "release", "GA", "generally available"],
});
// The promoted link gets its own card; every other page keeps the site-wide one.
const socialImage = {
  url: `${siteUrl}/images/social-card-1.0.png`,
  width: 1200,
  height: 630,
  alt: "DocumentDB 1.0, generally available",
};
export const metadata = {
  ...baseMetadata,
  openGraph: { ...baseMetadata.openGraph, url: `${siteUrl}/v1/`, images: [socialImage] },
  twitter: { ...baseMetadata.twitter, images: [socialImage] },
};

const releaseUrl = "https://github.com/documentdb/documentdb/releases/tag/v1.0-0";
const changelogUrl = "https://github.com/documentdb/documentdb/blob/v1.0-0/CHANGELOG.md";
const issuesUrl = "https://github.com/documentdb/documentdb/issues";
const releaseNotesUrl = "/docs/getting-started/release-notes-1.0";
const knownIssuesUrl = `${releaseNotesUrl}#known-issues`;

// Pinned rather than `latest` so this page keeps installing 1.0 after later releases.
const dockerCommand = `docker run -dt --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -v documentdb-data:/data \\
  -e USERNAME='<YOUR_USERNAME>' \\
  -e PASSWORD='<YOUR_PASSWORD>' \\
  ghcr.io/documentdb/documentdb/documentdb-local:pg17-1.0.0`;

const installerCommand = `curl -fsSLo documentdb-install.sh https://documentdb.io/install.sh &&
sudo sh documentdb-install.sh`;

const changes = [
  {
    title: "Security fixes",
    text: "Tighter permission checks for reads and writes, plus SASLprep password validation.",
  },
  {
    title: "Stability",
    text: "Fixes for backend crashes, concurrent index-drop deadlocks and RUM index maintenance. The gateway reports connection and pool failures more clearly.",
  },
  {
    title: "Collation, if you turn it on",
    text: "More operators honor collation. It is off by default, and some operations don't support it yet.",
    link: { label: "Known issues", href: knownIssuesUrl },
  },
  {
    title: "Geospatial queries",
    text: "Proximity queries are right for nearly coincident points and at longitude -180.",
  },
];

const readMore = [
  { title: "DocumentDB 1.0 is here", href: documentdbReleaseAnnouncementUrl },
  { title: "DocumentDB extension for Visual Studio Code 1.0", href: "/blogs/posts/documentdb-for-vs-code-1-0/" },
  { title: "DocumentDB 1.0 on Kubernetes", href: "/blogs/posts/kubernetes-operator-versioning/" },
  { title: "Long-term support or development?", href: "/blogs/posts/versioning/" },
];

const text = "text-pretty text-ink-2 [&_code]:font-mono [&_code]:text-[0.92em] [&_code]:text-ink";
const link = (label: string, href: string) => <NavAnchor className="link" link={{ label, href }} />;

export default function ReleasePage() {
  return (
    <main>
      <div className="wrap pt-10 pb-16 sm:pt-14 lg:pb-24">
        <div className="grid gap-x-14 gap-y-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <h1 className="t-title max-[11rem]:text-[13vw]">DocumentDB 1.0</h1>
          <p className="t-lead max-w-[36rem] xl:pt-1.5">
            The first generally available version focuses on security, stability and correctness.
            Released <time dateTime="2026-10-19">October 19, 2026</time>.
          </p>
        </div>
        <section aria-labelledby="which" className="mt-12 lg:mt-14">
          <h2 id="which" className="t-heading">Which version is for you</h2>
          <p className={`mt-1.5 mb-8 max-w-[42rem] ${text}`}>
            1.0 is one of two tracks. Choose a release to see what it means and how to get it. The policy
            behind the tracks is {link("a proposal under discussion", "https://github.com/documentdb/documentdb/pull/597")}.
          </p>
          <VersionTracks />
        </section>
      </div>

      <section aria-labelledby="run" className="chapter bg-sunken">
        <div className="wrap">
          <h2 id="run" className="t-title">Run 1.0</h2>
          <div className="mt-10 lg:mt-14">
            <Way title="With Docker" intro={<>DocumentDB 1.0 on PostgreSQL 17. Images for PostgreSQL 15 to 18 are published too. With Docker running, replace the user name and password, then run the command. On Windows, run it in WSL.</>}
              more={link("Docker quick start", "/docs/getting-started/docker")}
            >
              <CommandSnippet command={dockerCommand} label="the command that starts DocumentDB 1.0" />
              <TelemetryNote image="1.0" />
            </Way>
            <Way title="On a Linux server" intro={<>Ubuntu 24.04 and EL9, PostgreSQL 17 or 18, amd64 or arm64, from the APT and YUM repositories at documentdb.io. The installer is for a clean host.</>}
              more={link("Commands for apt and dnf", "/packages?method=packages&channel=stable")}
            >
              <p className="mb-2 font-semibold">1.0.0</p>
              <CommandSnippet command={`${installerCommand} --version 1.0.0`} label="the command that installs 1.0.0 on Linux" />
              <p className="mt-6 mb-2 font-semibold">The newest release</p>
              <CommandSnippet command={installerCommand} label="the command that installs the newest release on Linux" />
              <p className={`mt-3 text-[0.9375rem] leading-normal ${text}`}>
                This installs the newest release from the <code>latest</code> channel. Add{" "}
                <code>--version 1.0.0</code> for exactly 1.0.0, which apt and dnf never upgrade, or{" "}
                <code>--stable</code> for the <code>stable</code> channel.
              </p>
            </Way>
            <Way title="From VS Code" intro={<>The DocumentDB extension for Visual Studio Code 1.0 sets up DocumentDB Local for you. Then you can browse, query and copy data between connections.</>}
              more={link("VS Code quick start", "/docs/getting-started/vscode-quickstart")}
            >
              <a href={documentdbVsCodeLocalQuickStartDeepLink} aria-describedby="v1-vscode-caption" className="btn-quiet bg-paper">
                Open setup in VS Code
              </a>
              <p id="v1-vscode-caption" className={`mt-3 text-[0.9375rem] leading-normal ${text}`}>
                Needs Docker running and VS Code on the desktop. If you don&apos;t have it, {link("download it", "https://code.visualstudio.com/")} first.
              </p>
            </Way>
            <Way title="In Kubernetes" intro={<>The DocumentDB Kubernetes Operator 1.1.1 runs DocumentDB 1.0.</>}
              more={link("About the operator", "/kubernetes-operator")}
            >
              <NavAnchor link={{ label: "Deploy on Kubernetes", href: documentdbKubernetesOperatorQuickStartUrl }} className="btn-quiet bg-paper" />
              <p className={`mt-3 text-[0.9375rem] leading-normal ${text}`}>
                The quick start prepares a cluster, installs cert-manager and the operator, and creates your first DocumentDB database.
              </p>
            </Way>
          </div>
        </div>
      </section>

      <div className="wrap chapter space-y-20 lg:space-y-28">
        <section aria-labelledby="changed">
          <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2">
            <h2 id="changed" className="t-title">What changed in 1.0</h2>
            <p className="flex flex-wrap gap-x-6">
              {[
                { label: "Release notes", href: releaseNotesUrl },
                { label: "Full changelog", href: changelogUrl },
                { label: "v1.0-0 on GitHub", href: releaseUrl },
              ].map((item) => <NavAnchor key={item.href} link={item} className="link inline-flex min-h-11 items-center" />)}
            </p>
          </div>
          <dl className="mt-8 grid gap-x-24 lg:mt-12 lg:grid-cols-2">
            {changes.map((change) => (
              <div key={change.title} className="border-t border-rule py-7">
                <dt className="t-subheading">{change.title}</dt>
                <dd className={`mt-1.5 max-w-[34rem] ${text}`}>
                  {change.text}{change.link && <> See the {link("known issues", change.link.href)}.</>}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="moving">
          <h2 id="moving" className="t-title">Moving to 1.0</h2>
          <dl className="mt-8 grid gap-x-16 gap-y-8 sm:grid-cols-2 lg:mt-12">
            <div>
              <dt className="t-subheading">From MongoDB</dt>
              <dd className={`mt-1.5 ${text}`}>Check your app, copy your data, and change the connection string. {link("Move from MongoDB", "/docs/getting-started/move-from-mongodb")} shows each step.</dd>
            </div>
            <div>
              <dt className="t-subheading">From packages, v0.116 or v0.117</dt>
              <dd className={`mt-1.5 ${text}`}>They upgrade in place. Upgrade the whole stack together, as the {link("upgrade steps", "/docs/linux-packages#upgrading")} describe.</dd>
            </div>
            <div>
              <dt className="t-subheading">From an older container</dt>
              <dd className={`mt-1.5 ${text}`}>Start the 1.0 image on a new volume and reload your data. See {link("upgrading the image", "/docs/documentdb-local#upgrading-the-image")}.</dd>
            </div>
            <div>
              <dt className="t-subheading">From a release candidate</dt>
              <dd className={`mt-1.5 ${text}`}>There is no upgrade path. Start from a clean host or volume.</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="more" className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] xl:gap-x-24">
          <h2 id="more" className="t-heading">Read more</h2>
          <div>
            <ul className="border-t border-rule">
              {readMore.map((post) => (
                <li key={post.href} className="border-b border-rule">
                  <NavAnchor link={{ label: post.title, href: post.href }} className="block py-3.5 font-semibold text-accent hover:underline active:text-accent-press" />
                </li>
              ))}
            </ul>
            <p className={`mt-6 ${text}`}>
              Try 1.0 with a workload that matters to you, and tell the project what you find: {link("report an issue", issuesUrl)} or {link("join Discord", documentdbDiscordUrl)}.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

/** One way to run it: what it is on the left, how to do it on the right */
function Way({ title, intro, more, children }: { title: string; intro: ReactNode; more: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-5 border-t border-rule py-10 last:pb-0 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] xl:gap-x-24">
      <div>
        <h3 className="t-heading">{title}</h3>
        <p className={`mt-2 ${text}`}>{intro}</p>
        <p className="mt-3">{more}</p>
      </div>
      <div className="min-w-0 lg:pt-1.5">{children}</div>
    </section>
  );
}
