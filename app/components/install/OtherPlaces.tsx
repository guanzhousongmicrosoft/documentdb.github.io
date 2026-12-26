import type { ReactNode } from "react";
import {
  documentdbKubernetesOperatorQuickStartUrl, documentdbVsCodeLocalQuickStartDeepLink,
} from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";
import { link, note, setupColumns, Step } from "./dockerSetup";

/** Places that are set up somewhere else: what they need, then the way there */
function Elsewhere({ title, needs, children }: { title: string; needs: ReactNode[]; children: ReactNode }) {
  return (
    <div className={setupColumns}>
      <div>
        <h3 className="t-heading">{title}</h3>
        <ul className="mt-4 border-t border-rule">
          {needs.map((need, index) => (
            <li key={index} className="border-b border-rule py-3 text-pretty text-ink-2">{need}</li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 space-y-12">{children}</div>
    </div>
  );
}

export function VsCodeSteps() {
  return (
    <Elsewhere
      title="What you need"
      needs={[<>{link("Visual Studio Code", "https://code.visualstudio.com/")} on the desktop</>, <>{link("Docker", "https://docs.docker.com/get-started/get-docker/")}, running</>]}
    >
      <Step
        title="1. Set it up"
        prominent
        text="The DocumentDB extension creates the database, makes up a user name and password, and saves the connection. Nothing is downloaded until you confirm."
      >
        <a href={documentdbVsCodeLocalQuickStartDeepLink} className="btn">Set up in VS Code</a>
      </Step>
      <Step
        title="2. Bring your data"
        text={<>Add your MongoDB as a second connection. Copy a collection there and paste it into the new one, as you would a file. For more than a few collections, {link("use the command line", "/docs/getting-started/move-from-mongodb")}.</>}
      />
      <Step
        title="3. Connect your app"
        text={<>Copy the connection string from the new connection&apos;s menu, and give it to your driver. The {link("VS Code guide", "/docs/getting-started/vscode-quickstart")} describes each step.</>}
      />
      <p className={`max-w-[42rem] ${note}`}>
        The image sends usage telemetry by default. See {link("what is sent", "/docs/documentdb-local#usage-telemetry")}.
      </p>
    </Elsewhere>
  );
}

export function PostgresSteps() {
  return (
    <Elsewhere
      title="What you need"
      needs={[
        "A PostgreSQL server you manage, and the right to change its configuration and restart it",
        <>The package for your version: <code className="font-mono text-[0.92em] text-ink">postgresql-N-documentdb</code> on Ubuntu, <code className="font-mono text-[0.92em] text-ink">postgresqlN-documentdb</code> on EL9</>,
      ]}
    >
      <Step
        title="Install the extension alone"
        prominent
        text="You configure PostgreSQL, create the extensions, and restart the service yourself. The guide lists what to create, including the index extension that is easy to miss."
      >
        <NavAnchor className="btn" link={{ label: "Open the extension guide", href: "/docs/linux-packages#install-the-postgre-sql-extension-only" }} />
      </Step>
      <Step
        title="Or add the gateway too"
        text={<>MongoDB drivers need the gateway. The setup wizard can {link("adopt a PostgreSQL that already runs", "/docs/linux-packages#adopt-an-existing-postgre-sql-instance")} on the same host. It adds its own configuration and never starts or stops your server. Back up first.</>}
      />
    </Elsewhere>
  );
}

export function KubernetesSteps() {
  return (
    <Elsewhere
      title="What you need"
      needs={["A Kubernetes cluster, 1.32 or later. The quick start can make a local one for you", "Helm, and cert-manager in the cluster"]}
    >
      <Step
        title="Follow the operator quick start"
        prominent
        text="It prepares a cluster, installs cert-manager and the operator, and creates your first DocumentDB database."
      >
        <NavAnchor className="btn" link={{ label: "Open the quick start", href: documentdbKubernetesOperatorQuickStartUrl }} />
      </Step>
      <Step
        title="Before you decide"
        text={<>See {link("how the operator works", "/kubernetes-operator")}: failover, backups, TLS, and databases that span clusters.</>}
      />
    </Elsewhere>
  );
}
