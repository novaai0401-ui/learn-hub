import type { ResultTable, RunResult } from "./types";

/** Render a table as TSV text so expectations can be plain text. */
export function tableToText(t: ResultTable): string {
  const head = t.columns.join("\t");
  const body = t.rows.map((r) => r.map(cellToText).join("\t")).join("\n");
  return body ? `${head}\n${body}` : head;
}

export function cellToText(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Collapse whitespace differences so checks are forgiving but meaningful. */
export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .trim();
}

export function buildResult(
  partial: Omit<RunResult, "normalized">
): RunResult {
  const parts = [partial.stdout];
  for (const t of partial.tables) parts.push(tableToText(t));
  return { ...partial, normalized: normalizeOutput(parts.filter(Boolean).join("\n")) };
}
