import { describe, expect, it } from 'vitest';
import {
  MAX_DOCUMENTS, clear, createCluster, describe as describeCluster, isFull, isReachable, next, resourceText, scale, settle,
  startingSpec, stopPrimary, write, type Cluster, type Phase,
} from '../app/lib/kubernetes/cluster';

function stages(cluster: Cluster) {
  const seen: Cluster[] = [cluster];
  while (seen[seen.length - 1].phase !== 'ready') seen.push(next(seen[seen.length - 1]));
  return seen;
}
const phases = (cluster: Cluster): Phase[] => stages(cluster).map(({ phase }) => phase);
const ids = ({ instances }: Cluster) => instances.map(({ id }) => id);

describe('the drawn cluster', () => {
  it('promotes a replica when the primary stops, and takes the old one back as a replica', () => {
    const seen = stages(stopPrimary(createCluster(3)));
    expect(seen.map(({ phase }) => phase)).toEqual(['stopped', 'promoting', 'promoted', 'rejoining', 'ready']);
    expect(seen.map(isReachable)).toEqual([false, false, true, true, true]);
    expect(seen.map((stage) => describeCluster(stage).headline)).toEqual([
      '2 of 3 instances ready', '2 of 3 instances ready', '2 of 3 instances ready', '2 of 3 instances ready', '3 of 3 instances ready',
    ]);
    expect(describeCluster(seen[1]).detail).toContain('Promoting documentdb-preview-2');
    expect(describeCluster(seen[3]).detail).toContain('documentdb-preview-1 is coming back as a replica');
    expect(seen[4].primary).toBe(2);
  });

  it('gives every instance a turn as the primary', () => {
    let cluster = createCluster(3);
    const primaries = [1, 2, 3].map(() => (cluster = settle(stopPrimary(cluster))).primary);
    expect(primaries).toEqual([2, 3, 1]);
  });

  it('says that clients wait when there is only one instance', () => {
    const seen = stages(stopPrimary(createCluster(1)));
    expect(seen.map(({ phase }) => phase)).toEqual(['stopped', 'restarting', 'ready']);
    expect(seen.map(isReachable)).toEqual([false, false, true]);
    expect(describeCluster(seen[0])).toEqual({
      headline: '0 of 1 instance ready',
      detail: 'documentdb-preview-1 stopped. No replica can take over, so clients wait.',
    });
    expect(seen[2].primary).toBe(1);
  });

  it('writes to the primary first, and keeps the document through a failover', () => {
    const seen = stages(write(createCluster(3)));
    expect(seen.map(({ instances }) => instances.map(({ documents }) => documents))).toEqual([[0, 0, 0], [1, 0, 0], [1, 1, 1]]);
    const promoted = stages(stopPrimary(seen[2])).find(({ phase }) => phase === 'promoted')!;
    expect(promoted.instances.find(({ id }) => id === promoted.primary)!.documents).toBe(1);
    expect(describeCluster(promoted).detail).toContain('It has your document');
  });

  it('copies earlier documents to new replicas', () => {
    const one = settle(write(createCluster(1)));
    const growing = scale(one, 3);
    expect(growing.instances.map(({ state }) => state)).toEqual(['ready', 'starting', 'starting']);
    expect(describeCluster(growing).headline).toBe('1 of 3 instances ready');
    expect(settle(growing).instances.every(({ documents }) => documents === 1)).toBe(true);
  });

  it('never removes the primary, and uses the free places when it grows again', () => {
    const second = settle(stopPrimary(createCluster(3)));
    expect(ids(scale(second, 2))).toEqual([1, 2]);
    expect(ids(scale(second, 1))).toEqual([2]);
    expect(ids(scale(scale(second, 1), 3))).toEqual([1, 2, 3]);
    expect(scale(scale(second, 1), 3).primary).toBe(2);
  });

  it('ignores a second stop or a write while a failover is under way', () => {
    const stopped = stopPrimary(createCluster(3));
    expect(stopPrimary(stopped)).toBe(stopped);
    expect(write(stopped)).toBe(stopped);
    expect(phases(scale(stopped, 1))).toEqual(['ready']);
  });

  it('takes a document as soon as there is a new primary, and brings the old one back with a copy', () => {
    const seen = stages(stopPrimary(createCluster(3)));
    for (const stage of seen.filter(({ phase }) => phase === 'promoted' || phase === 'rejoining')) {
      const [writing, copying, ready] = stages(write(stage));
      expect(writing.phase).toBe('writing');
      expect(describeCluster(writing)).toEqual({
        headline: '2 of 3 instances ready',
        detail: 'A document is on its way to documentdb-preview-2, the primary.',
      });
      expect(copying.instances.map(({ documents }) => documents)).toEqual([0, 1, 0]);
      expect(ready).toMatchObject({ phase: 'ready', primary: 2 });
      expect(ready.instances.map(({ state, documents }) => [state, documents])).toEqual([['ready', 1], ['ready', 1], ['ready', 1]]);
    }
  });

  it('stops taking documents when the drawing is full, until they are removed', () => {
    let cluster = createCluster(1);
    for (let count = 0; count < MAX_DOCUMENTS + 3; count += 1) cluster = settle(write(cluster));
    expect(cluster.documents).toBe(MAX_DOCUMENTS);
    expect(isFull(cluster)).toBe(true);
    expect(describeCluster(cluster).detail).toContain('No replica can take over');
    const empty = clear(cluster);
    expect(empty).toEqual(createCluster(1));
    expect(write(empty).documents).toBe(1);
  });

  it('prints a resource that can be applied', () => {
    expect(resourceText({ ...startingSpec, service: 'LoadBalancer' })).toBe(`apiVersion: documentdb.io/preview
kind: DocumentDB
metadata:
  name: documentdb-preview
  namespace: documentdb-preview-ns
spec:
  nodeCount: 1
  instancesPerNode: 3
  documentDbCredentialSecret: documentdb-credentials
  resource:
    storage:
      pvcSize: 10Gi
  exposeViaService:
    serviceType: LoadBalancer
`);
  });
});
