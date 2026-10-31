"use client";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { RunResult, RuntimeId } from "@/lib/types";
import { normalizeOutput } from "@/lib/normalize";
import { getRunner, RUNTIME_LABELS } from "@/runners/registry";
import { clearDraft, loadDraft, saveDraft, useProgress } from "@/lib/progress";
import { TkxBadge, TkxButton } from "tekivex-ui";
import { useLessonContext } from "./LessonShell";

// The editor is about 600 KB of JavaScript, so it loads only when someone starts editing a cell.
const loadEditor = () => import("./CodeEditor");
const CodeEditor = lazy(loadEditor);

export interface CodeCellProps {
  runtime: RuntimeId;
  lang: string;
  initialCode: string;
  mode: "run" | "exercise" | "static";
  /** Stable key for drafts and progress, e.g. "python/01-basics/01-hello#ex1". */
  storageKey?: string;
  /** Overrides the lesson's setup code (the playground has no lesson). */
  setup?: string;
  expected?: string;
  solution?: string;
  /** Build-time syntax-highlighted HTML of `initialCode`, shown until the cell is edited. */
  highlightedHtml?: string;
  /** For read-only blocks: offer "Edit & run" so any example can be changed and executed. */
  editable?: boolean;
  /** Start with the editor open (the playground). */
  startEditing?: boolean;
}

type Status = { kind: "idle" } | { kind: "loading"; msg: string } | { kind: "running" } | { kind: "done"; result: RunResult; verdict?: "pass" | "fail" } | { kind: "error"; msg: string };

export default function CodeCell(props: CodeCellProps) {
  const { runtime, lang, initialCode, storageKey, expected, solution, editable, highlightedHtml } = props;
  const ctx = useLessonContext();
  const setup = props.setup ?? (ctx && runtime === ctx.trackRuntime ? ctx.setup : undefined);
  const { progress, markPassed } = useProgress();
  const passed = !!(storageKey && progress.passed[storageKey]);
  const [opened, setOpened] = useState(false);
  const mode = props.mode === "static" && opened ? "run" : props.mode;
  const [code, setCode] = useState(initialCode);
  const [editing, setEditing] = useState(!!props.startEditing);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [showSolution, setShowSolution] = useState(false);
  const runningRef = useRef(false);

  useEffect(() => {
    if (!storageKey) return;
    const d = loadDraft(storageKey);
    if (d !== null && d !== initialCode) {
      setCode(d);
      setEditing(true); // a saved draft is not what the highlighted copy shows
    }
  }, [storageKey, initialCode]);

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
        if (verdict === "pass" && storageKey) markPassed(storageKey);
      }
      setStatus({ kind: "done", result, verdict });
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    } finally {
      runningRef.current = false;
    }
  }, [runtime, code, setup, mode, expected, markPassed, lang, storageKey]);

  const reset = useCallback(async () => {
    setCode(initialCode);
    setEditing(!!props.startEditing);
    if (storageKey) clearDraft(storageKey);
    setStatus({ kind: "idle" });
    try {
      const runner = await getRunner(runtime);
      await runner.reset();
    } catch {
      /* runtime not loaded yet */
    }
  }, [initialCode, storageKey, runtime, props.startEditing]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void run();
      }
    },
    [run]
  );

  // What the code looks like before the editor loads: the build-time highlighted copy, or plain text.
  const codeView = (cls: string) =>
    highlightedHtml && code === initialCode ? (
      <pre className={cls}>
        <code className="hljs" dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      </pre>
    ) : (
      <pre className={cls}>
        <code>{code}</code>
      </pre>
    );

  if (mode === "static") {
    return (
      <div className="cell-static-wrap">
        {codeView("cell-static")}
        {editable && (
          <button
            className="btn-ghost cell-open"
            type="button"
            onPointerEnter={() => void loadEditor()}
            onClick={() => {
              setOpened(true);
              setEditing(true);
            }}
            title={`Open in an editor and run with ${RUNTIME_LABELS[runtime]}`}
          >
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
        {mode === "exercise" && <TkxBadge variant={passed ? "success" : "info"}>{passed ? "✓ Solved" : "Exercise"}</TkxBadge>}
        <span className="cell-spacer" />
        {solution && (
          <TkxButton variant="ghost" size="sm" onClick={() => setShowSolution((s) => !s)}>
            {showSolution ? "Hide solution" : "Solution"}
          </TkxButton>
        )}
        <TkxButton variant="ghost" size="sm" onClick={reset} title="Restore starter code and clear runtime state">
          Reset
        </TkxButton>
        <TkxButton className="btn-run" size="sm" glow onClick={run} isLoading={busy} loadingText="Running…" title="Ctrl+Enter">
          Run ▶
        </TkxButton>
      </div>
      <div className="cell-editor">
        {editing ? (
          <Suspense fallback={codeView("cell-code")}>
            <CodeEditor value={code} onChange={onChange} lang={lang} runtime={runtime} autoFocus={!props.startEditing} />
          </Suspense>
        ) : (
          <div
            role="button"
            tabIndex={0}
            className="cell-code-btn"
            aria-label="Edit this code"
            onPointerEnter={() => void loadEditor()}
            onTouchStart={() => void loadEditor()}
            onClick={() => setEditing(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !(e.ctrlKey || e.metaKey)) setEditing(true);
            }}
          >
            {codeView("cell-code")}
            <span className="cell-edit-hint">Tap to edit</span>
          </div>
        )}
      </div>
      {showSolution && solution && (
        <div className="cell-solution">
          <div className="cell-solution-title">Reference solution</div>
          <pre>
            <code>{solution}</code>
          </pre>
          <button
            className="btn-ghost"
            type="button"
            onClick={() => {
              onChange(solution);
              setEditing(true);
            }}
          >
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
