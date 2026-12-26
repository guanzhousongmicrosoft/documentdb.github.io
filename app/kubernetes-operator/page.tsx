import type { ReactNode } from "react";
import CommandSnippet from "../components/CommandSnippet";
import Fleet from "../components/kubernetes/Fleet";
import LiveCluster from "../components/kubernetes/LiveCluster";
import NavAnchor from "../components/NavAnchor";
import { headingAnchor } from "../lib/docsAnchors";
import { NAMESPACE } from "../lib/kubernetes/cluster";
import {
  documentdbKubernetesOperatorGitHubUrl,
  documentdbKubernetesOperatorQuickStartUrl,
} from "../services/externalLinks";
import { getMetadata } from "../services/metadataService";

export const metadata = getMetadata({
  title: "DocumentDB Kubernetes Operator",
  description:
    "Run DocumentDB on Kubernetes with a PostgreSQL foundation, replication, HA, backups, TLS, and hybrid or multi-cloud topologies.",
  path: "/kubernetes-operator/",
  extraKeywords: [
    "Kubernetes",
    "operator",
    "Helm",
    "document database",
    "PostgreSQL",
    "CloudNativePG",
    "multi-cloud",
    "hybrid",
    "on-prem",
    "cross-cluster replication",
    "high availability",
    "backup",
    "ScheduledBackup",
    "TLS",
  ],
});

const operatorDocs = "https://documentdb.io/documentdb-kubernetes-operator/latest/preview";
const repositoryFile = (path: string) => `${documentdbKubernetesOperatorGitHubUrl}/blob/main/${path}`;

const certManagerCommand = `helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager \\
  --namespace cert-manager --create-namespace \\
  --set installCRDs=true \\
  --wait`;

const operatorCommand = `helm install documentdb-operator \\
  oci://ghcr.io/documentdb/documentdb-operator \\
  --version 1.1.1 \\
  --namespace documentdb-operator --create-namespace \\
  --wait`;

const secretCommand = `kubectl create namespace ${NAMESPACE}
kubectl create secret generic documentdb-credentials \\
  --namespace ${NAMESPACE} \\
  --from-literal=username='<YOUR_USERNAME>' \\
  --from-literal=password='<YOUR_PASSWORD>'`;

const applyCommand = `kubectl apply -f documentdb.yaml
kubectl get documentdb --namespace ${NAMESPACE} --watch`;

function TextLink({ href, children }: { href: string; children: string }) {
  return <NavAnchor link={{ label: children, href }} className="link" />;
}

function Code({ children }: { children: string }) {
  return <code className="font-mono text-[0.92em] text-ink [overflow-wrap:anywhere]">{children}</code>;
}

const steps: { title: string; text: ReactNode; commands: { command: string; label: string }[] }[] = [
  {
    title: "Install cert-manager",
    text: <>The operator uses <TextLink href="https://cert-manager.io/">cert-manager</TextLink> to manage certificates, so it goes first.</>,
    commands: [{ command: certManagerCommand, label: "commands that install cert-manager" }],
  },
  {
    title: "Install the operator",
    text: "The Helm chart brings CloudNativePG with it. Naming a version keeps the installation repeatable.",
    commands: [{ command: operatorCommand, label: "command that installs the operator" }],
  },
  {
    title: "Choose a user name and password",
    text: "They go into a Secret that the resource names. Replace both placeholders.",
    commands: [{ command: secretCommand, label: "commands that store the credentials" }],
  },
  {
    title: "Create the cluster",
    text: (
      <>
        Copy the <TextLink href="#cluster">resource above</TextLink> into <Code>documentdb.yaml</Code>, with the values you
        chose, and apply it. The second command follows the cluster until it is healthy.
      </>
    ),
    commands: [{ command: applyCommand, label: "commands that create the cluster" }],
  },
];

const duties: { title: string; text: ReactNode }[] = [
  {
    title: "Failover",
    text: (
      <>
        With <Code>instancesPerNode: 3</Code> there is one primary and two replicas. When the primary fails, the operator
        promotes a replica and the service follows it. Read about{" "}
        <TextLink href={`${operatorDocs}/high-availability/overview/`}>high availability</TextLink>.
      </>
    ),
  },
  {
    title: "Backups",
    text: (
      <>
        A <Code>Backup</Code> resource takes one now, and a <Code>ScheduledBackup</Code> takes them on a schedule. A retention
        policy decides how long they stay. A restore goes into a new cluster. Read the{" "}
        <TextLink href={repositoryFile("docs/operator-public-documentation/v1/operations/backup-and-restore.md")}>backup and restore guide</TextLink>.
      </>
    ),
  },
  {
    title: "Encrypted connections",
    text: (
      <>
        The gateway always encrypts client connections. The TLS mode decides where the certificate comes from:{" "}
        <Code>SelfSigned</Code> for development, <Code>CertManager</Code> if you already run it, or <Code>Provided</Code> for
        certificates from your own PKI. Read the{" "}
        <TextLink href={repositoryFile("docs/operator-public-documentation/v1/configuration/tls.md")}>TLS guide</TextLink>.
      </>
    ),
  },
  {
    title: "Access",
    text: (
      <>
        Users sign in with SCRAM and passwords stay in Kubernetes Secrets. RBAC limits who can change a cluster. Read about{" "}
        <TextLink href={`${operatorDocs}/configuration/networking/`}>networking</TextLink>.
      </>
    ),
  },
  {
    title: "A look inside",
    text: (
      <>
        The <Code>kubectl documentdb</Code> plugin shows the <Code>status</Code> of a cluster, lists its <Code>events</Code> and
        can <Code>promote</Code> another primary. Metrics are ready for Prometheus. Read about{" "}
        <TextLink href={repositoryFile("docs/operator-public-documentation/v1/kubectl-plugin.md")}>the plugin</TextLink> and{" "}
        <TextLink href={`${operatorDocs}/monitoring/overview/`}>monitoring</TextLink>.
      </>
    ),
  },
];

const places: { title: string; text: ReactNode }[] = [
  {
    title: "On your machine",
    text: <>kind 0.31 or later, or minikube. The <TextLink href={documentdbKubernetesOperatorQuickStartUrl}>quick start</TextLink> uses kind.</>,
  },
  { title: "In a managed cluster", text: "AKS, EKS and GKE, with a load balancer for clients outside the cluster." },
  { title: "In your own data center", text: "An on-premises cluster, on its own or connected to one in the cloud." },
];

const reading: { label: string; href: string }[] = [
  { label: "Operator documentation", href: `${operatorDocs}/` },
  { label: "API reference", href: `${operatorDocs}/api-reference/` },
  { label: "Source on GitHub", href: documentdbKubernetesOperatorGitHubUrl },
  { label: "Report an issue", href: `${documentdbKubernetesOperatorGitHubUrl}/issues` },
];

function Title({ children }: { children: string }) {
  return <h2 id={headingAnchor(children)} className="t-title">{children}</h2>;
}

export default function KubernetesOperatorPage() {
  return (
    <main>
      <div className="wrap pb-[clamp(4.5rem,3rem+6vw,8rem)] pt-10">
        <h1 className="t-title">DocumentDB on Kubernetes</h1>
        <div className="mt-5 grid items-end gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,31.5rem)] xl:gap-x-14">
          <p className="t-lead max-w-[38rem]">
            If you run a MongoDB replica set, this takes its place. The operator keeps the standbys, fails over when the
            primary is lost, and takes the backups.
          </p>
          <p className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href={`#${headingAnchor("Install it")}`} className="btn">Install the operator</a>
            <NavAnchor
              link={{ label: "Follow the quick start", href: documentdbKubernetesOperatorQuickStartUrl }}
              className="link inline-flex min-h-11 items-center font-semibold"
            />
          </p>
        </div>
        <div id="cluster" className="mt-10 scroll-mt-24">
          <LiveCluster />
        </div>
      </div>

      <section aria-labelledby={headingAnchor("Install it")} className="chapter bg-sunken">
        <div className="wrap">
          <Title>Install it</Title>
          <p className="t-lead mt-5 max-w-[40rem]">
            You need Helm and Kubernetes 1.32 or later. To start from an empty laptop, follow the{" "}
            <TextLink href={documentdbKubernetesOperatorQuickStartUrl}>quick start</TextLink>, which begins with creating a
            local cluster.
          </p>
          <ol className="mt-12 grid gap-y-11 lg:mt-16 lg:gap-y-12">
            {steps.map(({ title, text, commands }) => (
              <li key={title} className="grid gap-x-14 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:gap-x-20">
                <div>
                  <h3 id={headingAnchor(title)} className="t-subheading lg:pt-2.5">{title}</h3>
                  <p className="mt-1.5 max-w-[34rem] text-pretty text-ink-2">{text}</p>
                </div>
                <div className="grid gap-3 self-start">
                  {commands.map((entry) => <CommandSnippet key={entry.label} {...entry} />)}
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-control pt-8 lg:mt-16">
            <p className="max-w-[40rem]">
              <b className="t-subheading block">The cluster is running, and it is empty</b>
              Copy your data into it, then change the connection string of your app.
            </p>
            <NavAnchor link={{ label: "Copy your data", href: "/docs/getting-started/move-from-mongodb#copy-the-data" }} className="btn" />
          </div>
        </div>
      </section>

      <section aria-labelledby={headingAnchor("What it looks after")} className="chapter">
        <div className="wrap">
          <Title>What it looks after</Title>
          <div className="mt-10 lg:mt-14">
            {duties.map(({ title, text }) => (
              <div key={title} className="grid gap-x-14 gap-y-1.5 border-t border-rule py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:gap-x-20">
                <h3 id={headingAnchor(title)} className="t-heading">{title}</h3>
                <p className="max-w-[44rem] text-pretty text-ink-2 lg:pt-1">{text}</p>
              </div>
            ))}
            <div className="grid gap-x-14 gap-y-10 border-t border-rule pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:gap-x-20">
              <div>
                <h3 id={headingAnchor("More than one cluster")} className="t-heading">More than one cluster</h3>
                <p className="mt-3 max-w-[34rem] text-pretty text-ink-2">
                  DocumentDB can replicate from one Kubernetes cluster to others, in other regions or other clouds. Moving the
                  primary between them is your decision, never automatic.
                </p>
                <p className="mt-4 max-w-[34rem] text-pretty text-ink-2">
                  The clusters need a network between them. The{" "}
                  <TextLink href={repositoryFile("documentdb-playground/multi-cloud-deployment/README.md")}>multi-cloud playground</TextLink>{" "}
                  sets one up across AKS, GKE and EKS with Istio.
                </p>
              </div>
              <div className="pt-3 lg:pt-4"><Fleet /></div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby={headingAnchor("Where it runs")} className="chapter bg-sunken">
        <div className="wrap grid gap-x-14 gap-y-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:gap-x-24">
          <div>
            <Title>Where it runs</Title>
            <dl className="mt-10">
              {places.map(({ title, text }) => (
                <div key={title} className="border-t border-rule py-5">
                  <dt className="t-subheading">{title}</dt>
                  <dd className="mt-1 text-pretty text-ink-2">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h2 id={headingAnchor("Versions")} className="t-heading lg:pt-4">Versions</h2>
            <p className="mt-3 max-w-[34rem] text-pretty text-ink-2">
              Operator 1.1.1 runs DocumentDB 1.0. The checks on this site were made with DocumentDB 1.3.0. 1.0 gives the same
              answers, except that collations do not work there for collections, unique indexes, updates and distinct. The
              operator and the database have separate version numbers and separate upgrades:{" "}
              <TextLink href="/blogs/posts/kubernetes-operator-versioning/">how they fit together</TextLink>.
            </p>
            <h2 id={headingAnchor("Read on")} className="t-heading mt-12">Read on</h2>
            <ul className="mt-1.5">
              {reading.map((link) => (
                <li key={link.href}><NavAnchor link={link} className="link inline-flex min-h-11 items-center" /></li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
