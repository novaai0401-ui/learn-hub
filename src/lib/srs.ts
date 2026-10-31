/** SM-2-style spaced repetition. The scheduling is pure; storage is a thin localStorage wrapper. */

export type Grade = "again" | "hard" | "good" | "easy";

export interface CardState {
  /** Consecutive successful reviews. */
  reps: number;
  /** Days until the next review. */
  interval: number;
  ease: number;
  lapses: number;
  /** Timestamp of the next review. */
  due: number;
  /** First reviewed. */
  first: number;
  last: number;
  /** Lesson title, kept so the dashboard can name weak topics without loading card files. */
  topic: string;
  track: string;
  /** "module/lesson" */
  lesson: string;
}

export const DAY = 86_400_000;
const AGAIN_DELAY = 10 * 60_000;
const MIN_EASE = 1.3;

type Meta = Pick<CardState, "topic" | "track" | "lesson">;

export function schedule(prev: CardState | undefined, grade: Grade, now: number, meta: Meta): CardState {
  const reps = prev?.reps ?? 0;
  const interval = prev?.interval ?? 0;
  const ease = prev?.ease ?? 2.5;
  const base = { ...meta, first: prev?.first ?? now, last: now, lapses: prev?.lapses ?? 0 };

  if (grade === "again") {
    return { ...base, reps: 0, interval: 0, ease: Math.max(MIN_EASE, ease - 0.2), lapses: base.lapses + (prev ? 1 : 0), due: now + AGAIN_DELAY };
  }
  let nextEase = ease;
  let days: number;
  if (grade === "hard") {
    nextEase = Math.max(MIN_EASE, ease - 0.15);
    days = reps === 0 ? 1 : Math.max(interval + 1, Math.round(interval * 1.2));
  } else if (grade === "good") {
    days = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(interval * ease);
  } else {
    nextEase = ease + 0.15;
    days = reps === 0 ? 4 : Math.max(7, Math.round(interval * ease * 1.3));
  }
  return { ...base, reps: reps + 1, interval: days, ease: nextEase, due: now + days * DAY };
}

export function isWeak(c: CardState): boolean {
  return c.lapses > 0 || c.ease < 2.2;
}

const KEY = "learnhub.srs.v1";
const TRACKS_KEY = "learnhub.srs.tracks.v1";

export function readSrs(): Record<string, CardState> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, CardState>) ?? {};
  } catch {
    return {};
  }
}

export function writeCard(id: string, state: CardState) {
  try {
    const all = readSrs();
    all[id] = state;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

export function dueCount(all: Record<string, CardState>, now: number): number {
  return Object.values(all).filter((c) => c.due <= now).length;
}

export function readChosenTracks(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(TRACKS_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeChosenTracks(ids: string[]) {
  try {
    localStorage.setItem(TRACKS_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}
