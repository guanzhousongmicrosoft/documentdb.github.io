"use client";

import { useEffect, useState } from "react";
import {
  canChange, canStop, clear, createCluster, describe, isFull, next, scale, startingSpec, stopPrimary, write,
  type Phase, type Spec,
} from "../../lib/kubernetes/cluster";
import ClusterDrawing from "./ClusterDrawing";
import ResourceEditor from "./ResourceEditor";

// How long each stage stays, so that it can be read. A real cluster keeps its own time.
const PACE: Record<Exclude<Phase, "ready">, number> = {
  writing: 1000,
  copying: 900,
  creating: 2200,
  stopped: 1800,
  promoting: 1100,
  promoted: 1700,
  rejoining: 1400,
  restarting: 2400,
};

/** A DocumentDB resource and the cluster it describes, side by side */
export default function LiveCluster() {
  const [spec, setSpec] = useState<Spec>(startingSpec);
  const [cluster, setCluster] = useState(() => createCluster(startingSpec.instances));
  const { headline, detail } = describe(cluster);
  const full = isFull(cluster);

  useEffect(() => {
    if (cluster.phase === "ready") return;
    const timer = setTimeout(() => setCluster(next), PACE[cluster.phase]);
    return () => clearTimeout(timer);
  }, [cluster]);

  function apply(changed: Spec) {
    if (changed.instances !== spec.instances) setCluster((current) => scale(current, changed.instances));
    setSpec(changed);
  }

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,31.5rem)] xl:gap-x-14">
      <figure className="min-w-0">
        {/* Side by side the buttons share the line of the headline, so the sentence below can stay on one line */}
        <div className="@container mb-4">
          <div className="grid gap-y-4">
            <div aria-live="polite" className="min-h-[7rem] @min-[27rem]:min-h-24 @min-[42rem]:min-h-19 @min-[42rem]:[grid-area:1/1]">
              <p className="t-heading @min-[42rem]:leading-11">{headline}</p>
              <p className="mt-1 text-pretty text-ink-2">{detail}</p>
            </div>
            <div className="flex flex-wrap gap-3 self-start noscript:hidden @min-[42rem]:justify-self-end @min-[42rem]:[grid-area:1/1]">
              <button
                type="button"
                aria-disabled={!canStop(cluster)}
                onClick={() => setCluster(stopPrimary)}
                className="btn-quiet aria-disabled:cursor-default"
              >
                Stop the primary
              </button>
              <button
                type="button"
                aria-disabled={!canChange(cluster)}
                onClick={() => setCluster(full ? clear : write)}
                className="btn-quiet aria-disabled:cursor-default"
              >
                {full ? "Clear documents" : "Add a document"}
              </button>
            </div>
          </div>
        </div>
        {/* With very large text on a phone the drawing scrolls and the page does not */}
        <div className="@container">
          <div className="@max-[17.9rem]:overflow-x-auto @max-[17.9rem]:p-0.5">
            <div className="@max-[17.9rem]:min-w-[21rem]">
              <ClusterDrawing cluster={cluster} service={spec.service} />
            </div>
          </div>
        </div>
        <figcaption className="mt-3 text-pretty text-[0.9375rem] text-ink-2">
          Each dot is a document. This is a drawing, not a live cluster, and its pace is set for reading.
        </figcaption>
      </figure>
      <div className="min-w-0 self-start">
        <ResourceEditor spec={spec} onChange={apply} />
      </div>
    </div>
  );
}
