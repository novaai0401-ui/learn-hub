// Copies the static export (out/, from `npm run mobile:build`) into the APK's assets as assets/www.
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, "..", "out");
const WWW = path.join(HERE, "app", "src", "main", "assets", "www");

if (!existsSync(path.join(OUT, "index.html"))) throw new Error("out/index.html missing: run `npm run mobile:build` first");
rmSync(WWW, { recursive: true, force: true });
cpSync(OUT, WWW, { recursive: true });
console.log(`[android] assets copied to ${WWW}`);
