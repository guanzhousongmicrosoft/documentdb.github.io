"use client";

import { useRef, type ReactNode } from "react";
import type { InitialPlayground } from "../../lib/playground/initial";
import Field from "./Field";
import { usePlayground } from "./usePlayground";
import Workbench from "./Workbench";

/** The field and the workbench share one set of answers. `children` sit right after the field. */
export default function HomePlayground({ initial, children }: { initial: InitialPlayground; children?: ReactNode }) {
  const playground = usePlayground(initial);
  const answer = useRef<HTMLDivElement>(null);
  return (
    <>
      <Field playground={playground} onOpen={() => answer.current?.scrollIntoView({ block: "nearest" })} />
      {children}
      <div className="mt-14 lg:mt-20">
        <Workbench playground={playground} answer={answer} />
      </div>
    </>
  );
}
