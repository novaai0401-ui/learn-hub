import type { SearchIndex } from "./studyTypes";

export interface SearchHit {
  href: string;
  title: string;
  track: string;
  detail: string;
  score: number;
}

function scoreField(text: string, token: string, whole: number, prefix: number, part: number): number {
  const i = text.indexOf(token);
  if (i < 0) return 0;
  if (text === token) return whole * 2;
  const atWord = i === 0 || !/[a-z0-9]/.test(text[i - 1]);
  if (!atWord) return part;
  const after = text[i + token.length];
  return after === undefined || !/[a-z0-9]/.test(after) ? whole : prefix;
}

/** Every word must match somewhere; title beats headings beats description. */
export function searchLessons(index: SearchIndex, query: string, limit = 30): SearchHit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const hits: SearchHit[] = [];
  for (const [ti, path, title, desc, headings] of index.lessons) {
    const [trackId, trackTitle] = index.tracks[ti];
    const fields = { title: title.toLowerCase(), heads: headings.toLowerCase(), desc: desc.toLowerCase(), track: trackTitle.toLowerCase() };
    let score = 0;
    let matched = true;
    for (const t of tokens) {
      const s =
        scoreField(fields.title, t, 12, 8, 4) + scoreField(fields.heads, t, 5, 3, 1.5) + scoreField(fields.desc, t, 3, 2, 1) + scoreField(fields.track, t, 3, 2, 0.5);
      if (!s) {
        matched = false;
        break;
      }
      score += s;
    }
    if (!matched) continue;
    if (fields.title.includes(query.toLowerCase().trim())) score += 6;
    const heading = headings.split("|").find((h) => tokens.some((t) => h.toLowerCase().includes(t)));
    hits.push({ href: `/learn/${trackId}/${path}`, title, track: trackTitle, detail: !fields.title.includes(tokens[0]) && heading ? heading : desc, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}
