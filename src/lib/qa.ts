/** Pure helpers that read lesson markdown (with code cells already removed). Used at build time. */

export interface QA {
  q: string;
  a: string;
}

// Both forms are in use: `**Q: ...**` and a list item `- **...?**`, with the answer quoted below.
const QUESTION = /^(?:[-*]\s+)?\*\*(?:Q\d*[:.]\s*)?(.+?)\*\*\s*$/;

/** Reads the `## Interview check` section: `**Q: ...**` followed by a `> answer` blockquote. */
export function extractQA(markdown: string): QA[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+Interview check\s*$/i.test(l));
  if (start < 0) return [];
  const out: QA[] = [];
  let current: { q: string; a: string[] } | null = null;
  const flush = () => {
    if (current && current.a.join("").trim()) out.push({ q: current.q, a: current.a.join("\n").trim() });
    current = null;
  };
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const m = QUESTION.exec(line);
    if (m) {
      flush();
      current = { q: m[1].trim(), a: [] };
    } else if (current && line.trimStart().startsWith(">")) {
      (current as { a: string[] }).a.push(line.trimStart().replace(/^>\s?/, ""));
    }
  }
  flush();
  return out;
}

/** `##` and `###` headings, without the boilerplate ones every lesson has. */
export function extractHeadings(markdown: string, max = 10): string[] {
  const out: string[] = [];
  for (const m of markdown.matchAll(/^#{2,3}\s+(.+?)\s*$/gm)) {
    const h = m[1].replace(/[`*_]/g, "");
    if (/^(interview check|exercises?|summary|recap|why this matters)$/i.test(h)) continue;
    out.push(h.replace(/\|/g, "/"));
    if (out.length >= max) break;
  }
  return out;
}

/** FNV-1a: a short id that stays the same when questions are reordered. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
