"use client";
import { useEffect, useState } from "react";
import type { RuntimeId } from "@/lib/types";
import { getRunner } from "@/runners/registry";
import CodeCell from "./CodeCell";

export interface Variant {
  label: string;
  /** Fence language passed to the runner (e.g. tsx / html / css for the preview runtime). */
  lang: string;
  code: string;
}

export default function Playground({ runtime, variants }: { runtime: RuntimeId; variants: Variant[] }) {
  const [note, setNote] = useState<string>("");
  const [pick, setPick] = useState(0);
  useEffect(() => {
    let alive = true;
    getRunner(runtime).then((r) => alive && setNote(r.note));
    return () => {
      alive = false;
    };
  }, [runtime]);
  const v = variants[Math.min(pick, variants.length - 1)];
  return (
    <div>
      {note && <p className="runtime-note">{note}</p>}
      {variants.length > 1 && (
        <div className="runtime-tabs variant-tabs" role="tablist" aria-label="Starter">
          {variants.map((x, i) => (
            <button key={x.label} role="tab" aria-selected={i === pick} className={i === pick ? "active" : ""} onClick={() => setPick(i)}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      <CodeCell key={`${runtime}-${pick}`} runtime={runtime} lang={v.lang} initialCode={v.code} mode="run" storageKey={`playground/${runtime}/${pick}`} startEditing />
    </div>
  );
}
