import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

const PYODIDE_VERSION = "0.27.7";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let pyodide: any = null;
let loading: Promise<void> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

async function init(onStatus?: (m: string) => void) {
  if (pyodide) return;
  if (!loading) {
    loading = (async () => {
      onStatus?.("Downloading Python runtime (Pyodide, ~12 MB, cached after first load)…");
      await loadScript(PYODIDE_URL + "pyodide.js");
      onStatus?.("Starting Python interpreter…");
      pyodide = await (window as any).loadPyodide({ indexURL: PYODIDE_URL });
      onStatus?.("Python ready");
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  await loading;
}

/**
 * FastAPI is pure Python but not packaged by Pyodide: install it with micropip on first use.
 * 0.115.x is the newest line whose dependencies match the typing-extensions Pyodide 0.27 ships.
 * Browsers give Pyodide no threads, so sync endpoints and dependencies (which Starlette runs in a
 * thread pool) are called inline instead. Use httpx.AsyncClient + ASGITransport to call the app;
 * TestClient needs a thread and does not work here.
 */
let fastApiReady: Promise<void> | null = null;
function ensureFastApi(): Promise<void> {
  fastApiReady ??= pyodide
    .loadPackage("micropip")
    .then(() =>
      pyodide.runPythonAsync(
      [
        "import micropip",
        "await micropip.install(['fastapi==0.115.6', 'httpx'])",
        "import anyio.to_thread as _lh_to_thread",
        "async def _lh_run_sync(func, *args, **_kw):",
        "    return func(*args)",
        "_lh_to_thread.run_sync = _lh_run_sync",
      ].join("\n"),
      ),
    )
    .catch((e: unknown) => {
      fastApiReady = null;
      throw e;
    });
  return fastApiReady!;
}

export const pythonRunner: Runner = {
  id: "python",
  label: "Python 3.12",
  note: "Runs fully in your browser via Pyodide (CPython compiled to WebAssembly). The standard library works, and imported packages that Pyodide ships (numpy, pandas, scipy, matplotlib, requests and many more) load automatically on first use; FastAPI is installed on first import (call apps with httpx.AsyncClient, not TestClient); input() is not supported.",
  init,
  async run(code, opts) {
    await init();
    let out = "";
    let err = "";
    const started = performance.now();
    try {
      // Fetch any packages the code imports (numpy, pandas, pydantic, FastAPI, …) before capturing output,
      // so "Loading …" messages never end up in the cell's output or an exercise check.
      const source = `${opts?.setup ?? ""}\n${code}`;
      pyodide.setStdout({ batched: () => {} });
      pyodide.setStderr({ batched: () => {} });
      await pyodide.loadPackagesFromImports(source, { messageCallback: () => {} });
      if (/^\s*(?:from|import)\s+(?:fastapi|starlette)\b/m.test(source)) await ensureFastApi();
      pyodide.setStdout({ batched: (s: string) => (out += s + "\n") });
      pyodide.setStderr({ batched: (s: string) => (err += s + "\n") });
      if (opts?.setup) await pyodide.runPythonAsync(opts.setup);
      await pyodide.runPythonAsync(code);
    } catch (e: unknown) {
      err += formatPyError(e);
    }
    return buildResult({
      stdout: out.replace(/\n$/, ""),
      stderr: err.trim(),
      tables: [],
      durationMs: performance.now() - started,
    });
  },
  async reset() {
    if (!pyodide) return;
    await pyodide.runPythonAsync(
      "for _k in [k for k in list(globals().keys()) if not k.startswith('_')]:\n    del globals()[_k]"
    );
  },
};

function formatPyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  // Trim Pyodide internal frames so learners see their own traceback.
  const idx = msg.indexOf('File "<exec>"');
  return idx >= 0 ? "Traceback (most recent call last):\n  " + msg.slice(idx) : msg;
}
