#!/usr/bin/env node
// One command to run everything: `npm start`
//
//   1. checks Node, the JDK (Java lessons) and Maven (Spring workbench)
//   2. installs npm dependencies when they are missing or out of date
//   3. starts LearnHub (http://localhost:3000) and the Spring workbench (http://localhost:8080)
//   4. waits until LearnHub answers, then opens it in your browser
//   5. Ctrl+C stops both, including their child processes, so no server is left running
//
// Options:  --no-lab     skip the Spring workbench
//           --no-open    do not open the browser
//           --prod       production build + `next start` (faster pages, no live reload)
//           --prebuilt   with --prod: reuse an existing build instead of building again
//           --lan        let phones and other devices on your network open LearnHub (code-running routes turn off)
import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync, statSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LAB = path.join(ROOT, "workbench", "spring-lab");
const args = new Set(process.argv.slice(2));
const isWin = process.platform === "win32";
const APP_PORT = Number(process.env.PORT ?? 3000);
const LAB_PORT = 8080;
// 127.0.0.1 keeps LearnHub private to this computer; the Docker image sets 0.0.0.0 and maps the port to the host loopback.
const LAN = args.has("--lan");
const HOST = LAN ? "0.0.0.0" : process.env.LEARNHUB_HOST || "127.0.0.1";

// On Windows, npm/npx/mvn are .cmd shims that need a shell; pass one command line (all arguments here are fixed).
const viaShell = (cmd, argv) => (isWin ? [`${cmd} ${argv.join(" ")}`, []] : [cmd, argv]);

const color = (c, s) => (process.stdout.isTTY ? `\x1b[${c}m${s}\x1b[0m` : s);
const say = (msg) => console.log(color("36", "[start]"), msg);
const warn = (msg) => console.log(color("33", "[start]"), msg);

function version(cmd, argv, re) {
  const r = spawnSync(...viaShell(cmd, argv), { encoding: "utf8", shell: isWin });
  if (r.error || r.status !== 0) return null;
  const m = re.exec(`${r.stdout}\n${r.stderr}`);
  return m ? m[1] : "unknown";
}

function portInUse(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), resolve(true)));
    s.once("error", () => resolve(false));
  });
}

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (r.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function openBrowser(url) {
  const [cmd, argv] = isWin ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd, argv, { stdio: "ignore", detached: true }).unref();
}

const children = [];
function run(name, cmd, argv, cwd, tint) {
  // LEARNHUB_LOCAL_EXEC lets bash/Docker/kubectl cells run; it is safe because the server listens on 127.0.0.1 only.
  const child = spawn(...viaShell(cmd, argv), { cwd, shell: isWin, detached: !isWin, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "1", LEARNHUB_LOCAL_EXEC: "1", ...(LAN ? { LEARNHUB_LAN: "1" } : {}) } });
  const tag = color(tint, `[${name}]`);
  const pipe = (stream, out) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) out.write(`${tag} ${l}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code) => {
    if (!stopping) warn(`${name} exited${code ? ` with code ${code}` : ""}.`);
  });
  children.push(child);
  return child;
}

// stdin is closed so a "Terminate batch job (Y/N)?" prompt from npx.cmd/mvn.cmd ends at once instead of waiting;
// each whole tree is killed here too, or the real server would keep running after its wrapper exits.
function killTree(child) {
  if (child.exitCode !== null || !child.pid) return;
  if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  }
}

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  say("Stopping everything…");
  children.forEach(killTree);
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

// ---------------------------------------------------------------------------------------------

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor < 20) {
  console.error(`LearnHub needs Node 20 or newer; this is ${process.version}. Install it from https://nodejs.org`);
  process.exit(1);
}
say(`Node ${process.version}`);

const javaVer = version("java", ["-version"], /version "([^"]+)"/);
const javacVer = version("javac", ["-version"], /javac (\S+)/);
const javaMajor = javaVer ? Number(javaVer.split(".")[0]) : 0;
if (!javacVer || javaMajor < 21) {
  warn(javacVer ? `JDK ${javaVer} found, but Java lessons need JDK 21+.` : "No JDK found: Java, Spring, JSP and Hibernate code cells will not run.");
  warn("Install a JDK 21+ (e.g. https://adoptium.net) to enable them. Everything else works.");
} else say(`JDK ${javaVer} (Java lessons enabled)`);

const mvnVer = version("mvn", ["-v"], /Apache Maven (\S+)/);
let lab = !args.has("--no-lab");
if (lab && (!mvnVer || javaMajor < 21)) {
  warn(`Skipping the Spring workbench: it needs ${!mvnVer ? "Maven 3.9+" : "JDK 21+"}. Lessons still work.`);
  lab = false;
}

// Dependencies: install when node_modules is missing or older than package-lock.json.
const lock = path.join(ROOT, "package-lock.json");
const marker = path.join(ROOT, "node_modules", ".package-lock.json");
if (!existsSync(marker) || statSync(lock).mtimeMs > statSync(marker).mtimeMs) {
  say("Installing npm dependencies (first run takes a minute)…");
  const r = spawnSync(...viaShell("npm", ["install"]), { cwd: ROOT, stdio: "inherit", shell: isWin });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const appUrl = `http://localhost:${APP_PORT}`;
const appRunning = await portInUse(APP_PORT);
if (appRunning) {
  warn(`Something is already running on ${appUrl}; using it instead of starting a second LearnHub.`);
  warn("If it was started with `npm run dev`, bash/Docker/kubectl cells stay off; stop it and run `npm start` to enable them.");
} else if (args.has("--prod")) {
  if (!args.has("--prebuilt")) {
    say("Building the production site (about a minute)…");
    const b = spawnSync(...viaShell("npx", ["next", "build"]), { cwd: ROOT, stdio: "inherit", shell: isWin });
    if (b.status !== 0) process.exit(b.status ?? 1);
  }
  run("learnhub", "npx", ["next", "start", "-H", HOST, "-p", String(APP_PORT)], ROOT, "35");
} else {
  // A cache left by an earlier, killed dev server can serve stale client code.
  rmSync(path.join(ROOT, process.env.NEXT_DIST_DIR || ".next", "dev"), { recursive: true, force: true });
  run("learnhub", "npx", ["next", "dev", "-H", HOST, "-p", String(APP_PORT)], ROOT, "35");
}

if (lab) {
  if (await portInUse(LAB_PORT)) warn(`Port ${LAB_PORT} is busy; not starting the Spring workbench.`);
  else {
    say("Starting the Spring workbench (Maven downloads dependencies on first run)…");
    run("spring-lab", "mvn", ["-q", "spring-boot:run"], LAB, "32");
  }
}

say(`Waiting for ${appUrl} …`);
// A light page: the first compile is slow, and polling a heavy page would pile requests up.
if (await waitFor(`http://127.0.0.1:${APP_PORT}/about`, 300_000)) {
  console.log();
  say(color("1", `LearnHub is ready:   ${appUrl}`));
  say(`Roadmap:             ${appUrl}/roadmap`);
  say(`Your notes:          ${appUrl}/notes`);
  if (lab) say(`Spring workbench:    http://localhost:${LAB_PORT}/books  (starting; ready in about 30 s)`);
  if (LAN) {
    const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
    for (const ip of ips) say(`On your phone:       http://${ip}:${APP_PORT}`);
    warn("Network mode: lessons, notes and in-browser runtimes work from other devices; Java, bash, PowerShell, Gradle, Docker and kubectl cells are off.");
  }
  say("Press Ctrl+C to stop everything.");
  console.log();
  if (!args.has("--no-open")) openBrowser(appUrl);
} else {
  warn(`${appUrl} did not answer within 5 minutes; check the log above.`);
}

if (appRunning && !lab) {
  say("Nothing else to start.");
  process.exit(0);
}
