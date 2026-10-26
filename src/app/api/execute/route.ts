import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { existsSync, statSync } from "node:fs";
import { isLocalRequest } from "@/lib/localGuard";

/**
 * Java execution for the browser.
 *
 * Order of preference:
 *   1. PISTON_URL (self-hosted Piston, e.g. http://localhost:2000/api/v2) when set.
 *   2. The JDK installed on the machine running this app (javac + java on PATH or JAVA_HOME).
 *
 * The public Piston API became whitelist-only in Feb 2026, so it is no longer a default.
 */
const PISTON_URL = process.env.PISTON_URL;
const COMPILE_TIMEOUT_MS = 20_000;
const RUN_TIMEOUT_MS = 8_000;

// Cells that import these use the Spring workbench's dependencies (Spring Boot, Hibernate, H2, Jackson, JUnit…).
const LIBRARY_IMPORT = /^\s*import\s+(?:static\s+)?(?:org\.springframework|org\.hibernate|jakarta\.|javax\.persistence|org\.h2|com\.fasterxml|org\.junit|org\.assertj|org\.mockito|lombok|org\.slf4j)/m;
const LAB = process.env.LEARNHUB_LAB_DIR || path.join(process.cwd(), "workbench", "spring-lab");
// The desktop app keeps this in its user-data folder, since its bundled workbench folder is read-only.
const CP_CACHE = process.env.LEARNHUB_CACHE_DIR
  ? path.join(process.env.LEARNHUB_CACHE_DIR, "sandbox-classpath.txt")
  : path.join(LAB, "target", "sandbox-classpath.txt");
let cpPromise: Promise<string> | null = null;

/** Resolves the workbench's Maven classpath once, re-running only when pom.xml changes. */
function libraryClasspath(): Promise<string> {
  const fresh = existsSync(CP_CACHE) && statSync(CP_CACHE).mtimeMs > statSync(path.join(LAB, "pom.xml")).mtimeMs;
  if (fresh) return fs.readFile(CP_CACHE, "utf8").then((s) => s.trim());
  cpPromise ??= (async () => {
    await fs.mkdir(path.dirname(CP_CACHE), { recursive: true });
    const mvn = process.platform === "win32" ? "mvn.cmd" : "mvn";
    // shell is needed for mvn.cmd on Windows, so quote the path: the project folder may contain spaces.
    const r = await exec(mvn, ["-q", "dependency:build-classpath", `"-Dmdep.outputFile=${CP_CACHE}"`], LAB, 300_000, true);
    if (r.code !== 0) console.error("[learnhub] maven classpath failed:", r.stdout, r.stderr);
    cpPromise = null;
    if (r.code !== 0) throw new Error(`Could not resolve the Spring/Hibernate dependencies with Maven:
${(r.stdout + r.stderr).slice(-1500)}`);
    return (await fs.readFile(CP_CACHE, "utf8")).trim();
  })();
  return cpPromise;
}

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json({ error: "Rejected: Java runs only for LearnHub pages opened on this computer." }, { status: 403 });
  }
  let body: { language?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (body.language !== "java" || typeof body.code !== "string") {
    return NextResponse.json({ error: "Unsupported language" }, { status: 400 });
  }
  if (body.code.length > 50_000) {
    return NextResponse.json({ error: "Program too large" }, { status: 413 });
  }

  const m = /public\s+(?:final\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(body.code);
  const className = m?.[1] ?? "Main";
  const usesLibraries = LIBRARY_IMPORT.test(body.code);

  if (PISTON_URL && !usesLibraries) return runOnPiston(body.code, className);
  return runLocally(body.code, className, usesLibraries);
}

function bin(name: string) {
  const home = process.env.JAVA_HOME;
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  return home ? path.join(home, "bin", exe) : name;
}

function exec(cmd: string, args: string[], cwd: string, timeoutMs: number, shell = false) {
  return new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const child = spawn(cmd, args, { cwd, windowsHide: true, shell });
    const t = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(t);
      resolve({ code: -1, stdout, stderr: `${e.message}`, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(t);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

async function runLocally(code: string, className: string, usesLibraries: boolean) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "learnhub-java-"));
  try {
    let deps = "";
    if (usesLibraries) {
      try {
        deps = await libraryClasspath();
      } catch (e) {
        return NextResponse.json({ stdout: "", stderr: e instanceof Error ? e.message : String(e) });
      }
    }
    // Library cells target Java 21: Spring and Hibernate read class files with ASM, which lags the newest JDKs.
    const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(code)?.[1];
    const mainClass = pkg ? `${pkg}.${className}` : className;
    const out = path.join(dir, "out");
    const cp = deps ? `${out}${path.delimiter}${deps}` : out;
    await fs.writeFile(path.join(dir, `${className}.java`), code, "utf8");
    const c = await exec(
      bin("javac"),
      ["-encoding", "UTF-8", "-parameters", "-d", out, ...(deps ? ["--release", "21", "-cp", deps] : []), `${className}.java`],
      dir,
      usesLibraries ? 60_000 : COMPILE_TIMEOUT_MS
    );
    if (c.code === -1) {
      return NextResponse.json(
        {
          error:
            "No JDK found on the machine hosting this app. Install JDK 21+ (or set JAVA_HOME), or run a self-hosted Piston and set PISTON_URL.",
        },
        { status: 503 }
      );
    }
    if (c.timedOut) return NextResponse.json({ stdout: "", stderr: "Compilation timed out" });
    if (c.code !== 0) return NextResponse.json({ stdout: "", stderr: c.stderr || c.stdout || "Compilation failed" });

    const limit = usesLibraries ? 45_000 : RUN_TIMEOUT_MS;
    const r = await exec(
      bin("java"),
      [usesLibraries ? "-Xmx768m" : "-Xmx256m", "-Djava.security.manager=disallow", "-cp", cp, mainClass],
      dir,
      limit
    );
    const stderr = [r.stderr.trim(), r.timedOut ? `Killed: exceeded ${limit / 1000}s time limit` : ""]
      .filter(Boolean)
      .join("\n");
    return NextResponse.json({ stdout: r.stdout.replace(/\r\n/g, "\n"), stderr });
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runOnPiston(code: string, className: string) {
  try {
    const res = await fetch(`${PISTON_URL}/execute`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        language: "java",
        version: "*",
        files: [{ name: `${className}.java`, content: code }],
        compile_timeout: 10_000,
        run_timeout: 5_000,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json({ error: `Execution service error ${res.status}: ${text.slice(0, 300)}` }, { status: 502 });
    }
    const data = (await res.json()) as {
      compile?: { stdout: string; stderr: string; code: number };
      run?: { stdout: string; stderr: string; code: number; signal?: string };
    };
    const stderr = [data.compile?.stderr, data.run?.stderr, data.run?.signal === "SIGKILL" ? "Killed: time or memory limit exceeded" : ""]
      .filter(Boolean)
      .join("\n");
    return NextResponse.json({ stdout: data.run?.stdout ?? "", stderr });
  } catch (e) {
    return NextResponse.json({ error: `Execution service unreachable: ${e instanceof Error ? e.message : e}` }, { status: 502 });
  }
}
