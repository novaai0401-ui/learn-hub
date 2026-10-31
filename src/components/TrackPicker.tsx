"use client";
import type { CardManifest } from "@/lib/studyTypes";

export function TrackPicker({ tracks, selected, onChange }: { tracks: CardManifest["tracks"]; selected: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="chip-row" role="group" aria-label="Tracks">
      {tracks.map((t) => {
        const on = selected.includes(t.id);
        return (
          <button key={t.id} type="button" className={`toggle ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange(on ? selected.filter((x) => x !== t.id) : [...selected, t.id])}>
            {t.title} <small>{t.count}</small>
          </button>
        );
      })}
    </div>
  );
}

/** Answers are markdown; this shows `code`, **bold** and line breaks without loading a markdown parser. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(```[\s\S]*?```|`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  return (
    <div className="rich-text">
      {parts.map((p, i) => {
        if (p.startsWith("```")) return <pre key={i}>{p.replace(/^```\w*\n?/, "").replace(/\n?```$/, "")}</pre>;
        if (p.length > 2 && p.startsWith("`")) return <code key={i}>{p.slice(1, -1)}</code>;
        if (p.length > 4 && p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
        return <span key={i}>{p}</span>;
      })}
    </div>
  );
}
