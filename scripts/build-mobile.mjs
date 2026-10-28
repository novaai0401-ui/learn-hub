// Builds the static export the Android app ships (into out/): every lesson, the roadmap, notes and the
// in-browser runtimes, with no server. Route handlers cannot be exported, so src/app/api is moved aside for
// the build and always put back. Java and shell cells say they need the desktop app; notes use localStorage.
import { spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = path.join(ROOT, "src", "app", "api");
const PARKED = path.join(ROOT, ".mobile-api-parked");

if (existsSync(PARKED)) {
  // A previous build was killed before it could restore the routes.
  if (existsSync(API)) throw new Error(`Both ${API} and ${PARKED} exist; restore the routes by hand.`);
  renameSync(PARKED, API);
}

rmSync(path.join(ROOT, "out"), { recursive: true, force: true });
renameSync(API, PARKED);
let status = 1;
try {
  const r = spawnSync("npx", ["next", "build"], {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, LEARNHUB_EXPORT: "1", NEXT_PUBLIC_LEARNHUB_STATIC: "1", NEXT_DIST_DIR: "out" },
  });
  status = r.status ?? 1;
} finally {
  renameSync(PARKED, API);
}
if (status !== 0) process.exit(status);
console.log(`[mobile] static export ready in ${path.join(ROOT, "out")}`);
