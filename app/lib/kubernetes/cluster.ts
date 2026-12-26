// The rules behind the drawing on the Kubernetes page: which instance is the
// primary, what happens when it stops, and how each stage reads as text. Plain
// functions on plain values; the component adds the pictures and the pace.

export type Size = 1 | 2 | 3;
export type ServiceType = "ClusterIP" | "LoadBalancer";
export type Spec = { instances: Size; service: ServiceType };

export type Instance = {
  id: number;
  state: "ready" | "stopped" | "starting";
  /** How many of the visitor's documents it holds */
  documents: number;
};

export type Phase =
  | "ready"
  // A write reaches the primary, then the replicas copy it
  | "writing" | "copying"
  // New replicas copy everything the primary holds
  | "creating"
  // The primary stops, a replica takes over, the old primary returns as a replica
  | "stopped" | "promoting" | "promoted" | "rejoining"
  // With one instance there is nothing to promote
  | "restarting";

export type Cluster = { phase: Phase; primary: number; instances: Instance[]; documents: number };

export const NAME = "documentdb-preview";
export const NAMESPACE = "documentdb-preview-ns";
export const STORAGE = "10Gi";
export const SIZES: Size[] = [1, 2, 3];
export const SERVICE_TYPES: ServiceType[] = ["ClusterIP", "LoadBalancer"];
export const startingSpec: Spec = { instances: 3, service: "ClusterIP" };
/** The storage drum has this many free places */
export const MAX_DOCUMENTS = 12;

export const nameOf = (id: number) => `${NAME}-${id}`;
export const isReady = (instance: Instance) => instance.state === "ready";
/** Clients reach the database only while its primary runs */
export const isReachable = ({ instances, primary }: Cluster) =>
  instances.some((instance) => instance.id === primary && isReady(instance));

export function createCluster(size: Size): Cluster {
  return {
    phase: "ready",
    primary: 1,
    instances: Array.from({ length: size }, (_, index) => ({ id: index + 1, state: "ready", documents: 0 })),
    documents: 0,
  };
}

const change = (cluster: Cluster, id: number, update: Partial<Instance>): Instance[] =>
  cluster.instances.map((instance) => (instance.id === id ? { ...instance, ...update } : instance));

/** Everything ready and every copy complete */
const complete = (cluster: Cluster): Cluster => ({
  ...cluster,
  phase: "ready",
  instances: cluster.instances.map((instance) => ({ ...instance, state: "ready", documents: cluster.documents })),
});

/** The replica that takes over: the next one in line that runs */
function successor({ instances, primary }: Cluster): number {
  const ids = instances.filter((instance) => isReady(instance) && instance.id !== primary).map(({ id }) => id);
  return ids.find((id) => id > primary) ?? ids[0] ?? primary;
}

/** The stage that follows by itself. A ready cluster stays as it is. */
export function next(cluster: Cluster): Cluster {
  const { primary, documents, instances } = cluster;
  switch (cluster.phase) {
    case "ready":
      return cluster;
    case "writing": {
      const written = { ...cluster, instances: change(cluster, primary, { documents }) };
      return instances.length > 1 ? { ...written, phase: "copying" } : { ...written, phase: "ready" };
    }
    case "stopped":
      return instances.length > 1
        ? { ...cluster, phase: "promoting" }
        : { ...cluster, phase: "restarting", instances: change(cluster, primary, { state: "starting" }) };
    case "promoting":
      return { ...cluster, phase: "promoted", primary: successor(cluster) };
    case "promoted":
      return {
        ...cluster,
        phase: "rejoining",
        instances: instances.map((instance) => (instance.state === "stopped" ? { ...instance, state: "starting" } : instance)),
      };
    case "copying":
    case "creating":
    case "rejoining":
    case "restarting":
      return complete(cluster);
  }
}

/** Skips to the end of whatever is under way */
export function settle(cluster: Cluster): Cluster {
  let settled = cluster;
  while (settled.phase !== "ready") settled = next(settled);
  return settled;
}

export const canStop = (cluster: Cluster) => ["ready", "writing", "copying"].includes(cluster.phase);

export function stopPrimary(cluster: Cluster): Cluster {
  if (!canStop(cluster)) return cluster;
  const settled = settle(cluster);
  return { ...settled, phase: "stopped", instances: change(settled, settled.primary, { state: "stopped" }) };
}

export const isFull = ({ documents }: Cluster) => documents === MAX_DOCUMENTS;
/** Clients can change data as soon as there is a primary, also while the old one is still coming back */
export const canChange = (cluster: Cluster) => canStop(cluster) || ["promoted", "rejoining"].includes(cluster.phase);
export const canWrite = (cluster: Cluster) => canChange(cluster) && !isFull(cluster);

export function write(cluster: Cluster): Cluster {
  if (!canWrite(cluster)) return cluster;
  // During a failover the old primary goes on returning, and it copies this document with the rest
  const current = cluster.phase === "promoted" ? next(cluster) : cluster.phase === "rejoining" ? cluster : settle(cluster);
  return { ...current, phase: "writing", documents: current.documents + 1 };
}

/** Removes the visitor's documents, which makes room for new ones */
export function clear(cluster: Cluster): Cluster {
  return canChange(cluster) ? complete({ ...settle(cluster), documents: 0 }) : cluster;
}

/** Removes replicas from the end, or adds them where there is room. The primary always stays. */
export function scale(cluster: Cluster, size: Size): Cluster {
  const settled = settle(cluster);
  const current = settled.instances;
  if (size === current.length) return settled;
  if (size < current.length) {
    const replicas = current.filter(({ id }) => id !== settled.primary).slice(0, size - 1);
    return { ...settled, instances: current.filter((entry) => entry.id === settled.primary || replicas.includes(entry)) };
  }
  const free = SIZES.filter((id) => !current.some((entry) => entry.id === id)).slice(0, size - current.length);
  const added = free.map((id): Instance => ({ id, state: "starting", documents: 0 }));
  return { ...settled, phase: "creating", instances: [...current, ...added].sort((a, b) => a.id - b.id) };
}

/** What the cluster is doing, as a headline and a sentence or two */
export function describe(cluster: Cluster): { headline: string; detail: string } {
  const { phase, primary, instances, documents } = cluster;
  const total = instances.length;
  const ready = instances.filter(isReady).length;
  const headline = `${ready} of ${total} ${total === 1 ? "instance" : "instances"} ready`;
  const main = nameOf(primary);
  const away = instances.filter((instance) => !isReady(instance)).map(({ id }) => nameOf(id)).join(" and ");
  const yours = documents === 1 ? "your document" : "your documents";

  const detail = ((): string => {
    switch (phase) {
      case "ready":
        if (total === 1) return `Clients reach ${main}. No replica can take over if it stops.`;
        return `Clients reach ${main}, the primary. ${total === 2 ? "The replica" : "Either replica"} can take over.`;
      case "writing":
        return `A document is on its way to ${main}, the primary.`;
      case "copying":
        return `${main} has the document. ${total === 2 ? "The replica is copying it" : "The replicas are copying it"}.`;
      case "creating":
        return `Creating ${away}. ${total - ready === 1 ? "It copies" : "Both copy"} from the primary.`;
      case "stopped":
        return total === 1
          ? `${main} stopped. No replica can take over, so clients wait.`
          : `${main} stopped. The service has no primary to send clients to.`;
      case "promoting":
        return `Promoting ${nameOf(successor(cluster))}, which holds a copy.`;
      case "promoted":
        return `Clients reach ${main}, the new primary.${documents ? ` It has ${yours}.` : ""}`;
      case "rejoining":
        return `${away} is coming back as a replica and catches up.`;
      case "restarting":
        return `${main} is starting again from its own storage. Clients still wait.`;
    }
  })();
  return { headline, detail };
}

export type YamlLine = {
  indent: number;
  key: string;
  value?: string;
  /** Which part of the spec the visitor can change here */
  field?: keyof Spec;
};

/** The DocumentDB resource, line by line */
export function resourceLines({ instances, service }: Spec): YamlLine[] {
  return [
    { indent: 0, key: "apiVersion", value: "documentdb.io/preview" },
    { indent: 0, key: "kind", value: "DocumentDB" },
    { indent: 0, key: "metadata" },
    { indent: 1, key: "name", value: NAME },
    { indent: 1, key: "namespace", value: NAMESPACE },
    { indent: 0, key: "spec" },
    { indent: 1, key: "nodeCount", value: "1" },
    { indent: 1, key: "instancesPerNode", value: String(instances), field: "instances" },
    { indent: 1, key: "documentDbCredentialSecret", value: "documentdb-credentials" },
    { indent: 1, key: "resource" },
    { indent: 2, key: "storage" },
    { indent: 3, key: "pvcSize", value: STORAGE },
    { indent: 1, key: "exposeViaService" },
    { indent: 2, key: "serviceType", value: service, field: "service" },
  ];
}

export const resourceText = (spec: Spec) =>
  resourceLines(spec).map(({ indent, key, value }) => `${"  ".repeat(indent)}${key}:${value ? ` ${value}` : ""}\n`).join("");
