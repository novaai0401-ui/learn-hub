import type { Card } from "./studyTypes";

/** Mock interview: question picking, scoring and history. */

export type MockQuestion = Card & { track: string; trackTitle: string };
/** 1 = nailed it, 0.5 = partly, 0 = missed. null = time ran out first. */
export type MockMark = 1 | 0.5 | 0 | null;

export interface MockResult {
  at: number;
  tracks: string[];
  total: number;
  /** 0..100 */
  score: number;
  seconds: number;
  /** Lesson titles that were missed or partly answered, worst first. */
  weak: { topic: string; track: string; lesson: string; lost: number }[];
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Takes turns between tracks so one large track cannot crowd out the others. */
export function pickQuestions(byTrack: MockQuestion[][], count: number, rand: () => number = Math.random): MockQuestion[] {
  const pools = byTrack.map((p) => shuffle(p, rand)).filter((p) => p.length);
  const out: MockQuestion[] = [];
  while (out.length < count && pools.some((p) => p.length)) {
    for (const p of pools) {
      const q = p.pop();
      if (q && out.length < count) out.push(q);
    }
  }
  return shuffle(out, rand);
}

export function scoreRound(questions: MockQuestion[], marks: MockMark[], tracks: string[], seconds: number, at: number): MockResult {
  const earned = marks.reduce<number>((n, m) => n + (m ?? 0), 0);
  const weak = new Map<string, MockResult["weak"][number]>();
  questions.forEach((q, i) => {
    const lost = 1 - (marks[i] ?? 0);
    if (!lost) return;
    const key = `${q.track}/${q.l}`;
    const row = weak.get(key) ?? { topic: q.lt, track: q.track, lesson: q.l, lost: 0 };
    row.lost += lost;
    weak.set(key, row);
  });
  return {
    at,
    tracks,
    total: questions.length,
    score: questions.length ? Math.round((earned / questions.length) * 100) : 0,
    seconds,
    weak: [...weak.values()].sort((a, b) => b.lost - a.lost).slice(0, 8),
  };
}

const KEY = "learnhub.mock.v1";

export function readMockHistory(): MockResult[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? (v as MockResult[]) : [];
  } catch {
    return [];
  }
}

export function addMockResult(r: MockResult) {
  try {
    localStorage.setItem(KEY, JSON.stringify([r, ...readMockHistory()].slice(0, 50)));
  } catch {
    /* storage unavailable */
  }
}
