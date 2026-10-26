import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cache } from "react";
import { parseLessonBody } from "./parseLesson";
import type { Lesson, LessonMeta, LessonRef, ModuleMeta, TrackMeta, TrackOutline } from "./types";

const CONTENT_DIR = path.join(process.cwd(), "content");

async function readJson<T>(p: string): Promise<T> {
  return JSON.parse(await fs.readFile(p, "utf8")) as T;
}

async function listDirs(p: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(p, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return [];
  }
}

export async function getTracks(): Promise<TrackMeta[]> {
  const ids = await listDirs(CONTENT_DIR);
  const tracks: TrackMeta[] = [];
  for (const id of ids) {
    try {
      const meta = await readJson<Omit<TrackMeta, "id">>(path.join(CONTENT_DIR, id, "track.json"));
      tracks.push({ ...meta, id });
    } catch {
      /* skip folders without track.json */
    }
  }
  return tracks.sort((a, b) => a.order - b.order);
}

export async function getTrack(trackId: string): Promise<TrackMeta | null> {
  try {
    const meta = await readJson<Omit<TrackMeta, "id">>(path.join(CONTENT_DIR, trackId, "track.json"));
    return { ...meta, id: trackId };
  } catch {
    return null;
  }
}

/** Front-matter list items like `- Topic: detail` parse as objects in YAML; render them as text. */
function toText(v: unknown): string {
  if (v && typeof v === "object") return Object.entries(v as Record<string, unknown>).map(([k, x]) => (x == null ? k : `${k}: ${toText(x)}`)).join("; ");
  return String(v ?? "");
}

/** gray-matter throws on malformed YAML (e.g. an unquoted colon in a title); degrade to a readable title instead. */
function safeMatter(raw: string, id: string): { data: Record<string, unknown>; content: string } {
  try {
    return matter(raw) as { data: Record<string, unknown>; content: string };
  } catch (e) {
    const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
    return { data: { title: `${id} (front matter error)`, description: msg }, content: raw.replace(/^---[\s\S]*?---/, "") };
  }
}

async function readLessonMeta(file: string, id: string): Promise<LessonMeta> {
  const raw = await fs.readFile(file, "utf8");
  const { data } = safeMatter(raw, id);
  return {
    id,
    title: toText(data.title ?? id),
    description: toText(data.description ?? ""),
    minutes: Number(data.minutes ?? 10),
    objectives: Array.isArray(data.objectives) ? data.objectives.map(toText) : [],
  };
}

/**
 * Kept across requests: re-parsing every lesson's front matter on each home-page visit took seconds.
 * The cache key is the modification time of every file in the track, so edits still show up immediately.
 */
const outlineCache = new Map<string, { sig: string; outline: TrackOutline | null; checkedAt: number }>();

async function trackSignature(trackDir: string): Promise<string> {
  const parts: string[] = [];
  const walk = async (dir: string) => {
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p);
      else parts.push(`${p}:${(await fs.stat(p)).mtimeMs}`);
    }
  };
  await walk(trackDir);
  return parts.sort().join("|");
}

async function loadTrackOutline(trackId: string): Promise<TrackOutline | null> {
  const track = await getTrack(trackId);
  if (!track) return null;
  const trackDir = path.join(CONTENT_DIR, trackId);
  const moduleIds = await listDirs(trackDir);
  const modules: TrackOutline["modules"] = [];
  for (const mid of moduleIds) {
    const mdir = path.join(trackDir, mid);
    let meta: ModuleMeta;
    try {
      meta = { ...(await readJson<Omit<ModuleMeta, "id">>(path.join(mdir, "module.json"))), id: mid };
    } catch {
      continue;
    }
    const files = (await fs.readdir(mdir)).filter((f) => f.endsWith(".md")).sort();
    const lessons: LessonMeta[] = [];
    for (const f of files) {
      lessons.push(await readLessonMeta(path.join(mdir, f), f.replace(/\.md$/, "")));
    }
    modules.push({ meta, lessons });
  }
  return { track, modules };
}

// Also deduplicated per request: the lesson page, its metadata and getLesson all need the same outline.
export const getTrackOutline = cache(async function getTrackOutline(trackId: string): Promise<TrackOutline | null> {
  const recent = outlineCache.get(trackId);
  // Statting every lesson file is itself slow on Windows; re-check at most every few seconds.
  if (recent && Date.now() - recent.checkedAt < 3000) return recent.outline;
  const trackDir = path.join(CONTENT_DIR, trackId);
  let sig: string;
  try {
    sig = await trackSignature(trackDir);
  } catch {
    return null;
  }
  const hit = outlineCache.get(trackId);
  if (hit && hit.sig === sig) {
    hit.checkedAt = Date.now();
    return hit.outline;
  }
  const outline = await loadTrackOutline(trackId);
  outlineCache.set(trackId, { sig, outline, checkedAt: Date.now() });
  return outline;
});

/** Just what track cards need (ids and counts), so the home page and roadmap stay small. */
export async function getTrackSummaries(): Promise<TrackOutline[]> {
  return (await getAllOutlines()).map((o) => ({
    track: o.track,
    modules: o.modules.map((m) => ({
      meta: { id: m.meta.id, title: "", description: "" },
      lessons: m.lessons.map((l) => ({ id: l.id, title: "", description: "", minutes: 0, objectives: [] })),
    })),
  }));
}

export async function getAllOutlines(): Promise<TrackOutline[]> {
  const tracks = await getTracks();
  const outlines = await Promise.all(tracks.map((t) => getTrackOutline(t.id)));
  return outlines.filter((o): o is TrackOutline => !!o);
}

export const getLesson = cache(async function getLesson(trackId: string, moduleId: string, lessonId: string): Promise<Lesson | null> {
  const outline = await getTrackOutline(trackId);
  if (!outline) return null;
  const mod = outline.modules.find((m) => m.meta.id === moduleId);
  if (!mod) return null;
  const file = path.join(CONTENT_DIR, trackId, moduleId, `${lessonId}.md`);
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
  const { data, content } = safeMatter(raw, lessonId);
  const meta: LessonMeta = {
    id: lessonId,
    title: toText(data.title ?? lessonId),
    description: toText(data.description ?? ""),
    minutes: Number(data.minutes ?? 10),
    objectives: Array.isArray(data.objectives) ? data.objectives.map(toText) : [],
  };
  const parsed = parseLessonBody(content);

  // flat ordered list for prev/next
  const flat: LessonRef[] = [];
  for (const m of outline.modules)
    for (const l of m.lessons)
      flat.push({ trackId, moduleId: m.meta.id, lessonId: l.id, title: l.title });
  const idx = flat.findIndex((r) => r.moduleId === moduleId && r.lessonId === lessonId);

  return {
    track: outline.track,
    module: mod.meta,
    meta,
    segments: parsed.segments,
    setup: parsed.setup,
    expectations: parsed.expectations,
    solutions: parsed.solutions,
    prev: idx > 0 ? flat[idx - 1] : undefined,
    next: idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : undefined,
  };
});

export async function getAllLessonParams(): Promise<Array<{ track: string; module: string; lesson: string }>> {
  const outlines = await getAllOutlines();
  const out: Array<{ track: string; module: string; lesson: string }> = [];
  for (const o of outlines)
    for (const m of o.modules)
      for (const l of m.lessons) out.push({ track: o.track.id, module: m.meta.id, lesson: l.id });
  return out;
}
