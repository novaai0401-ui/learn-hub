"use client";
import { useEffect, useState } from "react";
import type { RuntimeId } from "@/lib/types";
import { getRunner } from "@/runners/registry";
import CodeCell from "./CodeCell";

export default function Playground({ runtime, starter }: { runtime: RuntimeId; starter: string }) {
  const [note, setNote] = useState<string>("");
  useEffect(() => {
    let alive = true;
    getRunner(runtime).then((r) => alive && setNote(r.note));
    return () => {
      alive = false;
    };
  }, [runtime]);
  return (
    <div>
      {note && <p className="runtime-note">{note}</p>}
      <CodeCell key={runtime} runtime={runtime} lang={runtime} initialCode={starter} mode="run" storageKey={`playground/${runtime}`} />
    </div>
  );
}
