"use client";

import { useRef, useState } from "react";
import { NAME, NAMESPACE } from "../../lib/kubernetes/cluster";
import CommandSnippet from "../CommandSnippet";
import Drum, { LID } from "../figures/Drum";
import styles from "./cluster.module.css";
import CopyLines from "./CopyLines";
import { useWidth } from "./useWidth";

const clusters = ["aks", "gke", "eks"];
const WIDTH = 100;
const WALL = 44;

/** DocumentDB in three Kubernetes clusters, and the command that moves the primary to another one */
export default function Fleet() {
  const drawing = useRef<HTMLDivElement>(null);
  const width = useWidth(drawing, 640);
  const [primary, setPrimary] = useState(1);
  const [moved, setMoved] = useState(false);
  // Until the visitor moves the primary, the command shows how to move it to the next cluster
  const target = clusters[moved ? primary - 1 : 1];
  const command = `kubectl documentdb promote \\
  --documentdb ${NAME} \\
  --namespace ${NAMESPACE} \\
  --target-cluster ${target}`;

  return (
    <figure>
      <div ref={drawing}>
        <div role="group" aria-label="Primary cluster" className="grid gap-y-6 min-[14rem]:grid-cols-3">
          {clusters.map((name, index) => {
            const id = index + 1;
            const isPrimary = id === primary;
            return (
              <div key={name} className="px-1 sm:px-3">
                <button
                  type="button"
                  aria-pressed={isPrimary}
                  aria-label={isPrimary ? `${name}, the primary cluster` : `Promote ${name}`}
                  onClick={() => {
                    if (isPrimary) return;
                    setPrimary(id);
                    setMoved(true);
                  }}
                  className="relative grid w-full justify-items-center rounded-[14px] border-[1.5px] border-control px-2 pb-4 pt-7 text-center hover:not-aria-pressed:bg-sunken aria-pressed:cursor-default"
                >
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-paper px-2 font-mono text-[0.9375rem] leading-6">{name}</span>
                  <svg
                    viewBox={`0 0 ${WIDTH + 4} ${WIDTH * LID + WALL + 4}`}
                    aria-hidden="true"
                    className={`${styles.instance} block h-auto w-[min(6.5rem,90%)]`}
                  >
                    <Drum x={WIDTH / 2 + 2} y={2} width={WIDTH} wall={WALL} />
                    <g className={styles.form} data-shown={isPrimary}>
                      <Drum x={WIDTH / 2 + 2} y={2} width={WIDTH} wall={WALL} bands={3} />
                    </g>
                  </svg>
                  <span className={`mt-3 text-[0.9375rem] font-semibold ${isPrimary ? "text-ink" : "text-accent"}`}>
                    {isPrimary ? "Primary" : "Promote"}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        {/* Very large text on a phone puts the clusters below each other, where these lines would lead nowhere */}
        <div className="mt-1 max-[14rem]:hidden">
          <CopyLines primary={primary} copies={[1, 2, 3].filter((id) => id !== primary)} width={width} />
        </div>
      </div>
      <figcaption className="mb-3 mt-1 text-[0.9375rem] text-ink-2">
        <span role="status">
          {moved
            ? `The primary moved to ${target}, and the other two follow it. This is the command that does it.`
            : `The primary runs on ${clusters[0]}, and the other two follow it. This command moves it to ${target}.`}
        </span>
      </figcaption>
      <CommandSnippet
        command={command}
        label={`command that promotes ${target}`}
        marks={[{ start: command.length - target.length, end: command.length }]}
      />
    </figure>
  );
}
