import "server-only";
import { getAllOutlines, getLesson } from "./content";
import { extractHeadings, extractQA, shortHash } from "./qa";
import type { CardFile, CardManifest, SearchIndex } from "./studyTypes";
import type { TrackOutline } from "./types";

/** Build-time data behind /data/*.json: read once while prerendering, then served as static files. */

async function lessonMarkdown(track: string, module: string, lesson: string): Promise<string> {
  const l = await getLesson(track, module, lesson);
  return (l?.segments ?? []).flatMap((s) => (s.type === "markdown" ? [s.content] : [])).join("\n\n");
}

export async function buildSearchIndex(): Promise<SearchIndex> {
  const outlines = await getAllOutlines();
  const lessons: SearchIndex["lessons"] = [];
  for (const [ti, o] of outlines.entries())
    for (const m of o.modules)
      for (const l of m.lessons) {
        const md = await lessonMarkdown(o.track.id, m.meta.id, l.id);
        lessons.push([ti, `${m.meta.id}/${l.id}`, l.title, l.description.slice(0, 110), extractHeadings(md, 8).join("|")]);
      }
  return { tracks: outlines.map((o) => [o.track.id, o.track.title]), lessons };
}

async function cardsFor(o: TrackOutline): Promise<CardFile> {
  const cards: CardFile["cards"] = [];
  for (const m of o.modules)
    for (const l of m.lessons) {
      const md = await lessonMarkdown(o.track.id, m.meta.id, l.id);
      for (const qa of extractQA(md)) {
        const key = `${m.meta.id}/${l.id}`;
        cards.push({ id: `${o.track.id}:${shortHash(`${key}#${qa.q}`)}`, l: key, lt: l.title, q: qa.q, a: qa.a });
      }
    }
  return { track: o.track.id, title: o.track.title, cards };
}

export async function buildCardFile(trackId: string): Promise<CardFile | null> {
  const o = (await getAllOutlines()).find((x) => x.track.id === trackId);
  return o ? cardsFor(o) : null;
}

export async function buildCardManifest(): Promise<CardManifest> {
  const tracks: CardManifest["tracks"] = [];
  for (const o of await getAllOutlines()) {
    const n = (await cardsFor(o)).cards.length;
    if (n) tracks.push({ id: o.track.id, title: o.track.title, count: n });
  }
  return { tracks };
}
