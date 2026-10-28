// LearnHub desktop: runs the LearnHub server with Electron's own Node and a bundled JDK 21 + Maven,
// so nothing has to be installed. Everything the app writes (notes, caches, the Spring workbench copy,
// the Maven repository) lives in the user-data folder, because the installed app folder is read-only.
const { app, BrowserWindow, Menu, shell, dialog } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { setupTools, setupAiLab, aiLabs, toolPaths, checkedBefore } = require("./tools");

const isWin = process.platform === "win32";
const RES = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build");
const SERVER_DIR = path.join(RES, "server");
const RUNTIME = path.join(RES, "runtime");
const DATA = app.getPath("userData");

let server = null;
let lab = null;
let port = 0;
let lan = false;
let win = null;

function freePort(preferred) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => {
      const t = net.createServer();
      t.listen(0, "127.0.0.1", () => {
        const p = t.address().port;
        t.close(() => resolve(p));
      });
    });
    s.listen(preferred, "127.0.0.1", () => s.close(() => resolve(preferred)));
  });
}

/** First launch: copy the writable parts (workbench, Maven repository) out of the read-only install. */
function prepareData() {
  for (const [from, to] of [
    [path.join(RES, "workbench"), path.join(DATA, "workbench")],
    [path.join(RUNTIME, "m2"), path.join(DATA, "m2")],
  ]) {
    const marker = path.join(to, ".learnhub-version");
    if (fs.existsSync(marker) && fs.readFileSync(marker, "utf8") === app.getVersion()) continue;
    if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true, force: true });
    fs.mkdirSync(to, { recursive: true });
    fs.writeFileSync(marker, app.getVersion());
  }
  // "learnhub-cache", not "cache": Windows is case-insensitive and Electron already owns "Cache".
  for (const d of ["notes", "learnhub-cache", path.join("tools", "bin")]) fs.mkdirSync(path.join(DATA, d), { recursive: true });
}

function runtimeEnv() {
  const jdk = path.join(RUNTIME, "jdk");
  const maven = path.join(RUNTIME, "maven");
  const bins = [path.join(jdk, "bin"), path.join(maven, "bin")].filter((p) => fs.existsSync(p));
  return {
    ...process.env,
    ...(fs.existsSync(jdk) ? { JAVA_HOME: jdk } : {}),
    PATH: [...bins, ...toolPaths(DATA), process.env.PATH ?? ""].join(path.delimiter),
    MAVEN_OPTS: `-Dmaven.repo.local=${path.join(DATA, "m2")}`,
    LEARNHUB_NOTES_DIR: path.join(DATA, "notes"),
    LEARNHUB_CACHE_DIR: path.join(DATA, "learnhub-cache"),
    LEARNHUB_LAB_DIR: path.join(DATA, "workbench", "spring-lab"),
    LEARNHUB_LOCAL_EXEC: "1",
    ...(lan ? { LEARNHUB_LAN: "1" } : {}),
    NEXT_TELEMETRY_DISABLED: "1",
  };
}

function killTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  }
}

async function startServer() {
  port = await freePort(3000);
  server = spawn(process.execPath, [path.join(SERVER_DIR, "server.js")], {
    cwd: SERVER_DIR,
    env: { ...runtimeEnv(), ELECTRON_RUN_AS_NODE: "1", PORT: String(port), HOSTNAME: lan ? "0.0.0.0" : "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: !isWin,
    windowsHide: true,
  });
  const log = fs.createWriteStream(path.join(DATA, "server.log"), { flags: "w" });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) {
    try {
      const r = await fetch(`${url}/about`, { signal: AbortSignal.timeout(30000) });
      if (r.ok) return url;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`LearnHub did not start. See ${path.join(DATA, "server.log")}`);
}

function startLab() {
  if (lab && lab.exitCode === null) return shell.openExternal("http://localhost:8080/books");
  const mvn = isWin ? "mvn.cmd" : "mvn";
  lab = spawn(mvn, ["-q", "-o", "spring-boot:run"], {
    cwd: path.join(DATA, "workbench", "spring-lab"),
    env: runtimeEnv(),
    shell: isWin,
    stdio: ["ignore", "pipe", "pipe"],
    detached: !isWin,
    windowsHide: true,
  });
  const log = fs.createWriteStream(path.join(DATA, "workbench.log"), { flags: "w" });
  lab.stdout.pipe(log);
  lab.stderr.pipe(log);
  dialog.showMessageBox(win, {
    message: "Starting the Spring workbench",
    detail: "It is ready in about 30 seconds at http://localhost:8080/books. Labs run with `mvn test` inside the workbench folder (Help → Open data folder).",
  });
}

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
}

async function restart(withLan) {
  lan = withLan;
  killTree(server);
  const url = await startServer();
  await win.loadURL(url);
  buildMenu();
  if (lan) {
    dialog.showMessageBox(win, {
      message: "Phone access is on",
      detail: `On a phone on the same Wi-Fi, open:\n${lanAddresses().join("\n")}\n\nThen use "Add to Home Screen". Lessons, notes and in-browser runtimes work there; Java, shell, Docker and kubectl cells are off while phone access is on.`,
    });
  }
}

function buildMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
      { role: "fileMenu" },
      { role: "editMenu" },
      {
        label: "View",
        submenu: [
          { label: "Home", click: () => win.loadURL(`http://127.0.0.1:${port}/`) },
          { label: "Roadmap", click: () => win.loadURL(`http://127.0.0.1:${port}/roadmap`) },
          { label: "Sandbox", click: () => win.loadURL(`http://127.0.0.1:${port}/playground/python`) },
          { label: "My notes", click: () => win.loadURL(`http://127.0.0.1:${port}/notes`) },
          { type: "separator" },
          { role: "reload" },
          { role: "toggleDevTools" },
          { role: "togglefullscreen" },
        ],
      },
      {
        label: "Tools",
        submenu: [
          { label: "Start Spring workbench", click: startLab },
          { label: "Check and install tools (Git, PowerShell 7, Python, Docker, Kubernetes)…", click: () => setupTools(DATA, win) },
          {
            label: "Set up AI lab",
            submenu: aiLabs(DATA).length
              ? aiLabs(DATA).map((lab) => ({ label: lab, click: () => setupAiLab(DATA, win, lab) }))
              : [{ label: "No AI labs found", enabled: false }],
          },
          { label: lan ? "Turn phone access off" : "Allow phone access (same Wi-Fi)", click: () => restart(!lan) },
        ],
      },
      {
        label: "Help",
        submenu: [
          { label: "Open data folder (notes, workbench, logs)", click: () => shell.openPath(DATA) },
          { label: "Project on GitHub", click: () => shell.openExternal("https://github.com/novaai0401-ui/learn-hub") },
        ],
      },
    ]),
  );
}

app.whenReady().then(async () => {
  win = new BrowserWindow({ width: 1360, height: 900, title: "LearnHub", show: false, autoHideMenuBar: false });
  // Links to other sites open in the normal browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) shell.openExternal(url);
    return { action: url.startsWith(`http://127.0.0.1:${port}`) ? "allow" : "deny" };
  });
  try {
    prepareData();
    const url = await startServer();
    buildMenu();
    await win.loadURL(url);
    win.show();
    // First launch only: fetch kubectl/kind if missing, offer Git, PowerShell 7, Python and Docker, then a cluster.
    if (!checkedBefore(DATA)) setupTools(DATA, win, { quiet: true }).catch(() => {});
  } catch (e) {
    dialog.showErrorBox("LearnHub could not start", String(e instanceof Error ? e.message : e));
    app.quit();
  }
});

function stopAll() {
  killTree(server);
  killTree(lab);
}
app.on("before-quit", stopAll);
app.on("window-all-closed", () => app.quit());
process.on("exit", stopAll);
