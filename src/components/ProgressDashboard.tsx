"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TkxCard } from "tekivex-ui";
import { readMockHistory, type MockResult } from "@/lib/mock";
import { readActivityDays, useProgress } from "@/lib/progress";
import { dueCount, readSrs, type CardState } from "@/lib/srs";
import { nextStudy, streak, weakTopics, type PlanStep, type PlanTrack } from "@/lib/stats";

export default function ProgressDashboard({ tracks, steps }: { tracks: PlanTrack[]; steps: PlanStep[] }) {
  const { progress } = useProgress();
  const [srs, setSrs] = useState<Record<string, CardState>>({});
  const [mocks, setMocks] = useState<MockResult[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setSrs(readSrs());
    setMocks(readMockHistory());
    setDays(readActivityDays());
    setNow(Date.now());
  }, []);

  const rows = useMemo(
    () =>
      tracks
        .map((t) => {
          const visited = t.lessons.filter((l) => progress.visited[l.key]).length;
          const solved = Object.keys(progress.passed).filter((k) => k.startsWith(`${t.id}/`)).length;
          return { ...t, visited, solved, pct: t.lessons.length ? Math.round((visited / t.lessons.length) * 100) : 0 };
        })
        .sort((a, b) => b.pct - a.pct || a.title.localeCompare(b.title)),
    [tracks, progress],
  );

  const active = [...days, ...Object.values(progress.passed), ...Object.values(progress.visited)];
  const current = now ? streak(active, now) : 0;
  const solved = Object.keys(progress.passed).length;
  const weak = weakTopics(srs, mocks);
  const next = nextStudy(steps, tracks, progress.visited);
  const started = rows.filter((r) => r.visited || r.solved);

  return (
    <>
      <div className="stat-row">
        <div className="stat"><strong>{current}</strong><span>day streak</span></div>
        <div className="stat"><strong>{Object.keys(progress.visited).length}</strong><span>lessons visited</span></div>
        <div className="stat"><strong>{solved}</strong><span>exercises solved</span></div>
        <div className="stat"><strong>{now ? dueCount(srs, now) : 0}</strong><span>cards due</span></div>
        <div className="stat"><strong>{mocks[0] ? `${mocks[0].score}%` : "–"}</strong><span>last mock</span></div>
      </div>

      <h2 className="section-title">Study next</h2>
      {next ? (
        <TkxCard variant="glass" padding="md">
          <p className="panel-note">{next.step.phase} · {next.track.title}</p>
          <h3 className="panel-title"><Link href={`/learn/${next.lesson.key}`}>{next.lesson.title}</Link></h3>
          <p className="panel-note">{next.step.focus}</p>
        </TkxCard>
      ) : (
        <p className="state">You have visited every lesson on the roadmap.</p>
      )}

      <h2 className="section-title">Weak topics</h2>
      {weak.length ? (
        <ul className="plain-list">
          {weak.map((w) => (
            <li key={w.href}>
              <Link href={w.href}>{w.topic}</Link> <small>{w.from}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="state">None yet. Topics you miss in review and mock rounds show up here.</p>
      )}

      <h2 className="section-title">Tracks</h2>
      {!started.length && <p className="state">Open a lesson to start tracking. All tracks are listed below.</p>}
      <div className="track-bars">
        {rows.map((r) => (
          <Link key={r.id} href={`/learn/${r.id}`} className="track-bar">
            <span className="track-bar-head">
              <span>{r.title}</span>
              <small>
                {r.visited}/{r.lessons.length} · {r.solved} solved
              </small>
            </span>
            <span className="bar" role="progressbar" aria-valuenow={r.pct} aria-valuemin={0} aria-valuemax={100} aria-label={r.title}>
              <i style={{ width: `${r.pct}%` }} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
