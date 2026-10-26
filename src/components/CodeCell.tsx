"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { oneDark } from "@codemirror/theme-one-dark";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { sql, PostgreSQL, MySQL, SQLite } from "@codemirror/lang-sql";
import type { Extension } from "@codemirror/state";
import type { RunResult, RuntimeId } from "@/lib/types";
import { normalizeOutput } from "@/lib/normalize";
import { getRunner, RUNTIME_LABELS } from "@/runners/registry";
import { clearDraft, loadDraft, saveDraft } from "@/lib/progress";

export interface CodeCellProps {
  runtime: RuntimeId;
  lang: string;
  initialCode: string;
  mode: "run" | "exercise" | "static";
  /** Stable key for drafts, e.g. "python/01-basics/01-hello#ex1". */
  storageKey?: string;
  setup?: string;
  expected?: string;
  solution?: string;
  passed?: boolean;
  onPass?: () => void;
  /** For read-only blocks: offer "Edit & run" so any example can be changed and executed. */
  editable?: boolean;
}

function langExtension(lang: string, runtime: RuntimeId): Extension[] {
  switch (runtime) {
    case "python":
      return [python()];
    case "javascript":
      return [javascript()];
    case "typescript":
      return [javascript({ typescript: true })];
    case "java":
      return [java()];
    case "sqlite":
      return [sql({ dialect: SQLite })];
    case "mysql":
      return [sql({ dialect: MySQL })];
    case "postgres":
      return [sql({ dialect: PostgreSQL })];
    case "mongo":
      return [javascript()];
    case "redis":
      return [];
    case "preview":
      return lang === "html" || lang === "css" ? [] : [javascript({ jsx: true, typescript: true })];
    case "shell":
      return [];
    default:
      return lang ? [javascript()] : [];
  }
}

type Status = { kind: "idle" } | { kind: "loading"; msg: string } | { kind: "running" } | { kind: "done"; result: RunResult; verdict?: "pass" | "fail" } | { kind: "error"; msg: string };

export default function CodeCell(props: CodeCellProps) {
  const { runtime, lang, initialCode, storageKey, setup, expected, solution, passed, onPass, editable } = props;
  const [opened, setOpened] = useState(false);
  const mode = props.mode === "static" && opened ? "run" : props.mode;
  const [code, setCode] = useState(initialCode);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [showSolution, setShowSolution] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const extensions = useMemo(() => langExtension(lang, runtime), [lang, runtime]);
  const runningRef = useRef(false);

  useEffect(() => {
    if (storageKey) {
      const d = loadDraft(storageKey);
      if (d !== null) setCode(d);
    }
    setHydrated(true);
  }, [storageKey]);

  const onChange = useCallback(
    (v: string) => {
      setCode(v);
      if (storageKey) saveDraft(storageKey, v);
    },
    [storageKey]
  );

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      const runner = await getRunner(runtime);
      await runner.init((msg) => setStatus({ kind: "loading", msg }));
      setStatus({ kind: "running" });
      // Exercises are graded against freshly seeded state, so earlier cells' mutations cannot skew the check.
      if (mode === "exercise") await runner.reset();
      const result = await runner.run(code, { setup, lang, key: storageKey?.replace(/#.*$/, "") });
      let verdict: "pass" | "fail" | undefined;
      if (mode === "exercise" && expected !== undefined) {
        verdict = result.normalized === normalizeOutput(expected) && !result.stderr ? "pass" : "fail";
        if (verdict === "pass") onPass?.();
      }
      setStatus({ kind: "done", result, verdict });
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    } finally {
      runningRef.current = false;
    }
  }, [runtime, code, setup, mode, expected, onPass, lang, storageKey]);

  const reset = useCallback(async () => {
    setCode(initialCode);
    if (storageKey) clearDraft(storageKey);
    setStatus({ kind: "idle" });
    try {
      const runner = await getRunner(runtime);
      await runner.reset();
    } catch {
      /* runtime not loaded yet */
    }
  }, [initialCode, storageKey, runtime]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void run();
      }
    },
    [run]
  );

  if (mode === "static") {
    return (
      <div className="cell-static-wrap">
        <pre className="cell-static">
          <code>{initialCode}</code>
        </pre>
        {editable && (
          <button className="btn-ghost cell-open" type="button" onClick={() => setOpened(true)} title={`Open in an editor and run with ${RUNTIME_LABELS[runtime]}`}>
            Edit &amp; run ▸
          </button>
        )}
      </div>
    );
  }

  const busy = status.kind === "loading" || status.kind === "running";

  return (
    <div className={`cell ${mode === "exercise" ? "cell-exercise" : ""} ${passed ? "cell-passed" : ""}`} onKeyDown={onKeyDown}>
      <div className="cell-bar">
        <span className="cell-runtime">{RUNTIME_LABELS[runtime]}</span>
        {mode === "exercise" && <span className="cell-tag">{passed ? "✓ Solved" : "Exercise"}</span>}
        <span className="cell-spacer" />
        {solution && (
          <button className="btn-ghost" onClick={() => setShowSolution((s) => !s)} type="button">
            {showSolution ? "Hide solution" : "Show solution"}
          </button>
        )}
        <button className="btn-ghost" onClick={reset} type="button" title="Restore starter code and clear runtime state">
          Reset
        </button>
        <button className="btn-run" onClick={run} disabled={busy} type="button" title="Ctrl+Enter">
          {busy ? "Running…" : "Run ▶"}
        </button>
      </div>
      <div className="cell-editor">
        {hydrated && (
          <CodeMirror
            value={code}
            onChange={onChange}
            theme={oneDark}
            extensions={extensions}
            basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: true, autocompletion: true }}
            minHeight="80px"
          />
        )}
      </div>
      {showSolution && solution && (
        <div className="cell-solution">
          <div className="cell-solution-title">Reference solution</div>
          <pre>
            <code>{solution}</code>
          </pre>
          <button className="btn-ghost" type="button" onClick={() => onChange(solution)}>
            Copy into editor
          </button>
        </div>
      )}
      <Output status={status} expected={mode === "exercise" ? expected : undefined} />
    </div>
  );
}

function Output({ status, expected }: { status: Status; expected?: string }) {
  if (status.kind === "idle") return null;
  if (status.kind === "loading")
    return (
      <div className="cell-output cell-output-muted">
        <Spinner /> {status.msg}
      </div>
    );
  if (status.kind === "running")
    return (
      <div className="cell-output cell-output-muted">
        <Spinner /> Running…
      </div>
    );
  if (status.kind === "error") return <div className="cell-output cell-output-err">Runtime error: {status.msg}</div>;

  const { result, verdict } = status;
  const empty = !result.stdout && !result.stderr && result.tables.length === 0 && !result.previewHtml;
  return (
    <div className="cell-output">
      {verdict === "pass" && <div className="verdict verdict-pass">✓ Correct! Output matches the expected result.</div>}
      {verdict === "fail" && (
        <div className="verdict verdict-fail">
          ✗ Not yet. {result.stderr ? "Your code raised an error." : "Output differs from what was expected."}
          {expected !== undefined && !result.stderr && (
            <details>
              <summary>Show expected output</summary>
              <pre>{expected}</pre>
            </details>
          )}
        </div>
      )}
      {result.previewHtml && <PreviewFrame html={result.previewHtml} />}
      {result.stdout && <pre className="out-stdout">{result.stdout}</pre>}
      {result.tables.map((t, i) => (
        <div className="out-table-wrap" key={i}>
          <table className="out-table">
            <thead>
              <tr>
                {t.columns.map((c, j) => (
                  <th key={j}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.slice(0, 200).map((r, ri) => (
                <tr key={ri}>
                  {r.map((v, ci) => (
                    <td key={ci} className={v === null || v === undefined ? "null" : ""}>
                      {v === null || v === undefined ? "NULL" : typeof v === "object" ? JSON.stringify(v) : String(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="out-meta">
            {t.rows.length} row{t.rows.length === 1 ? "" : "s"}
            {t.rows.length > 200 ? " (showing first 200)" : ""}
          </div>
        </div>
      ))}
      {result.stderr && <pre className="out-stderr">{result.stderr}</pre>}
      {empty && <div className="cell-output-muted">(no output)</div>}
      <div className="out-meta">{result.durationMs.toFixed(0)} ms</div>
    </div>
  );
}

/** Sandboxed preview: scripts run, but with no access to LearnHub's origin, storage or cookies. */
function PreviewFrame({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source === ref.current?.contentWindow && typeof e.data?.lhPreviewHeight === "number") setHeight(Math.min(Math.max(e.data.lhPreviewHeight, 60), 900));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  return <iframe ref={ref} className="preview-frame" title="Preview" sandbox="allow-scripts allow-forms allow-modals" srcDoc={html} style={{ height }} />;
}

function Spinner() {
  return <span className="spinner" aria-hidden />;
}
