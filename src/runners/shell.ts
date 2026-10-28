import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

/** bash, Dockerfile and Kubernetes YAML run on the learner's own machine through /api/shell. */
export const shellRunner: Runner = {
  id: "shell",
  label: "Your machine",
  note: "Runs on your own computer through the local LearnHub server: bash in a scratch folder, Dockerfiles with docker build, Kubernetes YAML with kubectl. Available when LearnHub is started with npm start.",
  async init() {},
  async run(code, opts) {
    const started = performance.now();
    if (process.env.NEXT_PUBLIC_LEARNHUB_STATIC === "1") return buildResult({ stdout: "", stderr: "This cell runs on a computer, so it is off in the Android app. Open the lesson in the LearnHub desktop app (or npm start) to run it.", tables: [], durationMs: 0 });
    const res = await fetch("/api/shell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: opts?.lang ?? "bash", code, setup: opts?.setup, key: opts?.key ?? "playground" }),
    });
    const data = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { stdout?: string; stderr?: string; error?: string; exitCode?: number };
    if (!res.ok || data.error) {
      return buildResult({ stdout: "", stderr: data.error ?? `HTTP ${res.status}`, tables: [], durationMs: performance.now() - started });
    }
    const exit = data.exitCode ? `\n(exit code ${data.exitCode})` : "";
    return buildResult({ stdout: data.stdout ?? "", stderr: (data.stderr ?? "") + exit, tables: [], durationMs: performance.now() - started });
  },
  async reset() {},
};
