import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

const TIMEOUT_MS = 5000;

/**
 * Worker source. Captures console.* and reports back. Each run gets a fresh worker
 * so an infinite loop can be killed with terminate().
 */
const WORKER_SRC = String.raw`
const lines = []; const errs = [];
const fmt = (a) => a.map(v => {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack || String(v);
  try { return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x.toString() + 'n' : x, 2) ?? String(v); } catch { return String(v); }
}).join(' ');
['log','info','debug','table'].forEach(k => console[k] = (...a) => lines.push(fmt(a)));
['warn','error'].forEach(k => console[k] = (...a) => errs.push(fmt(a)));
self.onmessage = async (ev) => {
  const started = performance.now();
  try {
    const fn = new Function(ev.data.code);
    const r = fn();
    if (r && typeof r.then === 'function') await r;
  } catch (e) {
    errs.push(e instanceof Error ? (e.name + ': ' + e.message) : String(e));
  }
  self.postMessage({ stdout: lines.join('\n'), stderr: errs.join('\n'), durationMs: performance.now() - started });
};
`;

let workerUrl: string | null = null;
function getWorkerUrl() {
  if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
  return workerUrl;
}

function execute(code: string) {
  return new Promise<{ stdout: string; stderr: string; durationMs: number }>((resolve) => {
    const w = new Worker(getWorkerUrl());
    const t = setTimeout(() => {
      w.terminate();
      resolve({
        stdout: "",
        stderr: `Execution timed out after ${TIMEOUT_MS / 1000}s (infinite loop?)`,
        durationMs: TIMEOUT_MS,
      });
    }, TIMEOUT_MS);
    w.onmessage = (ev) => {
      clearTimeout(t);
      w.terminate();
      resolve(ev.data);
    };
    w.onerror = (ev) => {
      clearTimeout(t);
      w.terminate();
      resolve({ stdout: "", stderr: ev.message, durationMs: 0 });
    };
    w.postMessage({ code });
  });
}

/** Wrap code so top-level await works. */
function wrapAsync(code: string) {
  return `return (async () => {\n${code}\n})();`;
}

export const javascriptRunner: Runner = {
  id: "javascript",
  label: "JavaScript (ES2023)",
  note: "Runs in an isolated Web Worker in your browser. console.log output appears below; top-level await is supported. 5s timeout.",
  async init() {},
  async run(code, opts) {
    const full = (opts?.setup ? opts.setup + "\n" : "") + code;
    const r = await execute(wrapAsync(full));
    return buildResult({ ...r, tables: [] });
  },
  async reset() {},
};

let sucrase: typeof import("sucrase") | null = null;

export const typescriptRunner: Runner = {
  id: "typescript",
  label: "TypeScript 5",
  note: "Type annotations are stripped in the browser (Sucrase) and the result runs in a Web Worker. Type errors are not reported at run time; the lessons explain what the compiler would say.",
  async init(onStatus) {
    if (!sucrase) {
      onStatus?.("Loading TypeScript transpiler…");
      sucrase = await import("sucrase");
    }
  },
  async run(code, opts) {
    await this.init();
    const full = (opts?.setup ? opts.setup + "\n" : "") + code;
    let js: string;
    try {
      js = sucrase!.transform(full, { transforms: ["typescript"], disableESTransforms: true }).code;
    } catch (e) {
      return buildResult({
        stdout: "",
        stderr: `Syntax error: ${e instanceof Error ? e.message : String(e)}`,
        tables: [],
        durationMs: 0,
      });
    }
    const r = await execute(wrapAsync(js));
    return buildResult({ ...r, tables: [] });
  },
  async reset() {},
};
