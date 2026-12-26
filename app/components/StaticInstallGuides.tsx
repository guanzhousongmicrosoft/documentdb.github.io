import Link from "next/link";
import CommandSnippet from "./CommandSnippet";
import TelemetryNote from "./TelemetryNote";
import { buildAptInstallCommand, buildRpmInstallCommand, buildSetupCommand } from "../lib/packageInstall";

const packageGuides = [
  { name: "Ubuntu 24.04", command: buildAptInstallCommand("ubuntu24", "auto", "18") },
  { name: "Registered RHEL 9", command: buildRpmInstallCommand("rhel9", "auto", "18") },
  { name: "Rocky Linux 9", command: buildRpmInstallCommand("rocky9", "auto", "18") },
];
const text = "max-w-[46rem] text-pretty text-ink-2 [&_code]:font-mono [&_code]:text-[0.92em] [&_code]:text-ink";

/** Both installs in full, for browsers that do not run the page's scripts */
export default function StaticInstallGuides({ dockerCommand }: { dockerCommand: string }) {
  return (
    <section aria-label="Static installation quickstarts" className="space-y-16">
      <p className={text}>
        These are standalone quickstarts, not commands customized from this URL. Choose the guide
        that matches your environment.
      </p>
      <div className="space-y-4">
        <h2 className="t-heading">With Docker, for a first try and for development</h2>
        <p className={text}>
          Needs Docker and a free port 10260. Replace both credential placeholders. Use a user name
          such as <code>admin</code>. The image rejects built-in role names such as <code>root</code>
          {" "}and reapplies the supplied password on every start by default.
        </p>
        <CommandSnippet label="the command that starts DocumentDB" command={dockerCommand} />
        <TelemetryNote />
        <p className={text}>
          Wait for <code>=== DocumentDB is ready ===</code> in <code>docker logs documentdb</code>, then follow the{" "}
          <Link href="/docs/getting-started/docker" className="link">Docker quickstart</Link> to connect and verify.
        </p>
      </div>
      <div className="space-y-4">
        <h2 className="t-heading">On a Linux server, with a new PostgreSQL 18</h2>
        <p className={text}>
          Needs a supported Linux host, sudo and internet access. These commands use the
          moving <code>latest</code> channel and detect the host architecture, AMD64 or ARM64. For an existing
          installation, <Link href="/docs/linux-packages#upgrading" className="link">upgrade in place</Link> instead.
        </p>
        <div>
          {packageGuides.map(({ name, command }) => (
            <details key={name} className="border-t border-rule last:border-b">
              <summary className="py-3 font-semibold">{name}</summary>
              <div className="pb-6"><CommandSnippet label={`the installation command for ${name}`} command={command} /></div>
            </details>
          ))}
        </div>
        <p className={text}>
          Firewall port 10260 before setup: the gateway listens on all interfaces.
          On a clean host, setup asks for an admin password and starts a private PostgreSQL instance.
          If a purge or restore left data behind, setup asks before reusing it and setting the admin password.
        </p>
        <CommandSnippet label="the setup command" command={buildSetupCommand("18")} />
        <p className={text}>
          Check <code>sudo documentdb-setup --status</code>, then follow the{" "}
          <Link href="/docs/getting-started/packages" className="link">Linux packages quickstart</Link> to connect,
          run a first query, fix problems, and clean up.
        </p>
      </div>
    </section>
  );
}
