"use client";
import Link from "next/link";
import type { TrackOutline } from "@/lib/types";
import type { Roadmap } from "@/lib/roadmap";
import { lessonKey, useProgress } from "@/lib/progress";

export default function RoadmapView({ roadmap, outlines }: { roadmap: Roadmap; outlines: TrackOutline[] }) {
  const { progress } = useProgress();
  const byId = new Map(outlines.map((o) => [o.track.id, o]));

  const stats = (o: TrackOutline) => {
    const keys = o.modules.flatMap((m) => m.lessons.map((l) => lessonKey(o.track.id, m.meta.id, l.id)));
    const visited = keys.filter((k) => progress.visited[k]).length;
    const first = o.modules[0]?.lessons[0];
    const resume = Object.entries(progress.visited)
      .filter(([k]) => k.startsWith(o.track.id + "/"))
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    const href = resume ? `/learn/${resume}` : first ? `/learn/${o.track.id}/${o.modules[0].meta.id}/${first.id}` : `/learn/${o.track.id}`;
    return { pct: keys.length ? Math.round((visited / keys.length) * 100) : 0, lessons: keys.length, href, started: !!resume };
  };

  // "Up next": the first roadmap step whose track exists and is not yet fully visited.
  const next = roadmap.phases
    .flatMap((p) => p.steps.map((s) => ({ phase: p, step: s, o: byId.get(s.track) })))
    .find((x) => x.o && stats(x.o).pct < 100);

  return (
    <>
      {next?.o && (
        <section className="roadmap-next">
          <h2 className="section-title">Up next</h2>
          <Link href={stats(next.o).href} className={`track-card accent-${next.o.track.accent}`}>
            <div className="track-card-head">
              <span className={`dot dot-${next.o.track.accent}`} />
              <h3>{next.o.track.title}</h3>
            </div>
            <p>
              {next.phase.title}. {next.step.focus}
            </p>
            <div className="track-card-foot">
              <span>{stats(next.o).lessons} lessons</span>
              <span>{stats(next.o).started ? `Resume · ${stats(next.o).pct}%` : "Start"}</span>
            </div>
          </Link>
        </section>
      )}

      <section>
        <h2 className="section-title">Habits that run alongside every phase</h2>
        <ul className="roadmap-habits">
          {roadmap.habits.map((h, i) => (
            <li key={i}>
              {h.track && byId.get(h.track) ? <Link href={stats(byId.get(h.track)!).href}>{byId.get(h.track)!.track.title}</Link> : null}
              {h.track ? ": " : ""}
              {h.text}
            </li>
          ))}
        </ul>
      </section>

      {roadmap.phases.map((phase) => {
        const steps = phase.steps.filter((s) => byId.has(s.track));
        if (!steps.length) return null;
        return (
          <section key={phase.id} className="roadmap-phase">
            <h2 className="roadmap-phase-title">
              {phase.title} <span className="roadmap-weeks">{phase.weeks}</span>
            </h2>
            <p className="lede">{phase.goal}</p>
            <ol className="roadmap-steps">
              {steps.map((s) => {
                const o = byId.get(s.track)!;
                const st = stats(o);
                return (
                  <li key={s.track} className="roadmap-step">
                    <Link href={st.href} className="roadmap-step-link">
                      <span className={`dot dot-${o.track.accent}`} />
                      <strong>{o.track.title}</strong>
                      <span className="roadmap-step-meta">
                        {st.lessons} lessons · {st.pct === 100 ? "done" : st.started ? `${st.pct}%` : "not started"}
                      </span>
                    </Link>
                    <p>{s.focus}</p>
                    <div className="bar">
                      <div className="bar-fill" style={{ width: `${st.pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="roadmap-exit">
              <strong>You are ready to move on when:</strong> {phase.exit}
            </p>
          </section>
        );
      })}
    </>
  );
}
