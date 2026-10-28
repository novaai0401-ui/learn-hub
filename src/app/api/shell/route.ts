import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import yaml from "js-yaml";
import { isLocalRequest } from "@/lib/localGuard";

/**
 * Runs bash, Dockerfile and Kubernetes YAML cells on the learner's own machine.
 *
 * This executes real commands, so it is off unless LearnHub was started with `npm start`, which sets
 * LEARNHUB_LOCAL_EXEC=1 and binds the server to 127.0.0.1. Requests must also come from LearnHub's own page.
 * Each lesson gets a scratch folder under the OS temp directory.
 */
const TIMEOUT_MS = 120_000;
const MAX_OUTPUT = 200_000;
const DOCKER_DOWN = /error during connect|cannot connect to the docker daemon|failed to connect to the docker api|dockerDesktopLinuxEngine|pipe.*docker_engine/i;

function gitBash(): string | null {
  if (process.platform !== "win32") return "bash";
  const candidates = [
    process.env.LEARNHUB_BASH,
    "C:\\Program Files\\Git\\bin\\bash.exe",
    "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
    path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Git", "bin", "bash.exe"),
  ].filter(Boolean) as string[];
  // Plain "bash" on Windows can be WSL's launcher, which runs in a different filesystem; prefer Git Bash.
  return candidates.find((c) => existsSync(c)) ?? null;
}

/** Git lessons commit in a scratch folder; these apply only when the learner has not set their own. */
const GIT_DEFAULTS = { GIT_AUTHOR_NAME: "Learner", GIT_AUTHOR_EMAIL: "learner@example.com", GIT_COMMITTER_NAME: "Learner", GIT_COMMITTER_EMAIL: "learner@example.com" };

const unixNewlines = (s: string) => s.replace(/\r\n/g, "\n");

function exec(cmd: string, args: string[], cwd: string, timeoutMs = TIMEOUT_MS, shell = false): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const TIMEOUT_MS_LOCAL = timeoutMs;
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...GIT_DEFAULTS, ...process.env, DOCKER_CLI_HINTS: "false" }, windowsHide: true, shell });
    let stdout = "";
    let stderr = "";
    const cap = (s: string, d: Buffer) => (s.length < MAX_OUTPUT ? s + d.toString() : s);
    child.stdout.on("data", (d) => (stdout = cap(stdout, d)));
    child.stderr.on("data", (d) => (stderr = cap(stderr, d)));
    const timer = setTimeout(() => {
      child.kill();
      stderr += `\nStopped after ${TIMEOUT_MS_LOCAL / 1000} s.`;
    }, TIMEOUT_MS_LOCAL);
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ stdout: unixNewlines(stdout), stderr: unixNewlines(`${stderr}${e.message}`), exitCode: 127 });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout: unixNewlines(stdout), stderr: unixNewlines(stderr), exitCode: code ?? 1 });
    });
    child.stdin.end();
  });
}

/** Offline check of Kubernetes YAML: parses every document and reports each resource or the first error. */
function checkManifests(code: string): { stdout: string; stderr: string; exitCode: number } {
  const note = "\nNo Kubernetes cluster is reachable, so the YAML was checked offline only. Enable Kubernetes in Docker Desktop (Settings → Kubernetes) to apply it for real.";
  try {
    const lines: string[] = [];
    const problems: string[] = [];
    yaml.loadAll(code, (doc) => {
      if (doc == null) return;
      const d = doc as { apiVersion?: unknown; kind?: unknown; metadata?: { name?: unknown } };
      const where = `document ${lines.length + problems.length + 1}`;
      if (typeof d.apiVersion !== "string") problems.push(`${where}: missing apiVersion`);
      else if (typeof d.kind !== "string") problems.push(`${where}: missing kind`);
      else if (typeof d.metadata?.name !== "string" && !/List$/.test(d.kind)) problems.push(`${where} (${d.kind}): missing metadata.name`);
      else lines.push(`${d.kind.toLowerCase()}/${String(d.metadata?.name ?? "(list)")} (${d.apiVersion}) is well-formed`);
    });
    return { stdout: lines.join("\n"), stderr: problems.join("\n") + note, exitCode: problems.length ? 1 : 0 };
  } catch (e) {
    return { stdout: "", stderr: `YAML error: ${e instanceof Error ? e.message : String(e)}${note}`, exitCode: 1 };
  }
}

const isWin = process.platform === "win32";

/** Finds `gradle` on PATH, or downloads the current Gradle release once into ~/.gradle/learnhub (like the wrapper does). */
let gradlePromise: Promise<string> | null = null;
function gradleBin(cwd: string): Promise<string> {
  gradlePromise ??= (async () => {
    const onPath = await exec(isWin ? "gradle.bat" : "gradle", ["--version"], cwd, 60_000, isWin);
    if (onPath.exitCode === 0) return isWin ? "gradle.bat" : "gradle";
    const home = path.join(os.homedir(), ".gradle", "learnhub");
    const meta = (await (await fetch("https://services.gradle.org/versions/current")).json()) as { version: string; downloadUrl: string };
    const dir = path.join(home, `gradle-${meta.version}`);
    const bin = path.join(dir, "bin", isWin ? "gradle.bat" : "gradle");
    if (!existsSync(bin)) {
      await fs.mkdir(home, { recursive: true });
      const zip = path.join(home, `gradle-${meta.version}-bin.zip`);
      const res = await fetch(meta.downloadUrl);
      if (!res.ok) throw new Error(`Could not download Gradle ${meta.version} (HTTP ${res.status}).`);
      await fs.writeFile(zip, Buffer.from(await res.arrayBuffer()));
      // `jar` ships with every JDK, so it unzips on any OS without extra tools.
      const x = await exec("jar", ["xf", zip], home, 300_000);
      if (x.exitCode !== 0) throw new Error(`Could not unpack Gradle: ${x.stderr}`);
      if (!isWin) await fs.chmod(bin, 0o755);
      await fs.rm(zip, { force: true });
    }
    return bin;
  })().catch((e) => {
    gradlePromise = null;
    throw e;
  });
  return gradlePromise;
}

async function runGradle(code: string, lang: string, cwd: string) {
  const kotlin = lang.includes("kts") || lang.includes("kotlin") || /\bid\(\s*"|tasks\.register<|^\s*val\s/m.test(code);
  const script = kotlin ? "build.gradle.kts" : "build.gradle";
  await fs.rm(path.join(cwd, kotlin ? "build.gradle" : "build.gradle.kts"), { force: true });
  await fs.writeFile(path.join(cwd, script), code);
  await fs.writeFile(path.join(cwd, kotlin ? "settings.gradle.kts" : "settings.gradle"), kotlin ? 'rootProject.name = "sandbox"\n' : "rootProject.name = 'sandbox'\n");
  const args = (/^\s*\/\/\s*gradle:\s*(.+)$/m.exec(code)?.[1] ?? "build").trim().split(/\s+/).filter((a) => /^[\w:.=-]+$/.test(a));
  let bin: string;
  try {
    bin = await gradleBin(cwd);
  } catch (e) {
    return { stdout: "", stderr: `Gradle is not installed and could not be downloaded: ${e instanceof Error ? e.message : e}`, exitCode: 1 };
  }
  const r = await exec(bin, ["--console=plain", "--no-daemon", ...args], cwd, 300_000, isWin);
  return { ...r, stdout: `${r.stdout}${r.exitCode === 0 ? `\nRan: gradle ${args.join(" ")} (choose tasks with a "// gradle: <tasks>" comment)` : ""}` };
}

async function runPowerShell(code: string, cwd: string) {
  await fs.writeFile(path.join(cwd, "cell.ps1"), "﻿" + code); // BOM so Windows PowerShell 5.1 reads UTF-8
  const pwsh = await exec("pwsh", ["-NoLogo", "-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"], cwd, 20_000);
  if (pwsh.exitCode === 0) return exec("pwsh", ["-NoLogo", "-NoProfile", "-File", "cell.ps1"], cwd);
  if (isWin) return exec("powershell.exe", ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "cell.ps1"], cwd);
  return { stdout: "", stderr: "PowerShell is not installed. Install PowerShell 7 (pwsh) to run PowerShell cells.", exitCode: 127 };
}

async function hasK8sCluster(cwd: string): Promise<boolean> {
  const r = await exec("kubectl", ["cluster-info", "--request-timeout=4s"], cwd);
  return r.exitCode === 0;
}

export async function POST(req: Request) {
  if (process.env.LEARNHUB_LOCAL_EXEC !== "1") {
    return NextResponse.json(
      { error: "Running commands on your machine is off. Start LearnHub with `npm start` (not `npm run dev`) to enable bash, Docker and Kubernetes cells." },
      { status: 403 },
    );
  }
  if (!isLocalRequest(req)) return NextResponse.json({ error: "Rejected: this endpoint only accepts requests from LearnHub on this computer." }, { status: 403 });

  let body: { lang?: string; code?: string; setup?: string; key?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim() || code.length > 100_000) return NextResponse.json({ error: "Nothing to run." }, { status: 400 });
  const lang = String(body.lang ?? "bash").toLowerCase();
  const key = String(body.key ?? "playground").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 120);
  const cwd = path.join(os.tmpdir(), "learnhub-sandbox", key);
  await fs.mkdir(cwd, { recursive: true });

  if (lang === "dockerfile") {
    await fs.writeFile(path.join(cwd, "Dockerfile"), code);
    const tag = `learnhub-sandbox:${key.slice(-40).toLowerCase().replace(/[^a-z0-9_.-]/g, "-") || "latest"}`;
    const r = await exec("docker", ["build", "--progress=plain", "-t", tag, "."], cwd);
    if (DOCKER_DOWN.test(r.stderr)) {
      return NextResponse.json({ ...r, stderr: `${r.stderr}\nDocker is installed but its engine is not running. Start Docker Desktop and run again.` });
    }
    return NextResponse.json({ ...r, stdout: `${r.stdout}${r.exitCode === 0 ? `\nBuilt image ${tag}. Try: docker run --rm ${tag}` : ""}` });
  }

  if (lang === "yaml" || lang === "yml") {
    const file = path.join(cwd, "manifest.yaml");
    await fs.writeFile(file, code);
    const isK8s = /^\s*apiVersion:/m.test(code) && /^\s*kind:/m.test(code);
    if (/^\s*services:/m.test(code) && !isK8s) {
      // Docker Compose file: validate and show the resolved config.
      return NextResponse.json(await exec("docker", ["compose", "-f", file, "config"], cwd));
    }
    if (!isK8s) {
      return NextResponse.json({
        stdout: "",
        stderr: "This YAML is not a Kubernetes manifest or a Compose file, so there is nothing to run. Pipeline YAML (Harness, Tekton, GitHub Actions) runs inside those tools.",
        exitCode: 0,
      });
    }
    if (!(await hasK8sCluster(cwd))) {
      // kubectl needs a cluster even for dry runs, so check the manifests ourselves.
      return NextResponse.json(checkManifests(code));
    }
    await exec("kubectl", ["create", "namespace", "learnhub"], cwd);
    return NextResponse.json(await exec("kubectl", ["apply", "-n", "learnhub", "-f", file], cwd));
  }

  // bash and PowerShell cells start in an empty folder with the lesson's setup prepended, exactly as the
  // content verifier runs them, so a re-run never sees files left by an earlier cell.
  const script = typeof body.setup === "string" && body.setup.trim() ? `${body.setup}
${code}` : code;
  const fresh = async () => {
    await fs.rm(cwd, { recursive: true, force: true });
    await fs.mkdir(cwd, { recursive: true });
  };

  if (lang === "powershell" || lang === "ps1" || lang === "pwsh") {
    await fresh();
    return NextResponse.json(await runPowerShell(script, cwd));
  }
  if (lang.startsWith("gradle") || lang === "kotlin-gradle" || lang === "groovy-gradle") return NextResponse.json(await runGradle(code, lang, cwd));

  const bash = gitBash();
  if (!bash) return NextResponse.json({ error: "No bash found. Install Git for Windows (it includes Git Bash) or set LEARNHUB_BASH to bash.exe." }, { status: 500 });
  await fresh();
  await fs.writeFile(path.join(cwd, "cell.sh"), unixNewlines(script));
  return NextResponse.json(await exec(bash, ["cell.sh"], cwd));
}
