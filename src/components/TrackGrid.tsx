"use client";
import Link from "next/link";
import type { TrackKind, TrackOutline } from "@/lib/types";
import { lessonKey, useProgress } from "@/lib/progress";
import { TkxCard } from "tekivex-ui";

export default function TrackGrid({ outlines }: { outlines: TrackOutline[] }) {
  const { progress } = useProgress();
  const sections: { kind: TrackKind; title: string }[] = [
    { kind: "foundations", title: "Foundations: DSA, design and architecture" },
    { kind: "language", title: "Languages" },
    { kind: "frontend", title: "Front-end and Node.js" },
    { kind: "framework", title: "Back-end frameworks" },
    { kind: "database", title: "Databases" },
    { kind: "tooling", title: "Shell, scripting and Git" },
    { kind: "platform", title: "Platform, DevOps and messaging" },
    { kind: "ai", title: "AI engineering: models, RAG and agents" },
    { kind: "career", title: "Leadership and interview craft" },
  ];

  const card = (o: TrackOutline) => {
    const lessons = o.modules.flatMap((m) => m.lessons.map((l) => lessonKey(o.track.id, m.meta.id, l.id)));
    const visited = lessons.filter((k) => progress.visited[k]).length;
    const pct = lessons.length ? Math.round((visited / lessons.length) * 100) : 0;
    const first = o.modules[0]?.lessons[0];
    const resume = Object.entries(progress.visited)
      .filter(([k]) => k.startsWith(o.track.id + "/"))
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    const href = resume ? `/learn/${resume}` : first ? `/learn/${o.track.id}/${o.modules[0].meta.id}/${first.id}` : `/learn/${o.track.id}`;
    return (
      <Link href={href} className={`track-link accent-${o.track.accent}`} key={o.track.id}>
        <TkxCard className="track-card" variant="glass" isHoverable padding="md">
        <div className="track-card-head">
          <span className={`dot dot-${o.track.accent}`} />
          <h3>{o.track.title}</h3>
        </div>
        <p>{o.track.description}</p>
        <div className="track-card-foot">
          <span>
            {o.modules.length} modules · {lessons.length} lessons
          </span>
          <span>{resume ? `Resume · ${pct}%` : "Start"}</span>
        </div>
        <div className="bar">
          <div className="bar-fill" style={{ width: `${pct}%` }} />
        </div>
        </TkxCard>
      </Link>
    );
  };

  return (
    <>
      {sections.map(({ kind, title }) => {
        const tracks = outlines.filter((o) => o.track.kind === kind);
        if (!tracks.length) return null;
        return (
          <section key={kind}>
            <h2 className="section-title">{title}</h2>
            <div className="grid">{tracks.map(card)}</div>
          </section>
        );
      })}
    </>
  );
}
