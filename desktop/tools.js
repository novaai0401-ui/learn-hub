// Tool setup for the desktop app. On first launch (and from the Tools menu) it checks what is already on this
// computer and only fetches what is missing:
//   kubectl, kind      single binaries, downloaded into <userData>/tools/bin (no admin rights needed)
//   Git, PowerShell 7, system installs through winget (Windows) or Homebrew (macOS), after the user agrees,
//   Python, Docker     because they need admin rights and Docker Desktop has its own licence; Linux gets guides
//   cluster            a local "learnhub" cluster made with kind, once Docker is running
//   AI lab             per track, a Python virtual environment in <userData>/workbench/ai-lab/<track>/.venv
//                      with that track's pinned requirements.txt (Tools → Set up AI lab)
const { dialog, shell } = require("electron");
const { spawnSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const isWin = process.platform === "win32";
const isMac = process.platform === "darwin";
const exe = (n) => (isWin ? `${n}.exe` : n);
const OS = { win32: "windows", darwin: "darwin", linux: "linux" }[process.platform];
const ARCH = { x64: "amd64", arm64: "arm64" }[process.arch];
const KIND_VERSION = "v0.29.0";
const PF = process.env.ProgramFiles ?? "C:\\Program Files";

/** Folders to put in front of PATH: our tools, plus where the system installers put their programs. */
function toolPaths(data) {
  const dirs = [path.join(data, "tools", "bin")];
  if (isWin) {
    dirs.push(
      path.join(PF, "Docker", "Docker", "resources", "bin"),
      path.join(PF, "PowerShell", "7"),
      path.join(PF, "Git", "cmd"),
      path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Python", "Python312"),
    );
  }
  if (isMac) dirs.push("/Applications/Docker.app/Contents/Resources/bin", "/opt/homebrew/bin", "/usr/local/bin");
  return dirs;
}

function envWith(data) {
  return { ...process.env, PATH: [...toolPaths(data), process.env.PATH ?? ""].join(path.delimiter) };
}

function ok(cmd, args, data, timeout = 15000) {
  const r = spawnSync(cmd, args, { env: envWith(data), timeout, windowsHide: true, stdio: "ignore", shell: false });
  return r.status === 0;
}

/** The Python to use for AI labs: "py -3.12" / "python" on Windows, "python3" elsewhere, or null. */
function findPython(data) {
  const candidates = isWin ? [["py", ["-3.12"]], ["python", []]] : [["python3", []], ["python", []]];
  for (const [cmd, pre] of candidates) {
    const r = spawnSync(cmd, [...pre, "-c", "import sys; print(sys.version_info >= (3, 10))"], {
      env: envWith(data), encoding: "utf8", timeout: 15000, windowsHide: true,
    });
    if (r.status === 0 && r.stdout.trim() === "True") return { cmd, pre };
  }
  return null;
}

const gitBash = () => [path.join(PF, "Git", "bin", "bash.exe"), path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Git", "bin", "bash.exe")].find((p) => fs.existsSync(p));

function status(data) {
  const dockerCli = ok("docker", ["--version"], data);
  return {
    git: isWin ? !!gitBash() && ok("git", ["--version"], data) : ok("git", ["--version"], data),
    pwsh: ok("pwsh", ["-NoProfile", "-Command", "exit 0"], data),
    python: !!findPython(data),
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

// System packages LearnHub can install: winget id (Windows), Homebrew args (macOS), and a guide for the rest.
const PACKAGES = {
  git: { label: "Git (with Git Bash)", why: "bash and Git lessons", winget: "Git.Git", brew: "git", guide: "https://git-scm.com/downloads" },
  pwsh: { label: "PowerShell 7", why: "PowerShell lessons (Windows PowerShell 5.1 works too)", winget: "Microsoft.PowerShell", brew: "--cask powershell", guide: "https://learn.microsoft.com/powershell/scripting/install/installing-powershell" },
  python: { label: "Python 3.12", why: "the real AI scripts in the AI lab", winget: "Python.Python.3.12", brew: "python@3.12", guide: "https://www.python.org/downloads/" },
  dockerCli: { label: "Docker Desktop", why: "Dockerfile and Kubernetes lessons; free for personal use, education and small businesses, paid for larger companies", winget: "Docker.DockerDesktop", brew: "--cask docker", guide: "https://docs.docker.com/get-started/get-docker/" },
};

/** Opens a visible console that installs the given packages one after another, so the user sees each prompt. */
function installPackages(keys) {
  const done = "Done. Close this window, then use LearnHub's Tools menu: Check and install tools.";
  if (isWin && ok("winget", ["--version"], "")) {
    const steps = keys.map((k) => `winget install -e --id ${PACKAGES[k].winget} --accept-package-agreements --accept-source-agreements`);
    spawn("cmd.exe", ["/c", "start", "LearnHub - installing tools", "cmd", "/k", `${steps.join(" & ")} & echo. & echo ${done}`], { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  if (isMac && ok("brew", ["--version"], "")) {
    const steps = keys.map((k) => `brew install ${PACKAGES[k].brew}`).join("; ");
    spawn("osascript", ["-e", `tell application "Terminal" to do script "${steps}; echo '${done}'"`], { detached: true, stdio: "ignore" }).unref();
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
        : "Check that Docker is running, then try Tools → Check and install tools again.",
    }),
  );
}

/**
 * Checks every tool and installs what is missing. `quiet` (first launch) skips the summary when nothing changed.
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

  // System installs: one question for everything missing, then one installer window.
  const missing = Object.keys(PACKAGES).filter((k) => !s[k]);
  if (missing.length) {
    const list = missing.map((k) => `• ${PACKAGES[k].label}: ${PACKAGES[k].why}`).join("\n");
    const { response } = await dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Install all", "Open download pages", "Not now"],
      defaultId: 0,
      cancelId: 2,
      message: "Some tools LearnHub uses are not installed",
      detail: `${list}\n\nLearnHub can install them for you. Windows will ask for administrator rights for each one. Everything else in LearnHub works without them.`,
    });
    if (response === 0 && installPackages(missing)) {
      notes.push(`Installing ${missing.map((k) => PACKAGES[k].label).join(", ")} in a separate window. When it finishes, restart LearnHub (and start Docker Desktop if it was installed), then run Tools → Check and install tools again to finish Kubernetes.`);
    } else if (response === 0 || response === 1) {
      if (response === 0) notes.push("Automatic install is not available here (no winget or Homebrew); opened the download pages.");
      for (const k of missing) shell.openExternal(PACKAGES[k].guide);
    }
  } else if (!s.dockerRunning) {
    notes.push("Docker is installed but not running. Start Docker Desktop, then run this check again to create the Kubernetes cluster.");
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
    line("Git and Git Bash", s.git),
    line("PowerShell 7", s.pwsh),
    line("Python 3.10+", s.python),
    line("Docker installed", s.dockerCli),
    line("Docker running", s.dockerRunning),
    line("kubectl", s.kubectl),
    line("kind", s.kind),
    line("Kubernetes cluster reachable", s.cluster),
  ].join("\n");
  if (quiet && notes.length === 0) return s;
  await dialog.showMessageBox(win, { message: "LearnHub tools", detail: `${summary}${notes.length ? `\n\n${notes.join("\n")}` : ""}` });
  return s;
}

/** The AI lab folders shipped with the app (each has a requirements.txt). */
function aiLabs(data) {
  const root = path.join(data, "workbench", "ai-lab");
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, "requirements.txt")));
}

/** Creates <lab>/.venv and installs the lab's requirements in a visible console, installing Python first if needed. */
async function setupAiLab(data, win, lab) {
  const dir = path.join(data, "workbench", "ai-lab", lab);
  const py = findPython(data);
  if (!py) {
    const { response } = await dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Install Python", "Not now"],
      message: "Python is not installed",
      detail: "The AI lab runs real libraries (PyTorch, LangChain, MCP...) in Python 3.10 or newer. Install Python 3.12 now, then choose this lab again.",
    });
    if (response === 0 && !installPackages(["python"])) shell.openExternal(PACKAGES.python.guide);
    return;
  }
  const venvPy = isWin ? path.join(dir, ".venv", "Scripts", "python.exe") : path.join(dir, ".venv", "bin", "python");
  const q = (a) => `"${a}"`;
  const steps = [
    `${py.cmd} ${py.pre.join(" ")} -m venv ${q(path.join(dir, ".venv"))}`,
    `${q(venvPy)} -m pip install --upgrade pip`,
    `${q(venvPy)} -m pip install -r ${q(path.join(dir, "requirements.txt"))}`,
  ];
  const activate = isWin ? `.venv\\Scripts\\activate` : `source .venv/bin/activate`;
  const msg = `The ${lab} lab is ready. In this folder run: ${activate}  then see README for the scripts.`;
  if (isWin) {
    // Verbatim: Node's default quoting (\") is not something cmd.exe understands.
    const inner = `cd /d ${q(dir)} & ${steps.join(" && ")} && echo. && echo ${msg}`;
    spawn("cmd.exe", ["/c", `start "LearnHub - AI lab: ${lab}" cmd /k "${inner}"`], { detached: true, stdio: "ignore", env: envWith(data), windowsVerbatimArguments: true }).unref();
  } else if (isMac) {
    spawn("osascript", ["-e", `tell application "Terminal" to do script "cd '${dir}' && ${steps.join(" && ").replace(/"/g, "'")} && echo '${msg}'"`], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("x-terminal-emulator", ["-e", "bash", "-c", `cd '${dir}' && ${steps.join(" && ").replace(/"/g, "'")} && echo '${msg}'; exec bash`], { detached: true, stdio: "ignore" }).unref();
  }
  await dialog.showMessageBox(win, {
    message: `Setting up the ${lab} AI lab`,
    detail: `A terminal window is creating a Python environment and installing the packages. Some labs download several GB (PyTorch). The scripts need what each README says: an API key, a local Ollama model or a GPU.\n\nFolder: ${dir}`,
  });
}

const checkedBefore = (data) => fs.existsSync(path.join(data, "tools", ".checked"));

module.exports = { setupTools, setupAiLab, aiLabs, toolPaths, checkedBefore, status, findPython };
