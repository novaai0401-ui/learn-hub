/** Shapes of the static JSON under /data, shared by the build-time routes and the client. */

export interface SearchIndex {
  /** [id, title] */
  tracks: [string, string][];
  /** [track index, "module/lesson", title, description, "heading|heading"] */
  lessons: [number, string, string, string, string][];
}

export interface Card {
  /** "track:hash", stable while the question text and lesson stay the same. */
  id: string;
  /** "module/lesson" */
  l: string;
  /** Lesson title */
  lt: string;
  q: string;
  a: string;
}

export interface CardFile {
  track: string;
  title: string;
  cards: Card[];
}

export interface CardManifest {
  tracks: { id: string; title: string; count: number }[];
}

let manifest: Promise<CardManifest> | null = null;
const files = new Map<string, Promise<CardFile>>();

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return (await res.json()) as T;
}

/** Client side: fetched only when a practice page asks for it, kept for the page's lifetime. */
export function loadManifest(): Promise<CardManifest> {
  manifest ??= getJson<CardManifest>("/data/cards/index.json").catch((e) => {
    manifest = null;
    throw e;
  });
  return manifest;
}

export function loadCards(track: string): Promise<CardFile> {
  let p = files.get(track);
  if (!p) {
    p = getJson<CardFile>(`/data/cards/${encodeURIComponent(track)}.json`).catch((e) => {
      files.delete(track);
      throw e;
    });
    files.set(track, p);
  }
  return p;
}
