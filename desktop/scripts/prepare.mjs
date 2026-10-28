// Assembles everything the LearnHub desktop app ships, into desktop/build/:
//   server/     Next.js standalone server (+ static assets, public files, lesson content)
//   runtime/    Eclipse Temurin JDK 21, Apache Maven 3.9, and a pre-filled Maven repository (m2)
//   workbench/  the Spring workbench sources
// Usage: node desktop/scripts/prepare.mjs [--skip-build] [--skip-runtime] [--reuse-runtime]
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DESKTOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(DESKTOP, "..");
const BUILD = path.join(DESKTOP, "build");
const DIST_DIR = ".next-desktop";
const MAVEN_VERSION = "3.9.9";
const args = new Set(process.argv.slice(2));
const isWin = process.platform === "win32";

const say = (m) => console.log(`[prepare] ${m}`);
function run(cmd, argv, opts = {}) {
  const q = (a) => (/\s/.test(a) ? `"${a}"` : a);
  const line = isWin ? [`${q(cmd)} ${argv.map(q).join(" ")}`, []] : [cmd, argv];
  const r = spawnSync(line[0], line[1], { stdio: "inherit", shell: isWin, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(" ")} failed with exit code ${r.status}`);
}

async function download(url, file) {
  say(`downloading ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/** Extracts an archive (tar handles .zip too on Windows 10+) and returns its single top-level folder. */
function extract(archive, into) {
  mkdirSync(into, { recursive: true });
  // On Windows use the system bsdtar: Git's GNU tar (often first on PATH) reads "C:" as a remote host.
  const tar = isWin ? path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  const r = spawnSync(tar, ["-xf", archive, "-C", into], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`extracting ${archive} failed with exit code ${r.status}`);
  const entries = readdirSync(into);
  return entries.length === 1 ? path.join(into, entries[0]) : into;
}

// 1. Next.js standalone server --------------------------------------------------------------------
if (!args.has("--skip-build")) {
  say("building the standalone LearnHub server");
  run("npx", ["next", "build"], { cwd: ROOT, env: { ...process.env, LEARNHUB_STANDALONE: "1", NEXT_DIST_DIR: DIST_DIR } });
}
const serverOut = path.join(BUILD, "server");
rmSync(serverOut, { recursive: true, force: true });
cpSync(path.join(ROOT, DIST_DIR, "standalone"), serverOut, { recursive: true });
cpSync(path.join(ROOT, DIST_DIR, "static"), path.join(serverOut, DIST_DIR, "static"), { recursive: true });
// The standalone trace can miss Turbopack's server chunks (seen with a custom distDir), so ship the
// whole compiled server folder rather than trusting the trace for it.
cpSync(path.join(ROOT, DIST_DIR, "server"), path.join(serverOut, DIST_DIR, "server"), { recursive: true, force: true });
cpSync(path.join(ROOT, "public"), path.join(serverOut, "public"), { recursive: true });
cpSync(path.join(ROOT, "content"), path.join(serverOut, "content"), { recursive: true });
say("server staged");

// 2. Spring workbench sources ---------------------------------------------------------------------
const labOut = path.join(BUILD, "workbench", "spring-lab");
rmSync(path.join(BUILD, "workbench"), { recursive: true, force: true });
cpSync(path.join(ROOT, "workbench", "spring-lab"), labOut, {
  recursive: true,
  filter: (src) => !src.includes(`${path.sep}target`),
});
// The AI lab scripts and their pinned requirements (no virtual environments or caches).
cpSync(path.join(ROOT, "workbench", "ai-lab"), path.join(BUILD, "workbench", "ai-lab"), {
  recursive: true,
  filter: (src) => !/[\\/](\.venv|__pycache__|\.ipynb_checkpoints)([\\/]|$)/.test(src),
});
say("workbench staged");

// 3. JDK, Maven and the Maven repository ----------------------------------------------------------
if (!args.has("--skip-runtime")) {
  const runtime = path.join(BUILD, "runtime");
  const tmp = path.join(BUILD, ".download");
  const reuse = args.has("--reuse-runtime") && existsSync(path.join(runtime, "jdk")) && existsSync(path.join(runtime, "maven"));
  if (!reuse) rmSync(runtime, { recursive: true, force: true });
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });

  const os = { win32: "windows", darwin: "mac", linux: "linux" }[process.platform];
  const arch = { x64: "x64", arm64: "aarch64" }[process.arch];
  if (!os || !arch) throw new Error(`Unsupported platform ${process.platform}/${process.arch}`);

  if (!reuse) {
  const jdkArchive = path.join(tmp, isWin ? "jdk.zip" : "jdk.tar.gz");
  await download(`https://api.adoptium.net/v3/binary/latest/21/ga/${os}/${arch}/jdk/hotspot/normal/eclipse`, jdkArchive);
  let jdkDir = extract(jdkArchive, path.join(tmp, "jdk"));
  if (process.platform === "darwin") jdkDir = path.join(jdkDir, "Contents", "Home");
  mkdirSync(runtime, { recursive: true });
  renameSync(jdkDir, path.join(runtime, "jdk"));

  const mvnArchive = path.join(tmp, isWin ? "maven.zip" : "maven.tar.gz");
  await download(
    `https://archive.apache.org/dist/maven/maven-3/${MAVEN_VERSION}/binaries/apache-maven-${MAVEN_VERSION}-bin.${isWin ? "zip" : "tar.gz"}`,
    mvnArchive,
  );
  renameSync(extract(mvnArchive, path.join(tmp, "maven")), path.join(runtime, "maven"));
  }

  // Pre-fill the Maven repository so Java/Spring/Hibernate cells and the workbench work offline.
  const env = {
    ...process.env,
    JAVA_HOME: path.join(runtime, "jdk"),
    PATH: [path.join(runtime, "jdk", "bin"), path.join(runtime, "maven", "bin"), process.env.PATH].join(path.delimiter),
  };
  const mvn = path.join(runtime, "maven", "bin", isWin ? "mvn.cmd" : "mvn");
  const repo = `-Dmaven.repo.local=${path.join(runtime, "m2")}`;
  say("filling the Maven repository (a few minutes the first time)");
  for (const goal of [["dependency:go-offline"], ["dependency:build-classpath"], ["-DskipTests", "package"]]) {
    run(mvn, ["-q", "-B", repo, ...goal], { cwd: labOut, env });
  }
  rmSync(path.join(labOut, "target"), { recursive: true, force: true });
  rmSync(tmp, { recursive: true, force: true });
  say("runtime staged");
}

if (!existsSync(path.join(serverOut, "server.js"))) throw new Error("standalone server.js missing");
say(`done: ${BUILD}`);
