"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TkxButton } from "tekivex-ui";
import type { TrackOutline } from "@/lib/types";
import { lessonKey, useProgress } from "@/lib/progress";

export default function Sidebar({ outline }: { outline: TrackOutline }) {
  const path = usePathname();
  const { progress } = useProgress();
  const t = outline.track;
  // On phones the contents are folded away so the lesson comes first; picking a lesson folds them again.
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const total = outline.modules.reduce((n, m) => n + m.lessons.length, 0);
  return (
    <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
      <div className="sidebar-head">
        <Link href={`/learn/${t.id}`} className="sidebar-title">
          <span className={`dot dot-${t.accent}`} /> {t.title}
        </Link>
        <TkxButton className="sidebar-toggle" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Hide contents" : `Contents · ${total} lessons`}
        </TkxButton>
      </div>
      <div className="sidebar-body">
      {outline.modules.map((m, mi) => (
        <div className="sidebar-module" key={m.meta.id}>
          <div className="sidebar-module-title">
            <span className="muted">{String(mi + 1).padStart(2, "0")}</span> {m.meta.title}
          </div>
          <ul>
            {m.lessons.map((l) => {
              const href = `/learn/${t.id}/${m.meta.id}/${l.id}`;
              const lk = lessonKey(t.id, m.meta.id, l.id);
              const visited = !!progress.visited[lk];
              const active = path === href;
              return (
                <li key={l.id}>
                  <Link href={href} className={`sidebar-lesson ${active ? "active" : ""} ${visited ? "visited" : ""}`}>
                    {l.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="sidebar-foot">
        <Link href={`/playground/${t.runtime}`}>Open {t.kind === "database" ? "console" : "scratchpad"} →</Link>
      </div>
      </div>
    </aside>
  );
}
