"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TkxButton, TkxCard } from "tekivex-ui";
import { addMockResult, pickQuestions, readMockHistory, scoreRound, type MockMark, type MockQuestion, type MockResult } from "@/lib/mock";
import { logActivity } from "@/lib/progress";
import { readChosenTracks } from "@/lib/srs";
import { loadCards, loadManifest, type CardManifest } from "@/lib/studyTypes";
import { RichText, TrackPicker } from "./TrackPicker";

const COUNTS = [5, 10, 15, 20];
const MINUTES = [5, 10, 20, 30];

interface Round {
  questions: MockQuestion[];
  marks: MockMark[];
  index: number;
  startedAt: number;
  deadline: number;
}

function Options({ label, values, value, unit, onChange }: { label: string; values: number[]; value: number; unit: string; onChange: (v: number) => void }) {
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {values.map((v) => (
        <button key={v} type="button" className={`toggle ${v === value ? "on" : ""}`} aria-pressed={v === value} onClick={() => onChange(v)}>
          {v} {unit}
        </button>
      ))}
    </div>
  );
}

export default function MockView() {
  const [manifest, setManifest] = useState<CardManifest | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [count, setCount] = useState(10);
  const [minutes, setMinutes] = useState(10);
  const [round, setRound] = useState<Round | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [left, setLeft] = useState(0);
  const [result, setResult] = useState<MockResult | null>(null);
  const [history, setHistory] = useState<MockResult[]>([]);

  useEffect(() => {
    setHistory(readMockHistory());
    setSelected(readChosenTracks());
    loadManifest().then(setManifest).catch((e: Error) => setError(e.message));
  }, []);

  const finish = useCallback(
    (r: Round) => {
      const now = Date.now();
      const res = scoreRound(r.questions, r.marks, selected, Math.round((now - r.startedAt) / 1000), now);
      addMockResult(res);
      logActivity();
      setHistory(readMockHistory());
      setResult(res);
      setRound(null);
    },
    [selected],
  );

  // Counts down from a fixed deadline, so a phone that sleeps mid-round still ends on time.
  useEffect(() => {
    if (!round) return;
    const tick = () => {
      const ms = round.deadline - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) finish(round);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [round, finish]);

  const start = async () => {
    setError("");
    try {
      const files = await Promise.all(selected.map(loadCards));
      const questions = pickQuestions(
        files.map((f) => f.cards.map((c) => ({ ...c, track: f.track, trackTitle: f.title }))),
        count,
      );
      const now = Date.now();
      setResult(null);
      setRevealed(false);
      setRound({ questions, marks: questions.map(() => null), index: 0, startedAt: now, deadline: now + minutes * 60_000 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the questions.");
    }
  };

  const mark = (m: Exclude<MockMark, null>) => {
    if (!round) return;
    const marks = round.marks.map((x, i) => (i === round.index ? m : x));
    const next = { ...round, marks, index: round.index + 1 };
    setRevealed(false);
    if (next.index >= round.questions.length) finish(next);
    else setRound(next);
  };

  if (error && !manifest) return <p className="state state-bad">{error}</p>;
  if (!manifest) return <p className="state">Loading tracks…</p>;

  if (round) {
    const q = round.questions[round.index];
    return (
      <TkxCard variant="glass" padding="md">
        <p className="panel-note mock-bar">
          <span>
            Question {round.index + 1} of {round.questions.length} · {q.trackTitle}
          </span>
          <strong className={left < 60 ? "time-low" : ""} role="timer">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </strong>
        </p>
        <h2 className="card-q">{q.q}</h2>
        {revealed ? (
          <>
            <RichText text={q.a} />
            <div className="grade-row">
              <TkxButton variant="ghost" onClick={() => mark(0)}>
                Missed
              </TkxButton>
              <TkxButton variant="ghost" onClick={() => mark(0.5)}>
                Partly
              </TkxButton>
              <TkxButton variant="solid" onClick={() => mark(1)}>
                Got it
              </TkxButton>
            </div>
          </>
        ) : (
          <>
            <p className="panel-note">Answer out loud, then check yourself.</p>
            <TkxButton className="btn-run" onClick={() => setRevealed(true)}>
              Reveal model answer
            </TkxButton>
          </>
        )}
      </TkxCard>
    );
  }

  return (
    <>
      {result && (
        <TkxCard variant="glass" padding="md" className="panel-gap">
          <h2 className="panel-title">Score: {result.score}%</h2>
          <p className="panel-note">
            {result.total} questions in {Math.floor(result.seconds / 60)}m {result.seconds % 60}s. Questions the clock cut off count as missed.
          </p>
          {result.weak.length > 0 && (
            <>
              <h3 className="panel-sub">Weak topics</h3>
              <ul className="plain-list">
                {result.weak.map((w) => (
                  <li key={`${w.track}/${w.lesson}`}>
                    <Link href={`/learn/${w.track}/${w.lesson}`}>{w.topic}</Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </TkxCard>
      )}
      <TkxCard variant="glass" padding="md">
        <h2 className="panel-title">New round</h2>
        <TrackPicker tracks={manifest.tracks} selected={selected} onChange={setSelected} />
        <h3 className="panel-sub">Questions</h3>
        <Options label="Questions" values={COUNTS} value={count} unit="" onChange={setCount} />
        <h3 className="panel-sub">Time</h3>
        <Options label="Minutes" values={MINUTES} value={minutes} unit="min" onChange={setMinutes} />
        {error && <p className="state state-bad">{error}</p>}
        <div className="panel-actions">
          <TkxButton className="btn-run" onClick={start} disabled={!selected.length}>
            Start round
          </TkxButton>
        </div>
      </TkxCard>
      {history.length > 0 && (
        <>
          <h2 className="section-title">History</h2>
          <ul className="plain-list">
            {history.slice(0, 10).map((h) => (
              <li key={h.at}>
                {new Date(h.at).toLocaleDateString()}: {h.score}% on {h.total} questions ({h.tracks.join(", ")})
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
