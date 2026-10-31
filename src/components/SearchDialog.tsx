"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { searchLessons } from "@/lib/search";
import type { SearchIndex } from "@/lib/studyTypes";

let cached: SearchIndex | null = null;

export default function SearchDialog({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState<SearchIndex | null>(cached);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    if (!cached)
      fetch("/data/search.json")
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json() as Promise<SearchIndex>;
        })
        .then((d) => {
          cached = d;
          setIndex(d);
        })
        .catch(() => setError(true));
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hits = useMemo(() => (index ? searchLessons(index, deferred) : []), [index, deferred]);

  return (
    <div className="search-overlay" role="dialog" aria-modal="true" aria-label="Search lessons" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="search-panel">
        <div className="search-head">
          <input ref={input} className="input" type="search" placeholder="Search all lessons…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="search-results">
          {error && <p className="state state-bad">Could not load the search index.</p>}
          {!error && !index && <p className="state">Loading…</p>}
          {index && deferred.trim() && !hits.length && <p className="state">No lessons match that.</p>}
          {hits.map((h) => (
            <Link key={h.href} href={h.href} className="search-hit" onClick={onClose}>
              <strong>{h.title}</strong>
              <span>
                {h.track}
                {h.detail ? ` · ${h.detail}` : ""}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
