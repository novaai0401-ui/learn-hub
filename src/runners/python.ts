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

export const pythonRunner: Runner = {
  id: "python",
  label: "Python 3.12",
  note: "Runs fully in your browser via Pyodide (CPython compiled to WebAssembly). The standard library works, and imported packages that Pyodide ships (numpy, pandas, scipy, matplotlib, requests and many more) load automatically on first use; input() is not supported.",
  init,
  async run(code, opts) {
    await init();
    let out = "";
    let err = "";
    pyodide.setStdout({ batched: (s: string) => (out += s + "\n") });
    pyodide.setStderr({ batched: (s: string) => (err += s + "\n") });
    const started = performance.now();
    try {
      // Fetch any Pyodide-packaged libraries the code imports (numpy, pandas, scipy, requests, pydantic, …).
      await pyodide.loadPackagesFromImports(`${opts?.setup ?? ""}\n${code}`, { messageCallback: () => {} });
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
