import type { CellMode, LessonSegment, RuntimeId } from "./types";

const FENCE = /^```([^\n`]*)\n([\s\S]*?)\n```[ \t]*$/m;

/**
 * Split lesson markdown into markdown segments and code cells.
 *
 * Fence info string grammar:  ```<lang> [mode] [id=<exercise-id>] [runtime=<runtime>]
 *   mode: run | exercise | setup | solution | expect  (default: static)
 */
export function parseLessonBody(body: string): {
  segments: LessonSegment[];
  setup?: string;
  expectations: Record<string, string>;
  solutions: Record<string, string>;
} {
  const segments: LessonSegment[] = [];
  const expectations: Record<string, string> = {};
  const solutions: Record<string, string> = {};
  const setupChunks: string[] = [];

  let rest = body;
  while (rest.length) {
    const m = FENCE.exec(rest);
    if (!m) {
      pushMd(segments, rest);
      break;
    }
    pushMd(segments, rest.slice(0, m.index));
    const info = m[1].trim().split(/\s+/).filter(Boolean);
    const lang = info[0] ?? "text";
    const flags = info.slice(1);
    let mode: CellMode = "static";
    let id: string | undefined;
    let runtime: RuntimeId | undefined;
    for (const f of flags) {
      if (f.startsWith("id=")) id = f.slice(3);
      else if (f.startsWith("runtime=")) runtime = f.slice(8) as RuntimeId;
      else if (["run", "exercise", "setup", "solution", "expect"].includes(f)) mode = f as CellMode;
    }
    const code = m[2].replace(/\s+$/, "");

    if (mode === "setup") setupChunks.push(code);
    else if (mode === "expect" && id) expectations[id] = code;
    else if (mode === "solution" && id) solutions[id] = code;
    else segments.push({ type: "code", mode, lang, code, id, runtime });

    rest = rest.slice(m.index + m[0].length);
  }

  return {
    segments,
    setup: setupChunks.length ? setupChunks.join("\n") : undefined,
    expectations,
    solutions,
  };
}

function pushMd(segments: LessonSegment[], text: string) {
  const trimmed = text.trim();
  if (!trimmed) return;
  const last = segments[segments.length - 1];
  if (last && last.type === "markdown") last.content += "\n\n" + trimmed;
  else segments.push({ type: "markdown", content: trimmed });
}
