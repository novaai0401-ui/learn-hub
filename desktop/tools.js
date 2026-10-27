// Docker and Kubernetes setup for the desktop app. On first launch (and from Tools → Set up Docker &
// Kubernetes) it checks what is already on this computer and only fetches what is missing:
//   kubectl, kind   single binaries, downloaded into <userData>/tools/bin (no admin rights needed)
//   Docker          Docker Desktop on Windows (winget) or macOS (Homebrew), after the user agrees,
//                   because it needs admin rights and has its own licence; Linux gets the install guide
//   cluster         a local "learnhub" cluster made with kind, once Docker is running
const { dialog, shell } = require("electron");
const { spawnSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const isWin = process.platform === "win32";
const exe = (n) => (isWin ? `${n}.exe` : n);
const OS = { win32: "windows", darwin: "darwin", linux: "linux" }[process.platform];
const ARCH = { x64: "amd64", arm64: "arm64" }[process.arch];
const KIND_VERSION = "v0.29.0";

/** Folders to put in front of PATH: our tools, plus where Docker Desktop installs its CLI. */
function toolPaths(data) {
  const dirs = [path.join(data, "tools", "bin")];
  if (isWin) dirs.push(path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Docker", "Docker", "resources", "bin"));
  if (process.platform === "darwin") dirs.push("/Applications/Docker.app/Contents/Resources/bin", "/opt/homebrew/bin", "/usr/local/bin");
  return dirs;
}

function envWith(data) {
  return { ...process.env, PATH: [...toolPaths(data), process.env.PATH ?? ""].join(path.delimiter) };
}

function ok(cmd, args, data, timeout = 15000) {
  const r = spawnSync(cmd, args, { env: envWith(data), timeout, windowsHide: true, stdio: "ignore", shell: false });
  return r.status === 0;
}

function status(data) {
  const dockerCli = ok("docker", ["--version"], data);
  return {
    dockerCli,
    dockerRunning: dockerCli && ok("docker", ["info"], data, 20000),
    kubectl: ok("kubectl", ["version", "--client"], data),
    kind: ok("kind", ["version"], data),
    cluster: ok("kubectl", ["cluster-info", "--request-timeout=4s"], data, 20000),
  };
}

async function download(url, file) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  if (!isWin) fs.chmodSync(file, 0o755);
}

async function getKubectl(data) {
  const v = (await (await fetch("https://dl.k8s.io/release/stable.txt")).text()).trim();
  await download(`https://dl.k8s.io/release/${v}/bin/${OS}/${ARCH}/${exe("kubectl")}`, path.join(data, "tools", "bin", exe("kubectl")));
}

async function getKind(data) {
  await download(`https://kind.sigs.k8s.io/dl/${KIND_VERSION}/kind-${OS}-${ARCH}`, path.join(data, "tools", "bin", exe("kind")));
}

/** Starts the Docker Desktop installer in a visible console so the user sees progress and the UAC prompt. */
function installDocker() {
  if (isWin) {
    if (!ok("winget", ["--version"], "")) return false;
    spawn("cmd.exe", ["/c", "start", "LearnHub - installing Docker Desktop", "cmd", "/k",
      "winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements && echo. && echo Docker Desktop installed. Start it, then use LearnHub's Tools menu: Set up Docker and Kubernetes."],
      { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  if (process.platform === "darwin" && ok("brew", ["--version"], "")) {
    spawn("osascript", ["-e", 'tell application "Terminal" to do script "brew install --cask docker && open -a Docker"'], { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  return false;
}

function createCluster(data, win) {
  const child = spawn("kind", ["create", "cluster", "--name", "learnhub"], { env: envWith(data), windowsHide: true, stdio: "ignore" });
  child.on("exit", (code) =>
    dialog.showMessageBox(win, {
      message: code === 0 ? "Kubernetes cluster ready" : "Creating the cluster failed",
      detail: code === 0
        ? "The local cluster \"learnhub\" is running in Docker. Kubernetes YAML cells now run kubectl apply against it."
        : "Check that Docker is running, then try Tools → Set up Docker & Kubernetes again.",
    }),
  );
}

/**
 * Checks and installs what is missing. `quiet` (first launch) skips the summary when everything is present.
 * Writes <userData>/tools/.checked so the automatic check runs only once.
 */
async function setupTools(data, win, { quiet = false } = {}) {
  fs.mkdirSync(path.join(data, "tools"), { recursive: true });
  fs.writeFileSync(path.join(data, "tools", ".checked"), new Date().toISOString());
  const notes = [];
  let s = status(data);

  // Small tools first: no admin rights, no licence prompt.
  for (const [name, have, get] of [["kubectl", s.kubectl, getKubectl], ["kind", s.kind, getKind]]) {
    if (have) continue;
    try {
      await get(data);
      notes.push(`Downloaded ${name}.`);
    } catch (e) {
      notes.push(`Could not download ${name}: ${e.message}`);
    }
  }
  s = status(data);

  if (!s.dockerCli) {
    const { response } = await dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Install Docker Desktop", "Open download page", "Not now"],
      defaultId: 0,
      cancelId: 2,
      message: "Docker is not installed",
      detail:
        "Dockerfile and Kubernetes cells need Docker. Docker Desktop needs administrator rights (Windows will ask) and is free for personal use, education and small businesses; larger companies need a paid subscription. Install it now?",
    });
    if (response === 0 && !installDocker()) {
      notes.push("Automatic install is not available here; opened the Docker download page.");
      shell.openExternal("https://docs.docker.com/get-started/get-docker/");
    } else if (response === 0) {
      notes.push("Docker Desktop is installing in a separate window. When it is done, start Docker Desktop and run Tools → Set up Docker & Kubernetes again to create the cluster.");
    } else if (response === 1) shell.openExternal("https://docs.docker.com/get-started/get-docker/");
  } else if (!s.dockerRunning) {
    notes.push("Docker is installed but not running. Start Docker Desktop, then run this setup again to create the Kubernetes cluster.");
  } else if (!s.cluster && s.kind) {
    const { response } = await dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Create cluster", "Not now"],
      message: "Create a local Kubernetes cluster?",
      detail: "LearnHub can create a small cluster named \"learnhub\" inside Docker with kind (about 1 GB download, a minute or two).",
    });
    if (response === 0) {
      createCluster(data, win);
      notes.push("Creating the cluster in the background; you will get a message when it is ready.");
    }
  }

  s = status(data);
  const line = (label, v) => `${v ? "✓" : "✗"} ${label}`;
  const summary = [
    line("Docker installed", s.dockerCli),
    line("Docker running", s.dockerRunning),
    line("kubectl", s.kubectl),
    line("kind", s.kind),
    line("Kubernetes cluster reachable", s.cluster),
  ].join("\n");
  if (quiet && notes.length === 0) return s;
  await dialog.showMessageBox(win, { message: "Docker & Kubernetes", detail: `${summary}${notes.length ? `\n\n${notes.join("\n")}` : ""}` });
  return s;
}

const checkedBefore = (data) => fs.existsSync(path.join(data, "tools", ".checked"));

module.exports = { setupTools, toolPaths, checkedBefore, status };
