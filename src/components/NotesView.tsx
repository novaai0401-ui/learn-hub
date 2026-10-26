"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { NOTE_STYLES, deleteNote, fetchNotes, notesToMarkdown, type Note, type NoteStyle } from "@/lib/notes";

export default function NotesView() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<NoteStyle | "all">("all");

  useEffect(() => {
    fetchNotes()
      .then(setNotes)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (notes ?? [])
      .filter((n) => style === "all" || n.style === style)
      .filter((n) => !q || [n.quote, n.note, n.lessonTitle, n.trackTitle, n.section].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => a.trackTitle.localeCompare(b.trackTitle) || a.lesson.localeCompare(b.lesson) || a.createdAt - b.createdAt);
  }, [notes, query, style]);

  const grouped = useMemo(() => {
    const tracks = new Map<string, Map<string, Note[]>>();
    for (const n of filtered) {
      const lessons = tracks.get(n.trackTitle) ?? new Map<string, Note[]>();
      lessons.set(n.lesson, [...(lessons.get(n.lesson) ?? []), n]);
      tracks.set(n.trackTitle, lessons);
    }
    return tracks;
  }, [filtered]);

  const exportMd = () => {
    const blob = new Blob([notesToMarkdown(filtered)], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `learnhub-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this note?")) return;
    setNotes((all) => (all ?? []).filter((n) => n.id !== id));
    try {
      await deleteNote(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (error) return <p className="np-error">{error}</p>;
  if (!notes) return <p className="np-empty">Loading notes…</p>;
  if (!notes.length)
    return (
      <p className="np-empty">
        No notes yet. Open any lesson, select some text, and choose a colour or <strong>+ Note</strong>.
      </p>
    );

  return (
    <>
      <div className="notes-filters">
        <input type="search" placeholder="Search notes, quotes and lessons…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search notes" />
        <button className={`nt-btn${style === "all" ? " nt-primary" : ""}`} onClick={() => setStyle("all")}>
          All
        </button>
        {NOTE_STYLES.map((s) => (
          <button key={s.style} className={`nt-swatch nt-${s.style}${style === s.style ? " on" : ""}`} title={s.label} aria-label={`Show ${s.label}`} aria-pressed={style === s.style} onClick={() => setStyle(s.style)}>
            {s.style === "underline" ? "U" : ""}
          </button>
        ))}
        <button className="nt-btn" onClick={exportMd}>
          Export Markdown
        </button>
      </div>
      <p className="np-empty">
        {filtered.length} of {notes.length} notes
      </p>
      {[...grouped].map(([track, lessons]) => (
        <section key={track} className="notes-track">
          <h2 className="section-title">{track}</h2>
          {[...lessons].map(([lesson, items]) => (
            <div key={lesson}>
              <h3 className="notes-lesson">
                <Link href={`/learn/${lesson}`}>{items[0].lessonTitle}</Link>
              </h3>
              {items.map((n) => (
                <div key={n.id} className={`notes-card np-${n.style}`}>
                  {n.quote ? (
                    <Link className="nc-quote" href={`/learn/${lesson}#note=${n.id}`}>
                      “{n.quote}”
                    </Link>
                  ) : (
                    <div className="nc-quote">Lesson note</div>
                  )}
                  {n.note && <div className="nc-note">{n.note}</div>}
                  <div className="nc-meta">
                    {n.section && <span>{n.section}</span>}
                    <span>{new Date(n.updatedAt).toLocaleDateString()}</span>
                    <button onClick={() => remove(n.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
