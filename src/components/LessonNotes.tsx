"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { NOTE_STYLES, deleteNote, fetchNotes, newNoteId, saveNote, type Note, type NoteStyle } from "@/lib/notes";

/**
 * Highlights, underlines and notes on lesson prose.
 *
 * Highlights are painted with the CSS Custom Highlight API, so the lesson DOM React renders is never
 * modified. A note is stored as its quoted text plus a little context on each side; on load the quote
 * is found again in the current text, and notes whose text changed are listed as "not found".
 */

const PROSE = ".prose-lh";
const CONTEXT = 32;

type TextMap = { text: string; nodes: { node: Text; start: number }[] };

/** Concatenated text of every prose block, with a map back to the text nodes. */
function buildTextMap(root: HTMLElement): TextMap {
  const nodes: TextMap["nodes"] = [];
  let text = "";
  root.querySelectorAll<HTMLElement>(PROSE).forEach((block, i) => {
    if (i > 0) text += "\n\n";
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      nodes.push({ node: n as Text, start: text.length });
      text += (n as Text).data;
    }
  });
  return { text, nodes };
}

function offsetOf(map: TextMap, node: Node, offset: number): number | null {
  if (node.nodeType !== Node.TEXT_NODE) {
    // Boundary between elements: use the first text node at or after that child.
    const el = node as Element;
    const child = el.childNodes[offset] ?? null;
    const walker = document.createTreeWalker(child ?? el, NodeFilter.SHOW_TEXT);
    const first = child ? (child.nodeType === Node.TEXT_NODE ? child : walker.nextNode()) : null;
    if (!first) return null;
    node = first;
    offset = 0;
  }
  const hit = map.nodes.find((n) => n.node === node);
  return hit ? hit.start + offset : null;
}

function rangeFor(map: TextMap, start: number, end: number): Range | null {
  const locate = (pos: number, isEnd: boolean) => {
    for (let i = map.nodes.length - 1; i >= 0; i--) {
      const n = map.nodes[i];
      if (pos > n.start || (!isEnd && pos === n.start) || (isEnd && pos === n.start && i === 0)) {
        return { node: n.node, offset: Math.min(pos - n.start, n.node.data.length) };
      }
    }
    return null;
  };
  const a = locate(start, false);
  const b = locate(end, true);
  if (!a || !b) return null;
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  return r;
}

/** Finds the quote again, preferring the occurrence whose surrounding text matches best. */
function locateNote(map: TextMap, n: Note): [number, number] | null {
  if (!n.quote) return null;
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (let i = map.text.indexOf(n.quote); i !== -1; i = map.text.indexOf(n.quote, i + 1)) {
    const before = map.text.slice(Math.max(0, i - n.prefix.length), i);
    const after = map.text.slice(i + n.quote.length, i + n.quote.length + n.suffix.length);
    let score = 0;
    while (score < before.length && before[before.length - 1 - score] === n.prefix[n.prefix.length - 1 - score]) score++;
    let s2 = 0;
    while (s2 < after.length && after[s2] === n.suffix[s2]) s2++;
    if (score + s2 > bestScore) {
      bestScore = score + s2;
      best = [i, i + n.quote.length];
    }
  }
  return best;
}

function sectionAbove(root: HTMLElement, node: Node): string {
  let found = "";
  root.querySelectorAll(`${PROSE} h2, ${PROSE} h3`).forEach((h) => {
    if (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING || h.contains(node)) found = h.textContent ?? "";
  });
  return found;
}

const noopSubscribe = () => () => {};
const timestamp = () => Date.now();
const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

type Pending = { start: number; end: number; x: number; y: number; section: string };
type Editing = { note: Note; x: number; y: number; isNew: boolean };

export default function LessonNotes({
  rootRef,
  lessonKey,
  lessonTitle,
  trackTitle,
}: {
  rootRef: React.RefObject<HTMLElement | null>;
  lessonKey: string;
  lessonTitle: string;
  trackTitle: string;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tick, setTick] = useState(0); // re-anchor after the lesson DOM changes
  const ranges = useRef(new Map<string, Range>());
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  // Which notes were found in the text, in document order. Derived from the DOM after each paint.
  const [layout, setLayout] = useState<{ order: string[]; found: Set<string> }>({ order: [], found: new Set() });

  useEffect(() => {
    let live = true;
    fetchNotes(lessonKey)
      .then((n) => live && setNotes(n))
      .catch((e) => live && setError(String(e.message ?? e)));
    return () => {
      live = false;
    };
  }, [lessonKey]);

  // Paint highlights. Runs after notes load and whenever the lesson DOM changes.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const map = buildTextMap(root);
    const next = new Map<string, Range>();
    for (const n of notes) {
      const pos = locateNote(map, n);
      const r = pos && rangeFor(map, pos[0], pos[1]);
      if (r) next.set(n.id, r);
    }
    ranges.current = next;
    const order = [...next.keys()].sort((a, b) => next.get(a)!.compareBoundaryPoints(Range.START_TO_START, next.get(b)!));
    const raf = requestAnimationFrame(() => setLayout({ order, found: new Set(order) }));
    if (!supported()) return () => cancelAnimationFrame(raf);
    for (const { style } of NOTE_STYLES) {
      const hl = new Highlight(...notes.filter((n) => n.style === style && next.has(n.id)).map((n) => next.get(n.id)!));
      CSS.highlights.set(`lh-${style}`, hl);
    }
    return () => {
      cancelAnimationFrame(raf);
      NOTE_STYLES.forEach(({ style }) => CSS.highlights.delete(`lh-${style}`));
    };
  }, [notes, rootRef, tick]);

  // Lesson content renders client-side in places (code cells, outputs); re-anchor when it settles.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let t: ReturnType<typeof setTimeout>;
    const obs = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => setTick((x) => x + 1), 150);
    });
    obs.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      obs.disconnect();
      clearTimeout(t);
    };
  }, [rootRef]);

  // Deep link: /learn/...#note=<id> scrolls to that note.
  useEffect(() => {
    const m = /#note=([\w-]+)/.exec(window.location.hash);
    if (!m) return;
    const r = ranges.current.get(m[1]);
    if (r) {
      const rect = r.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.top - 120, behavior: "smooth" });
    }
  }, [notes, tick]);

  // Show the toolbar when prose text is selected.
  useEffect(() => {
    const onUp = (e: MouseEvent | KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.(".notes-ui")) return;
      setTimeout(() => {
        const root = rootRef.current;
        const sel = window.getSelection();
        if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) return setPending(null);
        const r = sel.getRangeAt(0);
        const inProse = (n: Node) => !!(n.nodeType === Node.TEXT_NODE ? n.parentElement : (n as Element))?.closest(PROSE);
        if (!inProse(r.startContainer) || !inProse(r.endContainer) || !root.contains(r.commonAncestorContainer)) return setPending(null);
        const map = buildTextMap(root);
        const start = offsetOf(map, r.startContainer, r.startOffset);
        const end = offsetOf(map, r.endContainer, r.endOffset);
        if (start === null || end === null || end - start < 1 || !map.text.slice(start, end).trim()) return setPending(null);
        const rect = r.getBoundingClientRect();
        setPending({ start, end, x: rect.left + rect.width / 2, y: rect.top, section: sectionAbove(root, r.startContainer) });
      }, 0);
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("keyup", onUp);
    return () => {
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("keyup", onUp);
    };
  }, [rootRef]);

  // Clicking a highlight opens it for editing.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      if (!window.getSelection()?.isCollapsed) return;
      const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
      const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
      const caret = pos ? { node: pos.offsetNode, offset: pos.offset } : (() => {
        const r = document.caretRangeFromPoint?.(e.clientX, e.clientY);
        return r ? { node: r.startContainer, offset: r.startOffset } : null;
      })();
      if (!caret) return;
      for (const n of notes) {
        const r = ranges.current.get(n.id);
        if (r && r.isPointInRange(caret.node, caret.offset)) {
          setPending(null);
          setEditing({ note: n, x: e.clientX, y: e.clientY, isNew: false });
          return;
        }
      }
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [notes, rootRef]);

  // Popups are positioned in the viewport; close them when the page scrolls.
  useEffect(() => {
    const close = () => setPending(null);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, []);

  const persist = useCallback(async (n: Note) => {
    setNotes((all) => [...all.filter((x) => x.id !== n.id), n]);
    try {
      await saveNote(n);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setNotes((all) => all.filter((x) => x.id !== id));
    try {
      await deleteNote(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const create = (style: NoteStyle, withNote: boolean) => {
    const root = rootRef.current;
    if (!pending || !root) return;
    const map = buildTextMap(root);
    const now = timestamp();
    const n: Note = {
      id: newNoteId(),
      lesson: lessonKey,
      lessonTitle,
      trackTitle,
      style,
      quote: map.text.slice(pending.start, pending.end),
      prefix: map.text.slice(Math.max(0, pending.start - CONTEXT), pending.start),
      suffix: map.text.slice(pending.end, pending.end + CONTEXT),
      section: pending.section,
      note: "",
      createdAt: now,
      updatedAt: now,
    };
    window.getSelection()?.removeAllRanges();
    setPending(null);
    if (withNote) setEditing({ note: n, x: pending.x, y: pending.y + 24, isNew: true });
    else void persist(n);
  };

  const lessonNote = () => {
    const now = timestamp();
    setEditing({
      note: { id: newNoteId(), lesson: lessonKey, lessonTitle, trackTitle, style: "yellow", quote: "", prefix: "", suffix: "", section: "", note: "", createdAt: now, updatedAt: now },
      x: window.innerWidth / 2,
      y: 140,
      isNew: true,
    });
  };

  const jump = (id: string) => {
    const r = ranges.current.get(id);
    if (!r) return;
    const rect = r.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + rect.top - 120, behavior: "smooth" });
    history.replaceState(null, "", `#note=${id}`);
  };

  const ordered = useMemo(() => {
    const byId = new Map(notes.map((n) => [n.id, n]));
    const anchored = layout.order.map((id) => byId.get(id)).filter((n): n is Note => !!n);
    const general = notes.filter((n) => !n.quote).sort((a, b) => a.createdAt - b.createdAt);
    const lost = notes.filter((n) => n.quote && !layout.found.has(n.id));
    return { anchored, general, lost };
  }, [notes, layout]);

  if (!mounted) return null;
  // Rendered into <body> so the UI's own DOM changes never look like lesson changes to the observer.
  return createPortal(
    <>
      {pending && (
        <div className="notes-ui notes-toolbar" style={{ left: pending.x, top: pending.y }} role="toolbar" aria-label="Highlight selected text">
          {NOTE_STYLES.map((s) => (
            <button key={s.style} className={`nt-swatch nt-${s.style}`} title={s.label} aria-label={s.label} onMouseDown={(e) => e.preventDefault()} onClick={() => create(s.style, false)}>
              {s.style === "underline" ? "U" : ""}
            </button>
          ))}
          <span className="nt-sep" />
          <button className="nt-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => create("yellow", true)}>
            + Note
          </button>
        </div>
      )}

      {editing && (
        <NoteEditor
          editing={editing}
          onClose={() => setEditing(null)}
          onSave={(n) => {
            void persist(n);
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  void remove(editing.note.id);
                  setEditing(null);
                }
          }
        />
      )}

      <button className="notes-ui notes-fab" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen}>
        ✎ Notes{notes.length ? ` (${notes.length})` : ""}
      </button>

      {panelOpen && (
        <aside className="notes-ui notes-panel" aria-label="Notes for this lesson">
          <div className="np-head">
            <strong>Notes in this lesson</strong>
            <button className="nt-btn" onClick={lessonNote}>
              + Lesson note
            </button>
            <button className="np-close" onClick={() => setPanelOpen(false)} aria-label="Close notes">
              ×
            </button>
          </div>
          {error && <div className="np-error">{error}</div>}
          {!supported() && <div className="np-error">This browser cannot draw highlights; notes are still saved and listed here.</div>}
          {notes.length === 0 && <p className="np-empty">Select any text in the lesson to highlight it or add a note.</p>}
          {[...ordered.general, ...ordered.anchored].map((n) => (
            <NoteRow key={n.id} n={n} onJump={() => jump(n.id)} onEdit={() => setEditing({ note: n, x: window.innerWidth / 2, y: 140, isNew: false })} />
          ))}
          {ordered.lost.length > 0 && (
            <>
              <div className="np-sub">Not found in the current text</div>
              {ordered.lost.map((n) => (
                <NoteRow key={n.id} n={n} onEdit={() => setEditing({ note: n, x: window.innerWidth / 2, y: 140, isNew: false })} />
              ))}
            </>
          )}
          <a className="np-all" href="/notes">
            All notes →
          </a>
        </aside>
      )}
    </>,
    document.body,
  );
}

function NoteRow({ n, onJump, onEdit }: { n: Note; onJump?: () => void; onEdit: () => void }) {
  return (
    <div className={`np-item np-${n.style}`}>
      {n.quote ? (
        <button className="np-quote" onClick={onJump} disabled={!onJump}>
          “{n.quote.length > 160 ? n.quote.slice(0, 160) + "…" : n.quote}”
        </button>
      ) : (
        <div className="np-quote np-general">Lesson note</div>
      )}
      {n.note && <div className="np-text">{n.note}</div>}
      <button className="np-edit" onClick={onEdit}>
        Edit
      </button>
    </div>
  );
}

function NoteEditor({ editing, onClose, onSave, onDelete }: { editing: Editing; onClose: () => void; onSave: (n: Note) => void; onDelete?: () => void }) {
  const [text, setText] = useState(editing.note.note);
  const [style, setStyle] = useState<NoteStyle>(editing.note.style);
  const left = Math.min(Math.max(editing.x - 170, 12), window.innerWidth - 352);
  const top = Math.min(editing.y + 12, window.innerHeight - 260);
  return (
    <div className="notes-ui notes-editor" style={{ left, top }} role="dialog" aria-label="Edit note">
      {editing.note.quote && <div className="ne-quote">“{editing.note.quote.slice(0, 200)}{editing.note.quote.length > 200 ? "…" : ""}”</div>}
      <textarea
        autoFocus
        value={text}
        placeholder="Write your note…"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) onSave({ ...editing.note, note: text, style });
        }}
      />
      {editing.note.quote && (
        <div className="ne-styles">
          {NOTE_STYLES.map((s) => (
            <button key={s.style} className={`nt-swatch nt-${s.style}${s.style === style ? " on" : ""}`} title={s.label} aria-label={s.label} aria-pressed={s.style === style} onClick={() => setStyle(s.style)}>
              {s.style === "underline" ? "U" : ""}
            </button>
          ))}
        </div>
      )}
      <div className="ne-actions">
        {onDelete && (
          <button className="nt-btn ne-delete" onClick={onDelete}>
            Delete
          </button>
        )}
        <span style={{ flex: 1 }} />
        <button className="nt-btn" onClick={onClose}>
          Cancel
        </button>
        <button className="nt-btn nt-primary" onClick={() => onSave({ ...editing.note, note: text, style })}>
          Save
        </button>
      </div>
    </div>
  );
}
