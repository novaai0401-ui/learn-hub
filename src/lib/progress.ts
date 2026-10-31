"use client";
import { useCallback, useEffect, useState } from "react";

/** Progress and drafts live in localStorage; the content repo stays the single source of truth. */

const PROGRESS_KEY = "learnhub.progress.v1";
const DRAFT_PREFIX = "learnhub.draft.v1:";

export interface Progress {
  /** "track/module/lesson#exerciseId" -> timestamp passed */
  passed: Record<string, number>;
  /** "track/module/lesson" -> timestamp of last visit */
  visited: Record<string, number>;
}

function read(): Progress {
  if (typeof window === "undefined") return { passed: {}, visited: {} };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as Progress) : { passed: {}, visited: {} };
  } catch {
    return { passed: {}, visited: {} };
  }
}

function write(p: Progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    window.dispatchEvent(new Event("learnhub-progress"));
  } catch {
    /* storage unavailable */
  }
}

/** Timestamps of days with activity; `visited` keeps only the latest visit per lesson, so a streak needs this. */
const DAYS_KEY = "learnhub.days.v1";

export function readActivityDays(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(DAYS_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? (v as number[]) : [];
  } catch {
    return [];
  }
}

export function logActivity() {
  try {
    const days = readActivityDays();
    const now = Date.now();
    const last = days[days.length - 1];
    if (last !== undefined && new Date(last).toDateString() === new Date(now).toDateString()) return;
    localStorage.setItem(DAYS_KEY, JSON.stringify([...days, now].slice(-400)));
  } catch {
    /* storage unavailable */
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<Progress>({ passed: {}, visited: {} });
  useEffect(() => {
    setProgress(read());
    const h = () => setProgress(read());
    window.addEventListener("learnhub-progress", h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener("learnhub-progress", h);
      window.removeEventListener("storage", h);
    };
  }, []);

  const markPassed = useCallback((key: string) => {
    const p = read();
    if (!p.passed[key]) {
      p.passed[key] = Date.now();
      write(p);
      logActivity();
    }
  }, []);

  const markVisited = useCallback((lessonKey: string) => {
    const p = read();
    p.visited[lessonKey] = Date.now();
    write(p);
    logActivity();
  }, []);

  const resetAll = useCallback(() => write({ passed: {}, visited: {} }), []);

  return { progress, markPassed, markVisited, resetAll };
}

export { lessonKey } from "./keys";

export function loadDraft(key: string): string | null {
  try {
    return localStorage.getItem(DRAFT_PREFIX + key);
  } catch {
    return null;
  }
}

export function saveDraft(key: string, code: string) {
  try {
    localStorage.setItem(DRAFT_PREFIX + key, code);
  } catch {
    /* ignore */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(DRAFT_PREFIX + key);
  } catch {
    /* ignore */
  }
}
