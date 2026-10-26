/** Shared types and client helpers for lesson highlights and notes. */

export type NoteStyle = "yellow" | "green" | "blue" | "pink" | "underline";

export const NOTE_STYLES: { style: NoteStyle; label: string }[] = [
  { style: "yellow", label: "Yellow highlight" },
  { style: "green", label: "Green highlight" },
  { style: "blue", label: "Blue highlight" },
  { style: "pink", label: "Pink highlight" },
  { style: "underline", label: "Underline" },
];

export interface Note {
  id: string;
  /** `track/module/lesson`, the same key progress uses. */
  lesson: string;
  lessonTitle: string;
  trackTitle: string;
  style: NoteStyle;
  /** The highlighted text. Empty for a note on the whole lesson. */
  quote: string;
  /** Text just before and after the quote, used to find the same spot again. */
  prefix: string;
  suffix: string;
  /** Nearest heading above the quote, for grouping. */
  section: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export function newNoteId(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function fetchNotes(lesson?: string): Promise<Note[]> {
  const res = await fetch(lesson ? `/api/notes?lesson=${encodeURIComponent(lesson)}` : "/api/notes", { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not load notes (${res.status})`);
  return ((await res.json()) as { notes: Note[] }).notes;
}

export async function saveNote(note: Note): Promise<void> {
  const res = await fetch("/api/notes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(note) });
  if (!res.ok) throw new Error(`Could not save note (${res.status})`);
}

export async function deleteNote(id: string): Promise<void> {
  const res = await fetch(`/api/notes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Could not delete note (${res.status})`);
}

/** Markdown export, grouped by track and lesson. */
export function notesToMarkdown(notes: Note[]): string {
  const out: string[] = ["# LearnHub notes", "", `Exported ${new Date().toISOString().slice(0, 10)}`, ""];
  const byTrack = new Map<string, Note[]>();
  for (const n of notes) byTrack.set(n.trackTitle, [...(byTrack.get(n.trackTitle) ?? []), n]);
  for (const [track, list] of byTrack) {
    out.push(`## ${track}`, "");
    const byLesson = new Map<string, Note[]>();
    for (const n of list) byLesson.set(n.lessonTitle, [...(byLesson.get(n.lessonTitle) ?? []), n]);
    for (const [lesson, items] of byLesson) {
      out.push(`### ${lesson}`, "");
      for (const n of items) {
        if (n.quote) out.push(`> ${n.quote.replace(/\n+/g, " ")}`, "");
        if (n.note) out.push(n.note, "");
        out.push(`_${n.section ? `${n.section} · ` : ""}${n.style}_`, "");
      }
    }
  }
  return out.join("\n");
}
