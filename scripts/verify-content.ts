/**
 * Content quality gate. For every lesson:
 *   - front matter and module.json are valid
 *   - every `exercise id=X` has both `expect id=X` and `solution id=X`
 *   - running the solution (after the lesson's setup) produces exactly the expected output
 *
 * Usage:  npx tsx scripts/verify-content.ts [trackId ...] [--only=moduleId] [--verbose]
 */
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import matter from "gray-matter";
import { parseLessonBody } from "../src/lib/parseLesson";
import { normalizeOutput } from "../src/lib/normalize";
import type { CodeCell, Runner, RuntimeId } from "../src/lib/types";

const ROOT = path.resolve(__dirname, "..");
const CONTENT = path.join(ROOT, "content");
const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const dumpFile = args.find((a) => a.startsWith("--dump-run-cells="))?.slice(17);
const checkRunCells = args.includes("--run-cells") || !!dumpFile;
const dump: string[] = [];
const warnings: string[] = [];
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const trackFilter = args.filter((a) => !a.startsWith("--"));

type Outcome = { lesson: string; id: string; ok: boolean; detail?: string };
const outcomes: Outcome[] = [];
const problems: string[] = [];

function runtimeForLang(lang: string, fallback: RuntimeId): RuntimeId {
  switch (lang) {
    case "py": case "python": return "python";
    case "js": case "javascript": return "javascript";
    case "ts": case "typescript": return "typescript";
    case "java": return "java";
    case "sql": return fallback === "postgres" || fallback === "mysql" || fallback === "sqlite" ? fallback : "sqlite";
    case "mongo": case "mongodb": return "mongo";
    case "redis": return "redis";
    case "bash": case "sh": case "shell": case "powershell": case "ps1": case "pwsh": return "shell";
    default: return fallback;
  }
}

// ---------- engines ----------
const WORKER_CONSOLE = `
const __lines = []; const __errs = [];
const __fmt = (a) => a.map(v => {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack || String(v);
  try { return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x.toString() + 'n' : x, 2) ?? String(v); } catch { return String(v); }
}).join(' ');
const console = {};
['log','info','debug','table'].forEach(k => console[k] = (...a) => __lines.push(__fmt(a)));
['warn','error'].forEach(k => console[k] = (...a) => __errs.push(__fmt(a)));
`;

async function runJs(code: string): Promise<{ stdout: string; stderr: string }> {
  // Only host APIs a browser worker also has. The context brings its own Promise, Object, Array and other
  // built-ins; passing the host's copies in would break instanceof and prototype checks inside lessons.
  const ctx = vm.createContext({ AbortController, AbortSignal, EventTarget, Event, setTimeout, clearTimeout, setInterval, clearInterval, structuredClone, performance, queueMicrotask, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, crypto: globalThis.crypto });
  const src = `${WORKER_CONSOLE}\n(async () => {\n${code}\n})().catch(e => __errs.push(e instanceof Error ? (e.name + ': ' + e.message) : String(e))).then(() => ({ stdout: __lines.join('\\n'), stderr: __errs.join('\\n') }))`;
  try {
    const p = vm.runInContext(src, ctx, { timeout: 5000 });
    return await p;
  } catch (e) {
    return { stdout: "", stderr: e instanceof Error ? `${e.name}: ${e.message}` : String(e) };
  }
}

async function runTs(code: string) {
  const { transform } = await import("sucrase");
  let js: string;
  try {
    js = transform(code, { transforms: ["typescript"], disableESTransforms: true }).code;
  } catch (e) {
    return { stdout: "", stderr: `Syntax error: ${e instanceof Error ? e.message : e}` };
  }
  return runJs(js);
}

function runPython(code: string) {
  const r = spawnSync("python", ["-I", "-c", code], { encoding: "utf8", timeout: 20000 });
  return { stdout: (r.stdout ?? "").replace(/\r\n/g, "\n").replace(/\n$/, ""), stderr: (r.stderr ?? "").trim() };
}

async function runJava(code: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lh-java-"));
  const m = /public\s+(?:final\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(code);
  const cls = m?.[1] ?? "Main";
  await fs.writeFile(path.join(dir, `${cls}.java`), code);
  const c = spawnSync("javac", [`${cls}.java`], { cwd: dir, encoding: "utf8", timeout: 60000 });
  if (c.status !== 0) return { stdout: "", stderr: (c.stderr || c.stdout || "compile failed").trim() };
  const r = spawnSync("java", ["-cp", dir, cls], { encoding: "utf8", timeout: 20000 });
  return { stdout: (r.stdout ?? "").replace(/\r\n/g, "\n").replace(/\n$/, ""), stderr: (r.stderr ?? "").trim() };
}

/** bash (Git Bash on Windows) or PowerShell (pwsh, else Windows PowerShell), like /api/shell, in a fresh temp folder. */
async function runShell(code: string, lang: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lh-sh-"));
  const ps = /^(powershell|ps1|pwsh)$/.test(lang);
  let cmd: string;
  let argv: string[];
  if (ps) {
    await fs.writeFile(path.join(dir, "cell.ps1"), "\ufeff" + code);
    cmd = spawnSync("pwsh", ["-v"], { stdio: "ignore" }).status === 0 ? "pwsh" : "powershell";
    argv = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "cell.ps1"];
  } else {
    await fs.writeFile(path.join(dir, "cell.sh"), code.replace(/\r\n/g, "\n"));
    const git = ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe"].find((c) => existsSync(c));
    cmd = process.platform === "win32" ? (process.env.LEARNHUB_BASH ?? git ?? "bash") : "bash";
    argv = ["cell.sh"];
  }
  const who = { GIT_AUTHOR_NAME: "Learner", GIT_AUTHOR_EMAIL: "learner@example.com", GIT_COMMITTER_NAME: "Learner", GIT_COMMITTER_EMAIL: "learner@example.com", GIT_CONFIG_NOSYSTEM: "1" };
  const r = spawnSync(cmd, argv, { cwd: dir, encoding: "utf8", timeout: 60000, env: { ...process.env, ...who } });
  await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  const clean = (s: string | null) => (s ?? "").replace(/\r\n/g, "\n");
  const timedOut = (r.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT" ? "\nStopped after 60 s." : "";
  return { stdout: clean(r.stdout).replace(/\n$/, ""), stderr: (clean(r.stderr) + timedOut).trim() };
}

const runnerCache = new Map<RuntimeId, Promise<Runner>>();
function tsRunner(id: RuntimeId): Promise<Runner> {
  let p = runnerCache.get(id);
  if (!p) {
    p = (async () => {
      switch (id) {
        case "sqlite": return (await import("../src/runners/sqlite")).sqliteRunner;
        case "mysql": return (await import("../src/runners/sqlite")).mysqlRunner;
        case "postgres": return (await import("../src/runners/postgres")).postgresRunner;
        case "mongo": return (await import("../src/runners/mongo")).mongoRunner;
        case "redis": return (await import("../src/runners/redis")).redisRunner;
        default: throw new Error("no ts runner for " + id);
      }
    })();
    runnerCache.set(id, p);
  }
  return p;
}

async function execute(runtime: RuntimeId, code: string, setup?: string, lang = ""): Promise<{ normalized: string; stderr: string }> {
  const joined = (setup ? setup + "\n" : "") + code;
  switch (runtime) {
    case "python": { const r = runPython(joined); return { normalized: normalizeOutput(r.stdout), stderr: r.stderr }; }
    case "javascript": { const r = await runJs(joined); return { normalized: normalizeOutput(r.stdout), stderr: r.stderr }; }
    case "typescript": { const r = await runTs(joined); return { normalized: normalizeOutput(r.stdout), stderr: r.stderr }; }
    case "java": { const r = await runJava(joined); return { normalized: normalizeOutput(r.stdout), stderr: r.stderr }; }
    case "shell": { const r = await runShell(joined, lang); return { normalized: normalizeOutput(r.stdout), stderr: r.stderr }; }
    default: {
      const runner = await tsRunner(runtime);
      await runner.reset();
      const r = await runner.run(code, { setup });
      return { normalized: r.normalized, stderr: r.stderr };
    }
  }
}

// ---------- walk content ----------
async function main() {
  const trackIds = (await fs.readdir(CONTENT, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  let exercises = 0;
  let lessonsCount = 0;
  for (const tid of trackIds) {
    if (trackFilter.length && !trackFilter.includes(tid)) continue;
    const tdir = path.join(CONTENT, tid);
    let track: { runtime: RuntimeId; kind: string; title: string };
    try {
      track = JSON.parse(await fs.readFile(path.join(tdir, "track.json"), "utf8"));
    } catch {
      problems.push(`${tid}: missing or invalid track.json`);
      continue;
    }
    const mods = (await fs.readdir(tdir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    if (!mods.length) problems.push(`${tid}: no modules`);
    for (const mid of mods) {
      if (only && mid !== only) continue;
      const mdir = path.join(tdir, mid);
      try {
        JSON.parse(await fs.readFile(path.join(mdir, "module.json"), "utf8"));
      } catch {
        problems.push(`${tid}/${mid}: missing or invalid module.json`);
      }
      const files = (await fs.readdir(mdir)).filter((f) => f.endsWith(".md")).sort();
      if (!files.length) problems.push(`${tid}/${mid}: no lessons`);
      for (const f of files) {
        lessonsCount++;
        const lessonId = `${tid}/${mid}/${f.replace(/\.md$/, "")}`;
        const raw = await fs.readFile(path.join(mdir, f), "utf8");
        let data: Record<string, unknown>;
        let content: string;
        try {
          ({ data, content } = matter(raw) as { data: Record<string, unknown>; content: string });
        } catch (e) {
          problems.push(`${lessonId}: front matter YAML error — quote titles containing ':' — ${e instanceof Error ? e.message.split("\n")[0] : e}`);
          continue;
        }
        if (!data.title) problems.push(`${lessonId}: front matter missing title`);
        for (const [k, v] of Object.entries(data)) {
          const items = Array.isArray(v) ? v : [v];
          if (items.some((x) => x !== null && typeof x === "object"))
            problems.push(`${lessonId}: front matter "${k}" contains a YAML mapping; quote values that contain ': '`);
        }
        const parsed = parseLessonBody(content);
        const cells = parsed.segments.filter((s): s is CodeCell => s.type === "code");
        const exerciseCells = cells.filter((c) => c.mode === "exercise");
        if (exerciseCells.length === 0 && cells.filter((c) => c.mode === "run").length === 0)
          problems.push(`${lessonId}: no runnable cells (add at least one run or exercise block)`);
        if (checkRunCells) {
          for (const [ri, cell] of cells.filter((c) => c.mode === "run").entries()) {
            const runtime = cell.runtime ?? runtimeForLang(cell.lang, track.runtime);
            try {
              const r = await execute(runtime, cell.code, runtime === track.runtime ? parsed.setup : undefined, cell.lang);
              if (dumpFile) {
                // Prose on either side of the cell, so a reviewer can check the text against the real output.
                const at = parsed.segments.indexOf(cell);
                const before = parsed.segments.slice(0, at).reverse().find((x) => x.type === "markdown");
                const after = parsed.segments.slice(at + 1).find((x) => x.type === "markdown");
                const text = (x: unknown) => (x && typeof x === "object" && "content" in x ? String((x as { content: string }).content) : "");
                dump.push(
                  `## ${lessonId} run#${ri + 1} (${runtime})`,
                  "### Prose before", text(before).trim().slice(-700),
                  "### Code", "```", cell.code.trim(), "```",
                  "### Output", "```", (r.normalized ?? "").trim() + (r.stderr ? `
STDERR: ${r.stderr}` : ""), "```",
                  "### Prose after", text(after).trim().slice(0, 700), "",
                );
              }
              if (r.stderr) warnings.push(`${lessonId} run#${ri + 1} (${runtime}): ${r.stderr.split("\n")[0].slice(0, 160)}`);
            } catch (e) {
              warnings.push(`${lessonId} run#${ri + 1} (${runtime}): runner crashed: ${e instanceof Error ? e.message : e}`);
            }
          }
        }
        for (const cell of exerciseCells) {
          exercises++;
          if (!cell.id) {
            problems.push(`${lessonId}: exercise without id=`);
            continue;
          }
          const expect = parsed.expectations[cell.id];
          const solution = parsed.solutions[cell.id];
          if (expect === undefined) problems.push(`${lessonId}#${cell.id}: missing expect block`);
          if (solution === undefined) problems.push(`${lessonId}#${cell.id}: missing solution block`);
          if (expect === undefined || solution === undefined) continue;
          const runtime = cell.runtime ?? runtimeForLang(cell.lang, track.runtime);
          try {
            const r = await execute(runtime, solution, runtime === track.runtime ? parsed.setup : undefined, cell.lang);
            const ok = r.normalized === normalizeOutput(expect) && !r.stderr;
            outcomes.push({ lesson: lessonId, id: cell.id, ok, detail: ok ? undefined : `expected:\n${normalizeOutput(expect)}\n--- got:\n${r.normalized}${r.stderr ? "\n--- stderr:\n" + r.stderr : ""}` });
          } catch (e) {
            outcomes.push({ lesson: lessonId, id: cell.id, ok: false, detail: `runner crashed: ${e instanceof Error ? e.message : e}` });
          }
        }
      }
    }
  }

  const failed = outcomes.filter((o) => !o.ok);
  for (const o of outcomes) if (verbose || !o.ok) console.log(`${o.ok ? "PASS" : "FAIL"} ${o.lesson}#${o.id}${o.detail ? "\n" + indent(o.detail) : ""}`);
  if (!trackFilter.length) {
    // The roadmap must only point at tracks that exist.
    const roadmap = JSON.parse(readFileSync(path.join(CONTENT, "roadmap.json"), "utf8")) as {
      habits: { track: string | null }[];
      phases: { id: string; steps: { track: string }[] }[];
    };
    const ids = [...roadmap.habits.map((h) => h.track), ...roadmap.phases.flatMap((ph) => ph.steps.map((st) => st.track))];
    for (const id of ids) if (id && !existsSync(path.join(CONTENT, id, "track.json"))) problems.push(`roadmap.json: unknown track "${id}"`);
  }
  if (dumpFile) await fs.writeFile(dumpFile, dump.join("\n"));
  for (const p of problems) console.log(`PROBLEM ${p}`);
  for (const w of warnings) console.log(`WARN ${w}`);
  console.log(`\n${lessonsCount} lessons, ${exercises} exercises, ${outcomes.length - failed.length} passed, ${failed.length} failed, ${problems.length} structural problems${checkRunCells ? `, ${warnings.length} run-cell warnings` : ""}`);
  process.exit(failed.length || problems.length ? 1 : 0);
}

function indent(s: string) {
  return s.split("\n").map((l) => "    " + l).join("\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
