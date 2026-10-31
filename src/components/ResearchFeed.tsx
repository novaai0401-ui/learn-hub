"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TkxBadge, TkxButton, TkxCard } from "tekivex-ui";
import { parseSource, safeHttps, TOPICS, type ResearchItem } from "@/lib/researchParse";
import { RESEARCH_SOURCES, type RawResearch } from "@/lib/researchSources";

const CACHE_KEY = "learnhub.research.v1";
const SAVED_KEY = "learnhub.research.saved.v1";

interface Cache {
  /** Last time the feed endpoint answered. */
  loadedAt: number;
  sources: Record<string, { at: number; items: ResearchItem[] }>;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable or full */
  }
}

const when = (ts: number) => new Date(ts).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function ResearchFeed() {
  const [cache, setCache] = useState<Cache>({ loadedAt: 0, sources: {} });
  const [saved, setSaved] = useState<ResearchItem[]>([]);
  const [topic, setTopic] = useState("all");
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState("");
  const [failed, setFailed] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setOffline("");
    const next: Cache = readJson<Cache>(CACHE_KEY, { loadedAt: 0, sources: {} });
    try {
      const res = await fetch("/api/research", { cache: "no-store", signal: AbortSignal.timeout(45_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as RawResearch;
      const errors: string[] = [];
      for (const src of RESEARCH_SOURCES) {
        const r = raw.sources.find((s) => s.id === src.id);
        try {
          if (!r?.body) throw new Error(r?.error ?? "no data");
          next.sources[src.id] = { at: r.fetchedAt, items: parseSource(src, r.body) };
          if (r.error) errors.push(`${src.label}: ${r.error}`);
        } catch (e) {
          errors.push(`${src.label}: ${e instanceof Error ? e.message : "could not read the response"}`);
        }
      }
      setFailed(errors);
      if (errors.length < RESEARCH_SOURCES.length) next.loadedAt = raw.fetchedAt;
      else setOffline("Could not reach any source.");
      writeJson(CACHE_KEY, next);
    } catch (e) {
      setOffline(e instanceof Error ? e.message : "The feed did not answer.");
    }
    setCache(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    setSaved(readJson<ResearchItem[]>(SAVED_KEY, []));
    setCache(readJson<Cache>(CACHE_KEY, { loadedAt: 0, sources: {} }));
    void load();
  }, [load]);

  const toggleSave = (item: ResearchItem) => {
    const next = saved.some((s) => s.id === item.id) ? saved.filter((s) => s.id !== item.id) : [item, ...saved];
    setSaved(next);
    writeJson(SAVED_KEY, next);
  };

  const items = useMemo(() => {
    // A paper in both arXiv and Daily Papers shows once; the Daily Papers copy has upvotes.
    const byId = new Map<string, ResearchItem>();
    for (const s of Object.values(cache.sources)) for (const i of s.items) if (!byId.has(i.id) || i.kind === "hf") byId.set(i.id, i);
    return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [cache]);

  const shown = useMemo(() => {
    if (topic === "saved") return saved;
    const t = TOPICS.find((x) => x.id === topic);
    return t ? items.filter(t.test) : items;
  }, [items, saved, topic]);

  return (
    <>
      <div className="research-status">
        <span>
          {loading ? "Updating…" : cache.loadedAt ? `Updated ${when(cache.loadedAt)}` : "Not loaded yet"}
        </span>
        <TkxButton variant="ghost" size="sm" onClick={load} disabled={loading}>
          Reload
        </TkxButton>
      </div>
      <p className="panel-note">Sources refresh at most once an hour.</p>
      {offline && (
        <p className="state state-bad" role="alert">
          Offline or unavailable ({offline}). {items.length ? "Showing the last saved copy." : "No saved copy yet."}
        </p>
      )}
      {!offline && failed.length > 0 && (
        <p className="state state-warn" role="status">
          Some sources failed, older items kept where available. {failed.join("; ")}
        </p>
      )}
      <div className="chip-row chip-scroll" role="group" aria-label="Filter">
        {[{ id: "all", label: "All" }, { id: "saved", label: `Saved (${saved.length})` }, ...TOPICS].map((t) => (
          <button key={t.id} type="button" className={`toggle ${topic === t.id ? "on" : ""}`} aria-pressed={topic === t.id} onClick={() => setTopic(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {!loading && !shown.length && <p className="state">Nothing to show here.</p>}
      <div className="feed">
        {shown.map((i) => {
          // Checked again here because saved and cached items come back out of storage.
          const href = safeHttps(i.url);
          const isSaved = saved.some((s) => s.id === i.id);
          return (
            <TkxCard key={i.id} variant="glass" padding="md" className="feed-item">
              <div className="feed-meta">
                <TkxBadge variant="info">{i.sourceLabel}</TkxBadge>
                <span>{i.date ? new Date(i.date).toLocaleDateString() : ""}</span>
                {i.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <h3>{href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{i.title}</a> : i.title}</h3>
              {i.byline && <p className="feed-by">{i.byline}</p>}
              {i.summary && <p className="feed-sum">{i.summary}</p>}
              <TkxButton variant="ghost" size="sm" onClick={() => toggleSave(i)}>
                {isSaved ? "Remove bookmark" : "Bookmark"}
              </TkxButton>
            </TkxCard>
          );
        })}
      </div>
    </>
  );
}
