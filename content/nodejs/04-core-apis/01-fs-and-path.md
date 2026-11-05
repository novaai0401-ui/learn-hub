---
title: "fs and path: three API styles and the traps"
description: Sync, callback and promise fs APIs, when each is acceptable, path joining vs resolving, and path traversal.
minutes: 13
objectives:
  - Choose between fs sync, callback and promises APIs
  - Explain why readFile on large files and existsSync-then-open are wrong
  - Use path.join, path.resolve and path.normalize correctly and block path traversal
---

## Explain it like I'm 10

fs is Node's module for working with files, and path is for building file paths correctly. fs comes in three styles: synchronous (wait right here), callback (call me when done) and promise (await it). Each fits different situations. path helps join folder names properly. A common security bug lets users trick your code into reading files outside the intended folder.

Think of a library. Synchronous is standing at the desk until the book arrives, blocking the queue. Callback is leaving your number. Promise is getting a ticket you can wait on. path is writing the shelf address correctly.

Example: path.join("files", "../secret.txt") gives "secret.txt", outside the files folder. If a user sends "../secret.txt", you must check the final path is still inside the allowed folder.

**Words to know**
- **fs**: the file system module.
- **Sync / callback / promise APIs**: three ways to call the same operations.
- **path.join**: joins segments into a path.
- **path.resolve**: builds an absolute path from segments.
- **Path traversal**: using ../ to escape an allowed directory.

## Three styles, one implementation

```js
import fs from "node:fs";
import { readFile, writeFile, open } from "node:fs/promises";

const a = fs.readFileSync("config.json", "utf8");               // blocks the event loop
fs.readFile("config.json", "utf8", (err, data) => { /* ... */ }); // error-first callback, thread pool
const c = await readFile("config.json", "utf8");                 // promise, thread pool
```

| Style | Where it is fine |
|---|---|
| `*Sync` | startup (loading config, certificates), CLIs, build scripts. **Never** in a request handler |
| callback | legacy code, hot paths where you want to avoid promise allocation (rarely matters) |
| `fs/promises` | default for application code; `FileHandle` objects from `open()` must be closed (`await using fh = await open(...)` in Node 24+ with explicit resource management, or `try/finally`) |

## Traps

1. **`readFile` on big files** loads the whole file into memory (max ~2 GiB for one Buffer, and you will OOM earlier under concurrency). Stream instead: `fs.createReadStream` + `pipeline`.
2. **Check-then-act races (TOCTOU)**: `if (existsSync(p)) fs.readFileSync(p)` can fail anyway and is a security bug for permission checks. Just do the operation and handle `ENOENT`:

```js
try { return JSON.parse(await readFile(p, "utf8")); }
catch (e) { if (e.code === "ENOENT") return defaults; throw e; }
```

3. **Non-atomic writes**: a crash mid-`writeFile` leaves a truncated file. Write to `file.tmp` then `rename()` (atomic on the same filesystem).
4. **Relative paths resolve against `process.cwd()`**, not the source file. Use `import.meta.dirname` / `__dirname`.
5. **`fs.watch`** is platform-dependent and can fire twice; use chokidar-like debouncing or rely on `--watch` for dev.

Error codes worth knowing: `ENOENT` (no such file), `EACCES`/`EPERM` (permission), `EEXIST`, `EISDIR`, `EMFILE` (too many open files: you are leaking descriptors or opening thousands in parallel; bound concurrency), `ENOSPC`.

## path: join vs resolve

* `path.join(...parts)` concatenates with the separator and normalises (`..`, `.`, duplicate slashes). Result may be relative.
* `path.resolve(...parts)` processes right to left until it builds an **absolute** path; an absolute segment resets everything to its left; falls back to `cwd`.
* `path.posix` / `path.win32` for explicit platform behaviour; URLs are not paths (`fileURLToPath`).

```js run
// A faithful POSIX implementation of normalize/join/resolve (what path.posix does).
function normalize(p) {
  const abs = p.startsWith("/"); const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") { if (out.length && out.at(-1) !== "..") out.pop(); else if (!abs) out.push(".."); }
    else out.push(seg);
  }
  const s = (abs ? "/" : "") + out.join("/");
  return s || (abs ? "/" : ".");
}
const join = (...parts) => normalize(parts.filter(Boolean).join("/"));
function resolve(cwd, ...parts) {
  let acc = "";
  for (let i = parts.length - 1; i >= 0 && !acc.startsWith("/"); i--) acc = parts[i] + (acc ? "/" + acc : "");
  if (!acc.startsWith("/")) acc = cwd + "/" + acc;
  return normalize(acc);
}
console.log(join("/srv/app", "uploads", "../logs", "a.txt"));
console.log(join("uploads", "/etc/passwd"));                 // join does NOT reset on absolute
console.log(resolve("/srv/app", "uploads", "/etc/passwd"));  // resolve DOES
console.log(resolve("/srv/app", "uploads", "../../etc/x"));
```

## Path traversal

`GET /files?name=../../etc/passwd` with `path.join(UPLOADS, name)` escapes the directory. The correct check resolves first and then verifies the prefix **with a trailing separator** (otherwise `/srv/uploads-evil` passes a `startsWith("/srv/uploads")` check).

```js exercise id=path-traversal
// Implement safePath(base, userPath): resolve userPath against base and return the result,
// or the string "REJECTED" if it is not inside base. Use the resolve() above.
function normalize(p) {
  const abs = p.startsWith("/"); const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") { if (out.length && out.at(-1) !== "..") out.pop(); else if (!abs) out.push(".."); }
    else out.push(seg);
  }
  const s = (abs ? "/" : "") + out.join("/");
  return s || (abs ? "/" : ".");
}
function resolve(cwd, ...parts) {
  let acc = "";
  for (let i = parts.length - 1; i >= 0 && !acc.startsWith("/"); i--) acc = parts[i] + (acc ? "/" + acc : "");
  if (!acc.startsWith("/")) acc = cwd + "/" + acc;
  return normalize(acc);
}
function safePath(base, userPath) {
  // TODO
  return resolve("/", base, userPath);
}
const base = "/srv/uploads";
for (const p of ["avatar.png", "a/../b.png", "../../etc/passwd", "/etc/passwd", "../uploads-evil/x"])
  console.log(`${p} -> ${safePath(base, p)}`);
```

```text expect id=path-traversal
avatar.png -> /srv/uploads/avatar.png
a/../b.png -> /srv/uploads/b.png
../../etc/passwd -> REJECTED
/etc/passwd -> REJECTED
../uploads-evil/x -> REJECTED
```

```js solution id=path-traversal
function normalize(p) {
  const abs = p.startsWith("/"); const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") { if (out.length && out.at(-1) !== "..") out.pop(); else if (!abs) out.push(".."); }
    else out.push(seg);
  }
  const s = (abs ? "/" : "") + out.join("/");
  return s || (abs ? "/" : ".");
}
function resolve(cwd, ...parts) {
  let acc = "";
  for (let i = parts.length - 1; i >= 0 && !acc.startsWith("/"); i--) acc = parts[i] + (acc ? "/" + acc : "");
  if (!acc.startsWith("/")) acc = cwd + "/" + acc;
  return normalize(acc);
}
function safePath(base, userPath) {
  const root = resolve("/", base);
  const full = resolve("/", root, userPath);
  return full.startsWith(root + "/") ? full : "REJECTED";
}
const base = "/srv/uploads";
for (const p of ["avatar.png", "a/../b.png", "../../etc/passwd", "/etc/passwd", "../uploads-evil/x"])
  console.log(`${p} -> ${safePath(base, p)}`);
```

In real code also reject NUL bytes, and consider symlinks inside the directory (`fs.realpath` the result before checking).

## Interview check

**Q: When is `readFileSync` acceptable?**
> At startup or in CLIs and build scripts, where blocking does not affect concurrent requests. Never in a request path: it blocks the event loop for every client.

**Q: Why is `existsSync` followed by `readFile` an anti-pattern?**
> Time-of-check to time-of-use race: the file can change between the calls. Do the operation and handle `ENOENT`; for security checks it is exploitable.

**Q: `path.join` vs `path.resolve`?**
> `join` concatenates and normalises, can return relative paths and treats an absolute segment as just another segment. `resolve` builds an absolute path from right to left, resetting at an absolute segment and falling back to `cwd`.

**Q: How do you prevent path traversal on a file download endpoint?**
> Resolve the user path against the base, `realpath` it, and check it starts with `base + path.sep`. Better still, never use user input as a path: map an ID to a stored filename.

**Q: You see `EMFILE` in production. What is happening?**
> The process hit its open file descriptor limit: leaked handles (unclosed FileHandles/sockets) or unbounded parallel opens. Close handles, bound concurrency (p-limit), and check `ulimit -n`.
