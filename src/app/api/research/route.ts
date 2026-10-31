import { NextResponse } from "next/server";
import { RESEARCH_SOURCES, type RawResearch, type ResearchSource } from "@/lib/researchSources";

/**
 * Fetches only the fixed list in researchSources.ts and returns the raw payloads; the client parses them, the
 * same as on Android. It reads no input and runs no code, so unlike /api/execute it stays on with LEARNHUB_LAN.
 */
export const dynamic = "force-dynamic";

const USER_AGENT = "LearnHub/1.0 (personal study app; research feed)";
const FRESH_MS = 60 * 60_000;
const RETRY_MS = 5 * 60_000;
const MAX_BYTES = 3_000_000;

interface Entry {
  triedAt: number;
  okAt: number;
  body?: string;
  error?: string;
}

const cache = new Map<string, Entry>();
let refreshing: Promise<void> | null = null;

async function fetchSource(src: ResearchSource): Promise<string> {
  const res = await fetch(src.url, {
    headers: { "User-Agent": USER_AGENT, Accept: src.kind === "arxiv" ? "application/atom+xml" : "application/json" },
    // An allowlisted URL must not be able to send us somewhere else.
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("response too large");
  return text;
}

async function refresh(now: number) {
  const stale = RESEARCH_SOURCES.filter((s) => {
    const e = cache.get(s.id);
    return !e || now - e.triedAt >= (e.error ? RETRY_MS : FRESH_MS);
  });
  await Promise.all(
    stale.map(async (s) => {
      const prev = cache.get(s.id);
      try {
        cache.set(s.id, { triedAt: now, okAt: Date.now(), body: await fetchSource(s) });
      } catch (e) {
        // Keep the last good copy alongside the error.
        cache.set(s.id, { triedAt: now, okAt: prev?.okAt ?? 0, body: prev?.body, error: e instanceof Error ? e.message : "fetch failed" });
      }
    }),
  );
}

export async function GET() {
  // Overlapping page loads share one refresh.
  refreshing ??= refresh(Date.now()).finally(() => {
    refreshing = null;
  });
  await refreshing;
  const payload: RawResearch = {
    fetchedAt: Date.now(),
    sources: RESEARCH_SOURCES.map((s) => {
      const e = cache.get(s.id);
      return { id: s.id, ok: !!e?.body, fetchedAt: e?.okAt ?? 0, body: e?.body, error: e?.error };
    }),
  };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
