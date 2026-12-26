"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import CommandSnippet from "../components/CommandSnippet";
import StaticInstallGuides from "../components/StaticInstallGuides";
import Blueprint from "../components/install/Blueprint";
import DockerSteps from "../components/install/DockerSteps";
import { databaseTools, note, setupColumns, Step, useDockerSetup } from "../components/install/dockerSetup";
import FirstClients from "../components/install/FirstClients";
import { KubernetesSteps, PostgresSteps, VsCodeSteps } from "../components/install/OtherPlaces";
import PlaceList from "../components/install/PlaceList";
import { readAddress, type Place } from "../components/install/places";
import CopyDatabase from "../components/move/CopyDatabase";
import { useKept } from "../components/move/useKept";
import {
  aptTargetLabels,
  aptTargetPgVersions,
  buildAptInstallCommand,
  buildRpmInstallCommand,
  buildSetupCommand,
  rpmTargetLabels,
} from "../lib/packageInstall";
import {
  defaultInstallSelection,
  installQueryKeys,
  installSelectionQuery,
  installSelectionUrlQuery,
  parseInstallSelection,
  releaseHasPackages,
  selectInstallTarget,
  type SelectionResult,
} from "../lib/installSelection";
import { staticChoices } from "../lib/quickStart";
import { useReleaseInfo, type ReleaseChannel } from "../lib/releaseInfo";
import styles from "./packages.module.css";

const dockerCommand = `docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME='<YOUR_USERNAME>' \\
  -e PASSWORD='<YOUR_PASSWORD>' \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest`;

const shellCommand = `mongosh localhost:10260 -u admin -p \\
  --authenticationMechanism SCRAM-SHA-256 \\
  --tls --tlsAllowInvalidCertificates`;

/** The setup wizard makes this user, and asks for its password */
const onServer = { ...staticChoices, user: "admin" };

const packageRoles = [
  { name: "documentdb-N", role: "The complete stack for PostgreSQL major N. Owns that instance's service lifecycle." },
  { name: "postgresql-N-documentdb", role: "PostgreSQL extension files. RPM uses postgresqlN-documentdb." },
  { name: "documentdb-gateway", role: "The wire-protocol gateway your apps and tools connect to." },
  { name: "documentdb-postgresql-tools", role: "Tools for configuration, gateway registration, and user administration." },
  { name: "documentdb-common", role: "The shared setup wizard, service templates, helpers, and optional sample data." },
];

const releasesUrl = "https://github.com/documentdb/documentdb/releases";
const codeText = "[&_code]:font-mono [&_code]:text-[0.92em] [&_code]:text-ink [&_code]:[overflow-wrap:anywhere]";

type State = { place: Place; channel: ReleaseChannel; result: SelectionResult };
const start: State = { place: "docker", channel: "latest", result: { selection: defaultInstallSelection, error: null } };

/** Keeps the choices in the address, beside whatever else is there */
function writeAddress({ place, channel, result }: State) {
  if (!result.selection) return;
  const url = new URL(window.location.href);
  for (const key of [...installQueryKeys, "channel"]) url.searchParams.delete(key);
  const method = place === "packages" ? "packages" : "docker";
  for (const [key, value] of new URLSearchParams(installSelectionUrlQuery({ ...result.selection, method }))) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("method", place);
  if (channel === "stable") url.searchParams.set("channel", "stable");
  window.history.replaceState(null, "", url);
}

function InstallLocation({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [onChange, search]);
  return null;
}

export default function PackagesPage() {
  const latest = useReleaseInfo("latest");
  const stable = useReleaseInfo("stable");
  const [state, setState] = useState<State>(start);
  const [database, setDatabase] = useKept("database", "");
  const setup = useDockerSetup();
  const page = useRef<HTMLElement>(null);
  const early = useRef<Place | null>(null);
  const readSearch = useCallback((search: string) => {
    const address = readAddress(search);
    const place = early.current;
    early.current = null;
    if (!place) return setState(address);
    // What the visitor chose while the page was loading is newer than the address
    const { result } = address;
    const chosen: State = { ...address, place, result: { selection: result.selection ?? result.recovery, error: null } };
    setState(chosen);
    writeAddress(chosen);
  }, []);

  const { place, channel, result } = state;
  const { error } = result;
  // A broken link still shows the place it asked for, with commands withheld
  const selection = result.selection ?? result.recovery;
  const { packages } = selection;

  function choose(next: Partial<State>) {
    const chosen = { ...state, ...next };
    setState(chosen);
    writeAddress(chosen);
  }

  function leaveError() {
    choose({ result: { selection, error: null } });
    // The button goes away with the message, so the keyboard goes back to the place it has settled on
    page.current!.querySelector<HTMLElement>('input[name="place"]:checked')?.focus();
  }

  function changePackages(key: "pg" | "arch", value: string) {
    const params = new URLSearchParams(installSelectionQuery({ ...selection, method: "packages" }));
    params.set(key, value);
    choose({ result: parseInstallSelection(params.toString()) });
  }

  return (
    <main ref={page} className={`pt-8 sm:pt-10 ${styles.page}`}>
      <Suspense fallback={null}>
        <InstallLocation onChange={readSearch} />
      </Suspense>
      <h1 className={`wrap t-title ${styles.title}`}>Install DocumentDB</h1>
      <div className={`wrap mt-6 mb-8 ${styles.places}`}>
        <PlaceList
          value={place}
          onChange={(next) => choose({ place: next, result: { selection, error: null } })}
          onEarlyChoice={(next) => {
            early.current = next;
          }}
        />
      </div>

      <section aria-label="Steps" className="bg-sunken pt-8 pb-12">
        <noscript>
          <div className="wrap"><StaticInstallGuides dockerCommand={dockerCommand} /></div>
        </noscript>
        <div className="wrap noscript:hidden">
          {error ? (
            <div role="alert" className="max-w-[42rem]">
              <h2 className="t-heading">These settings are not available</h2>
              <p className="mt-2 text-pretty text-ink-2">{error}</p>
              <button type="button" onClick={leaveError} className="btn mt-6">
                {place === "packages" ? "Use supported Linux package settings" : "Show the Docker steps"}
              </button>
            </div>
          ) : (
            <>
              <h2 className="sr-only">Steps</h2>
              {place === "docker" && <DockerSteps setup={setup} tag={latest.release.tagName} />}
              {place === "vscode" && <VsCodeSteps />}
              {place === "packages" && linuxSteps()}
              {place === "postgresql" && <PostgresSteps />}
              {place === "kubernetes" && <KubernetesSteps />}
            </>
          )}
        </div>
      </section>

      <div className={`wrap mt-12 lg:mt-6 lg:mb-8 ${styles.drawing}`}>
        <h2 className="t-heading mb-5 lg:hidden">What you get</h2>
        <Blueprint place={place} pg={packages.pg} />
      </div>

      <div className="wrap chapter space-y-20 lg:space-y-28">
        <section aria-labelledby="upgrade" className={setupColumns}>
          <h2 id="upgrade" className="t-heading">Already running it</h2>
          <div className="grid gap-x-16 gap-y-10 md:grid-cols-2">
            <div>
              <h3 className="t-subheading">From packages</h3>
              <p className="mt-1.5 text-pretty text-ink-2">
                Back up your data before moving to 1.3, and upgrade the whole stack together. 1.0 does not run
                correctly on data that 1.3 has updated.
              </p>
              <Link href="/docs/linux-packages#upgrading" className="link mt-1 inline-flex min-h-11 items-center">Upgrade the packages</Link>
            </div>
            <div>
              <h3 className="t-subheading">In a container</h3>
              <p className="mt-1.5 text-pretty text-ink-2">
                Back up the volume before upgrading from 1.0 or 1.2 to 1.3. Going back to an older image on the
                updated volume is not supported.
              </p>
              <Link href="/docs/documentdb-local#upgrading-the-image" className="link mt-1 inline-flex min-h-11 items-center">Upgrade the image</Link>
            </div>
          </div>
        </section>
        {downloads()}
      </div>
    </main>
  );

  function linuxSteps() {
    const { family, target, pg, arch } = packages;
    const { release, status } = channel === "latest" ? latest : stable;
    // The commands install from the package repository, so only a confirmed gap in the release withholds them.
    const missing = status === "live" && !releaseHasPackages(release, packages);
    const installCommand = packages.family === "apt"
      ? buildAptInstallCommand(packages.target, packages.arch, packages.pg, channel)
      : buildRpmInstallCommand(packages.target, packages.arch, packages.pg, channel);

    return (
      <div className={setupColumns}>
        <fieldset className="min-w-0 self-start lg:[@media(min-height:44rem)]:sticky lg:[@media(min-height:44rem)]:top-24">
          <legend className="t-heading">Your server</legend>
          <p className="mt-1.5 text-pretty text-ink-2">Change something here, and the commands follow.</p>
          <div className="mt-7 space-y-6">
            <Field label="Linux distribution">
              {(id) => (
                <select id={id} value={target} onChange={(event) => choose({ result: selectInstallTarget({ ...selection, method: "packages" }, event.target.value) })} className="input">
                  {Object.entries({ ...aptTargetLabels, ...rpmTargetLabels }).map(([value, label]) => (
                    <option value={value} key={value}>{label}</option>
                  ))}
                </select>
              )}
            </Field>
            <Segments
              label="PostgreSQL"
              value={pg}
              options={[...aptTargetPgVersions.ubuntu24].reverse().map((value) => ({ value, label: value }))}
              onChange={(value) => changePackages("pg", value)}
            />
            <Segments
              label="Channel"
              value={channel}
              options={[{ value: "latest", label: "latest" }, { value: "stable", label: "stable" }]}
              onChange={(value) => choose({ channel: value })}
            >
              {channel === "latest"
                ? <><code>latest</code> serves {latest.release.tagName} and gets each new release first.</>
                : <><code>stable</code> serves {stable.release.tagName} and takes new releases later than <code>latest</code>.</>}
            </Segments>
            <Field label="Processor">
              {(id) => (
                <select id={id} value={arch} onChange={(event) => changePackages("arch", event.target.value)} className="input">
                  <option value="auto">Detect it on the server</option>
                  {(family === "apt" ? ["amd64", "arm64"] : ["x86_64", "aarch64"]).map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              )}
            </Field>
          </div>
        </fieldset>

        <div className={`min-w-0 space-y-12 ${codeText}`}>
          <Step
            title="1. Install it"
            prominent
            text={<>Adds the PostgreSQL repository and the DocumentDB <code>{channel}</code> channel{family === "rpm" && ", plus EPEL and CRB"}, then installs PostgreSQL, the extension, and the gateway.</>}
          >
            {missing ? (
              <p role="alert" className="note" data-kind="warning">
                The published release does not have every package for this selection. Choose another
                distribution or a specific processor, or <a href={release.releaseUrl} className="link">see what the release has</a>.
              </p>
            ) : <CommandSnippet command={installCommand} label="the installation command" />}
            <div className={`mt-4 max-w-[42rem] space-y-3 ${note}`}>
              {status === "fallback" && (
                <p role="status">
                  These commands install the newest release in the channel. The last one this page knows
                  is <a href={release.releaseUrl} className="link">{release.tagName}</a>. See
                  the <a href={releasesUrl} className="link">releases on GitHub</a>.
                </p>
              )}
              <p>
                <code>{family === "apt" ? "apt upgrade" : "dnf upgrade"}</code> later follows the channel to new releases. For
                one release that is never upgraded, use the{" "}
                <Link href="/docs/getting-started/packages#clean-host-installer" className="link">installer</Link> with <code>--version</code>.
              </p>
              {family === "apt" && (
                <p>
                  In a clean Ubuntu container as <code>root</code>, run <code>export DEBIAN_FRONTEND=<wbr />noninteractive</code> first
                  and drop <code>sudo</code>, or <code>tzdata</code> hangs the install.
                </p>
              )}
            </div>
          </Step>

          <Step
            title="2. Set it up"
            text={<>
              Firewall port 10260 first: the gateway listens on all interfaces. On a clean host, setup creates a private
              PostgreSQL instance, asks for an admin password, and starts DocumentDB. If a purge or restore left data
              behind, setup asks before reusing it and setting the admin password.
            </>}
          >
            {!missing && <CommandSnippet command={buildSetupCommand(pg)} label="the setup command" />}
            <p className={`mt-4 max-w-[42rem] ${note}`}>
              Automating? Use <Link href="/docs/linux-packages#unattended-setup" className="link">unattended setup</Link>.
            </p>
          </Step>

          <Step
            title="3. Copy a database into it"
            text={<>Run this on the server, with the admin password that you set. The {databaseTools} only read from your MongoDB.</>}
          >
            <CopyDatabase choices={onServer} setup={setup} database={database} onDatabase={setDatabase} />
            <p className={`mt-4 max-w-[42rem] ${note}`}>
              Some collections and indexes need a second step.{" "}
              <Link href="/docs/getting-started/move-from-mongodb" className="link">Move from MongoDB</Link> lists them.
            </p>
          </Step>

          <Step
            title="4. Look inside"
            text={<>Open <a href="https://www.mongodb.com/docs/mongodb-shell/" className="link">mongosh</a> on the server and enter the admin password. Accept the self-signed certificate only on the machine itself.</>}
          >
            <CommandSnippet command={shellCommand} label="the command that opens a shell" />
            <FirstClients />
          </Step>
          <p className={`max-w-[42rem] ${note}`}>
            Services, certificates, cleanup, and an existing PostgreSQL are in
            the <Link href="/docs/linux-packages" className="link">full Linux guide</Link>.
          </p>
        </div>
      </div>
    );
  }

  function downloads() {
    const packageName = `documentdb-${packages.pg}`;
    const { tagName } = latest.release;
    return (
      <section id="downloads" aria-labelledby="downloads-title" className={setupColumns}>
        <h2 id="downloads-title" className="t-heading">Downloads, versions, and troubleshooting</h2>
        <div className={`min-w-0 space-y-12 ${codeText}`}>
          <div>
            <h3 className="t-subheading">Single packages</h3>
            <p className="mt-1.5 max-w-[42rem] text-pretty text-ink-2">
              Each <a href={releasesUrl} className="link">GitHub release</a> has the DEB and RPM files with checksums.
              Install the matching set together:
            </p>
            <dl className="mt-5 border-t border-rule">
              {packageRoles.map(({ name, role }) => (
                <div key={name} className="grid gap-x-8 border-b border-rule py-3 md:grid-cols-[17rem_minmax(0,1fr)]">
                  <dt className="font-mono text-[0.9375rem] [overflow-wrap:anywhere]">{name}</dt>
                  <dd className="text-[0.9375rem] leading-normal text-pretty text-ink-2">{role}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 className="t-subheading">A particular version</h3>
            <p className="mt-1.5 mb-4 max-w-[42rem] text-pretty text-ink-2">
              List what is available first. APT and RPM write versions differently, and
              individual subpackages can carry different version strings. Use the version reported
              for <code>{packageName}</code>.
            </p>
            <CommandSnippet
              command={packages.family === "apt" ? `apt-cache madison ${packageName}` : `dnf --showduplicates list ${packageName}`}
              label="the command that lists package versions"
            />
          </div>
          <div>
            <h3 className="t-subheading">Another system</h3>
            <p className="mt-1.5 max-w-[42rem] text-pretty text-ink-2">
              Other Linux and PostgreSQL combinations are built on demand, as
              the <a href={`https://github.com/documentdb/documentdb/blob/${tagName}/packaging/README.md`} className="link">packaging guide</a> describes.
              Ubuntu 22.04, Debian, EL8, and PostgreSQL 16 were retired in v0.116.
            </p>
          </div>
          <div>
            <h3 className="t-subheading">Something is not working</h3>
            <p className="mt-1.5 max-w-[42rem] text-pretty text-ink-2">
              Start with the guide for your setup: <Link href="/docs/getting-started/docker" className="link">Docker</Link>,{" "}
              <Link href="/docs/getting-started/packages" className="link">Linux packages</Link>, or{" "}
              <Link href="/docs/linux-packages" className="link">running the Linux services</Link>.
            </p>
          </div>
        </div>
      </section>
    );
  }
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children(id)}
    </div>
  );
}

type SegmentsProps<Value extends string> = {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
  children?: ReactNode;
};

function Segments<Value extends string>({ label, value, options, onChange, children }: SegmentsProps<Value>) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1.5 font-semibold">{label}</p>
      <div className="segments grid w-full grid-cols-2 bg-rule dark:bg-paper">
        {options.map((option) => (
          <button key={option.value} type="button" className="segment min-h-11" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      {children && <p aria-live="polite" className={`mt-2 ${note} ${codeText}`}>{children}</p>}
    </div>
  );
}
