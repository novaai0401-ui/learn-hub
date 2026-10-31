import type { MockResult } from "./mock";
import type { CardState } from "./srs";
import { isWeak } from "./srs";

/** Pure dashboard calculations. */

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Consecutive active days ending today; a streak survives until the end of the day after the last activity. */
export function streak(timestamps: number[], now: number): number {
  const days = new Set(timestamps.map(dayKey));
  const cursor = new Date(now);
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export interface WeakTopic {
  topic: string;
  href: string;
  weight: number;
  from: string;
}

export function weakTopics(srs: Record<string, CardState>, mocks: MockResult[], limit = 8): WeakTopic[] {
  const map = new Map<string, WeakTopic>();
  const add = (track: string, lesson: string, topic: string, weight: number, from: string) => {
    const href = `/learn/${track}/${lesson}`;
    const row = map.get(href) ?? { topic, href, weight: 0, from };
    row.weight += weight;
    if (!row.from.includes(from)) row.from += ` + ${from}`;
    map.set(href, row);
  };
  for (const c of Object.values(srs)) if (isWeak(c)) add(c.track, c.lesson, c.topic, 1 + c.lapses, "review");
  for (const m of mocks.slice(0, 10)) for (const w of m.weak) add(w.track, w.lesson, w.topic, w.lost, "mock");
  return [...map.values()].sort((a, b) => b.weight - a.weight).slice(0, limit);
}

export interface PlanStep {
  track: string;
  focus: string;
  phase: string;
}
export interface PlanTrack {
  id: string;
  title: string;
  /** Ordered lessons: key is "track/module/lesson". */
  lessons: { key: string; title: string }[];
}

/** The first roadmap step with an unvisited lesson, and that lesson. */
export function nextStudy(steps: PlanStep[], tracks: PlanTrack[], visited: Record<string, number>) {
  for (const step of steps) {
    const t = tracks.find((x) => x.id === step.track);
    const lesson = t?.lessons.find((l) => !visited[l.key]);
    if (t && lesson) return { step, track: t, lesson };
  }
  return null;
}
