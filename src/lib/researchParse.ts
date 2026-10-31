import type { ResearchSource } from "./researchSources";

/** Turns raw upstream payloads into feed items. All of it is untrusted: text stays text, links must be https. */

export interface ResearchItem {
  id: string;
  sourceId: string;
  kind: ResearchSource["kind"];
  sourceLabel: string;
  title: string;
  summary: string;
  url: string;
  /** ISO date */
  date: string;
  byline: string;
  tags: string[];
}

const MAX_TITLE = 300;
const MAX_SUMMARY = 700;

export function safeHttps(url: unknown, hosts?: string[]): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (hosts && !hosts.includes(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);|&#(\d+);/gi, (m, hex, dec) => {
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const tag = (xml: string, name: string) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? "";

function isoDate(v: unknown): string {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? "" : new Date(t).toISOString();
}

export function parseArxiv(xml: string, src: ResearchSource): ResearchItem[] {
  if (!/<feed[\s>]/.test(xml)) throw new Error("not an Atom feed");
  const items: ResearchItem[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const idUrl = decodeEntities(tag(e, "id")).trim();
    if (idUrl.includes("/api/errors")) throw new Error(clean(decodeEntities(tag(e, "summary")), 200) || "arXiv reported an error");
    const arxivId = /arxiv\.org\/abs\/([\w./-]+?)(?:v\d+)?$/.exec(idUrl)?.[1];
    if (!arxivId || !/^[\w./-]+$/.test(arxivId)) continue;
    const authors = [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((a) => clean(decodeEntities(a[1]), 80));
    const cats = [...e.matchAll(/<category\s[^>]*term="([^"]+)"/g)].map((c) => c[1]).filter((c) => /^[\w.-]{1,20}$/.test(c));
    items.push({
      id: `arxiv:${arxivId}`,
      sourceId: src.id,
      kind: "arxiv",
      sourceLabel: src.label,
      title: clean(decodeEntities(tag(e, "title")), MAX_TITLE),
      summary: clean(decodeEntities(tag(e, "summary")), MAX_SUMMARY),
      url: `https://arxiv.org/abs/${arxivId}`,
      date: isoDate(tag(e, "published").trim()),
      byline: authors.slice(0, 3).join(", ") + (authors.length > 3 ? " et al." : ""),
      tags: cats.filter((c) => c.startsWith("cs.")).slice(0, 4),
    });
  }
  return items;
}

interface HfRow {
  title?: unknown;
  summary?: unknown;
  publishedAt?: unknown;
  paper?: { id?: unknown; title?: unknown; summary?: unknown; upvotes?: unknown; authors?: { name?: unknown }[] };
}

export function parseHuggingFace(body: string, src: ResearchSource): ResearchItem[] {
  const rows = JSON.parse(body) as unknown;
  if (!Array.isArray(rows)) throw new Error("unexpected response");
  const items: ResearchItem[] = [];
  for (const r of rows as HfRow[]) {
    const id = r?.paper?.id;
    if (typeof id !== "string" || !/^[\w.-]{1,40}$/.test(id)) continue;
    const authors = Array.isArray(r.paper?.authors) ? r.paper.authors.map((a) => clean(a?.name, 80)).filter(Boolean) : [];
    const votes = typeof r.paper?.upvotes === "number" ? r.paper.upvotes : 0;
    items.push({
      id: `arxiv:${id}`,
      sourceId: src.id,
      kind: "hf",
      sourceLabel: src.label,
      title: clean(r.title ?? r.paper?.title, MAX_TITLE),
      summary: clean(r.summary ?? r.paper?.summary, MAX_SUMMARY),
      url: `https://huggingface.co/papers/${id}`,
      date: isoDate(r.publishedAt),
      byline: authors.slice(0, 3).join(", ") + (authors.length > 3 ? " et al." : ""),
      tags: votes ? [`${votes} upvotes`] : [],
    });
  }
  return items;
}

interface GhRelease {
  id?: unknown;
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  body?: unknown;
  draft?: unknown;
  prerelease?: unknown;
}

export function parseGithub(body: string, src: ResearchSource): ResearchItem[] {
  const rows = JSON.parse(body) as unknown;
  if (!Array.isArray(rows)) throw new Error("unexpected response");
  const items: ResearchItem[] = [];
  for (const r of rows as GhRelease[]) {
    const url = safeHttps(r?.html_url, ["github.com"]);
    if (!url || r.draft) continue;
    const name = clean(r.name || r.tag_name, MAX_TITLE);
    items.push({
      id: `${src.id}:${clean(r.tag_name, 100) || String(r.id)}`,
      sourceId: src.id,
      kind: "github",
      sourceLabel: src.label,
      title: `${src.label} ${name}`,
      summary: clean(r.body, MAX_SUMMARY),
      url,
      date: isoDate(r.published_at),
      byline: "Release",
      tags: r.prerelease ? ["pre-release"] : [],
    });
  }
  return items;
}

export function parseSource(src: ResearchSource, body: string): ResearchItem[] {
  if (src.kind === "arxiv") return parseArxiv(body, src);
  if (src.kind === "hf") return parseHuggingFace(body, src);
  return parseGithub(body, src);
}

export const TOPICS: { id: string; label: string; test: (i: ResearchItem) => boolean }[] = [
  { id: "agents", label: "Agents", test: (i) => /\bagent|\bmcp\b|langgraph/i.test(`${i.title} ${i.summary}`) || i.tags.includes("cs.MA") },
  { id: "llm", label: "LLMs", test: (i) => /\bLLMs?\b|language models?|transformer/i.test(`${i.title} ${i.summary}`) },
  { id: "rag", label: "RAG", test: (i) => /\bRAG\b|retriev/i.test(`${i.title} ${i.summary}`) },
  { id: "cs.AI", label: "cs.AI", test: (i) => i.tags.includes("cs.AI") },
  { id: "cs.LG", label: "cs.LG", test: (i) => i.tags.includes("cs.LG") },
  { id: "cs.CL", label: "cs.CL", test: (i) => i.tags.includes("cs.CL") },
  { id: "cs.MA", label: "cs.MA", test: (i) => i.tags.includes("cs.MA") },
  { id: "hf", label: "Daily papers", test: (i) => i.kind === "hf" },
  { id: "github", label: "Releases", test: (i) => i.kind === "github" },
];
