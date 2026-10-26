import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import type { Note } from "@/lib/notes";

/**
 * Highlights and notes, stored in notes/notes.json inside the project so they are shared by every
 * browser on this machine and can be committed with the repo.
 */
// The desktop app points this at its user-data folder; the installed app folder is read-only.
const DIR = process.env.LEARNHUB_NOTES_DIR || path.join(process.cwd(), "notes");
const FILE = path.join(DIR, "notes.json");
const STYLES = new Set(["yellow", "green", "blue", "pink", "underline"]);

async function readAll(): Promise<Note[]> {
  try {
    const data = JSON.parse(await fs.readFile(FILE, "utf8")) as { notes?: Note[] };
    return Array.isArray(data.notes) ? data.notes : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

// Requests can overlap; chain writes so one never overwrites another's change.
let queue: Promise<unknown> = Promise.resolve();
function update(fn: (notes: Note[]) => Note[]): Promise<void> {
  const run = queue.then(async () => {
    const next = fn(await readAll());
    await fs.mkdir(DIR, { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify({ version: 1, notes: next }, null, 2) + "\n");
    await fs.rename(tmp, FILE);
  });
  queue = run.catch(() => {});
  return run;
}

function isNote(v: unknown): v is Note {
  const n = v as Note;
  return (
    !!n &&
    typeof n.id === "string" &&
    /^n_[a-z0-9_]{4,40}$/.test(n.id) &&
    typeof n.lesson === "string" &&
    n.lesson.length < 300 &&
    STYLES.has(n.style) &&
    typeof n.quote === "string" &&
    n.quote.length <= 5000 &&
    typeof n.note === "string" &&
    n.note.length <= 20000
  );
}

export async function GET(req: Request) {
  const lesson = new URL(req.url).searchParams.get("lesson");
  const notes = await readAll();
  return NextResponse.json({ notes: lesson ? notes.filter((n) => n.lesson === lesson) : notes });
}

export async function PUT(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isNote(body)) return NextResponse.json({ error: "Invalid note" }, { status: 400 });
  const note: Note = {
    id: body.id,
    lesson: body.lesson,
    lessonTitle: String(body.lessonTitle ?? "").slice(0, 300),
    trackTitle: String(body.trackTitle ?? "").slice(0, 200),
    style: body.style,
    quote: body.quote,
    prefix: String(body.prefix ?? "").slice(0, 200),
    suffix: String(body.suffix ?? "").slice(0, 200),
    section: String(body.section ?? "").slice(0, 300),
    note: body.note,
    createdAt: Number(body.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
  await update((all) => [...all.filter((n) => n.id !== note.id), note]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await update((all) => all.filter((n) => n.id !== id));
  return NextResponse.json({ ok: true });
}
