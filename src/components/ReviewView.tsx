"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TkxButton, TkxCard } from "tekivex-ui";
import { logActivity } from "@/lib/progress";
import { readChosenTracks, readSrs, schedule, writeCard, writeChosenTracks, DAY, type CardState, type Grade } from "@/lib/srs";
import { loadCards, loadManifest, type Card, type CardManifest } from "@/lib/studyTypes";
import { RichText, TrackPicker } from "./TrackPicker";

const NEW_PER_DAY = 15;
const GRADES: { grade: Grade; label: string }[] = [
  { grade: "again", label: "Again" },
  { grade: "hard", label: "Hard" },
  { grade: "good", label: "Good" },
  { grade: "easy", label: "Easy" },
];

type Item = Card & { track: string };

export default function ReviewView() {
  const [manifest, setManifest] = useState<CardManifest | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [srs, setSrs] = useState<Record<string, CardState>>({});
  const [queue, setQueue] = useState<Item[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setSrs(readSrs());
    setNow(Date.now());
    setSelected(readChosenTracks());
    loadManifest().then(setManifest).catch((e: Error) => setError(e.message));
  }, []);

  const due = useMemo(() => Object.values(srs).filter((c) => c.due <= now && selected.includes(c.track)).length, [srs, now, selected]);
  const newToday = useMemo(() => Object.values(srs).filter((c) => now - c.first < DAY && new Date(c.first).toDateString() === new Date(now).toDateString()).length, [srs, now]);
  const newLeft = Math.max(0, NEW_PER_DAY - newToday);

  const choose = (ids: string[]) => {
    setSelected(ids);
    writeChosenTracks(ids);
  };

  const start = async () => {
    setError("");
    try {
      const files = await Promise.all(selected.map(loadCards));
      const all = files.flatMap((f) => f.cards.map((c) => ({ ...c, track: f.track })));
      const t = Date.now();
      const dueItems = all.filter((c) => srs[c.id] && srs[c.id].due <= t).sort((a, b) => srs[a.id].due - srs[b.id].due);
      const fresh = all.filter((c) => !srs[c.id]).slice(0, newLeft);
      setQueue([...dueItems, ...fresh]);
      setDone(0);
      setRevealed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the cards.");
    }
  };

  const grade = (g: Grade) => {
    if (!queue?.length) return;
    const [card, ...rest] = queue;
    const t = Date.now();
    const next = schedule(srs[card.id], g, t, { topic: card.lt, track: card.track, lesson: card.l });
    writeCard(card.id, next);
    logActivity();
    setSrs({ ...srs, [card.id]: next });
    setDone(done + 1);
    setRevealed(false);
    // "Again" comes back at the end of this session.
    setQueue(g === "again" ? [...rest, card] : rest);
  };

  if (error && !manifest) return <p className="state state-bad">{error}</p>;
  if (!manifest) return <p className="state">Loading tracks…</p>;

  if (queue === null) {
    return (
      <TkxCard variant="glass" padding="md">
        <h2 className="panel-title">Choose tracks</h2>
        <TrackPicker tracks={manifest.tracks} selected={selected} onChange={choose} />
        <p className="panel-note">
          {selected.length ? `${due} due · up to ${newLeft} new today` : "Pick at least one track."}
        </p>
        {error && <p className="state state-bad">{error}</p>}
        <TkxButton className="btn-run" onClick={start} disabled={!selected.length}>
          Start review
        </TkxButton>
      </TkxCard>
    );
  }

  const card = queue[0];
  if (!card) {
    return (
      <TkxCard variant="glass" padding="md">
        <h2 className="panel-title">{done ? `Done: ${done} reviews` : "Nothing due right now"}</h2>
        <p className="panel-note">{done ? "Come back tomorrow for what is due next." : "All caught up, and today's new cards are used."}</p>
        <TkxButton variant="ghost" onClick={() => setQueue(null)}>
          Back
        </TkxButton>
      </TkxCard>
    );
  }

  return (
    <TkxCard variant="glass" padding="md">
      <p className="panel-note">
        {queue.length} left · {done} done ·{" "}
        <Link href={`/learn/${card.track}/${card.l}`}>{card.lt}</Link>
      </p>
      <h2 className="card-q">{card.q}</h2>
      {revealed ? (
        <>
          <RichText text={card.a} />
          <div className="grade-row">
            {GRADES.map((g) => (
              <TkxButton key={g.grade} variant={g.grade === "good" ? "solid" : "ghost"} onClick={() => grade(g.grade)}>
                {g.label}
              </TkxButton>
            ))}
          </div>
        </>
      ) : (
        <TkxButton className="btn-run" onClick={() => setRevealed(true)}>
          Show answer
        </TkxButton>
      )}
    </TkxCard>
  );
}
