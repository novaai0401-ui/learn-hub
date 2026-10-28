import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

/**
 * Java cannot run in the browser without a multi-hundred-MB JVM download, so it is
 * compiled and executed by the Piston sandbox through our own /api/execute proxy.
 */
export const javaRunner: Runner = {
  id: "java",
  label: "Java",
  note: "Compiled and run by the JDK installed on the machine hosting this app (javac/java) through /api/execute, or by a self-hosted Piston if PISTON_URL is set. Put your code in a class with a public static void main.",
  async init() {},
  async run(code, opts) {
    const started = performance.now();
    if (process.env.NEXT_PUBLIC_LEARNHUB_STATIC === "1") return buildResult({ stdout: "", stderr: "This cell runs on a computer, so it is off in the Android app. Open the lesson in the LearnHub desktop app (or npm start) to run it.", tables: [], durationMs: 0 });
    const source = (opts?.setup ? opts.setup + "\n" : "") + code;
    try {
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ language: "java", code: source }),
      });
      const data = (await res.json()) as { stdout?: string; stderr?: string; error?: string };
      if (!res.ok) {
        return buildResult({
          stdout: "",
          stderr: data.error ?? `Request failed (${res.status})`,
          tables: [],
          durationMs: performance.now() - started,
        });
      }
      return buildResult({
        stdout: (data.stdout ?? "").replace(/\n$/, ""),
        stderr: (data.stderr ?? "").trim(),
        tables: [],
        durationMs: performance.now() - started,
      });
    } catch (e) {
      return buildResult({
        stdout: "",
        stderr: `Could not reach execution service: ${e instanceof Error ? e.message : e}`,
        tables: [],
        durationMs: 0,
      });
    }
  },
  async reset() {},
};
