---
title: Build cache rules and layer ordering
description: Exactly how BuildKit decides a step is cached, why one changed file can rebuild everything after it, and how to order a Node Dockerfile.
minutes: 16
objectives:
  - State the cache-key rules for RUN, COPY/ADD, ARG and the parent chain
  - Simulate cache invalidation for a Dockerfile and a set of changed files
  - Order instructions so dependency installs survive source edits
---

## Explain it like I'm 10

Docker remembers the result of each build step. If a step and everything before it are unchanged, Docker reuses the saved result instead of redoing it. Once a step changes, every step after it runs again, so order matters.

Think of building a tower of blocks. If you need to swap the third block, you must rebuild everything above it, even blocks that did not change. So put the blocks you rarely change at the bottom.

Tiny example: a Node Dockerfile copies package.json, runs npm ci, then copies the source code. Changing one line of code only redoes the steps from COPY . . onward; npm ci stays cached. If you copied all the source before npm ci, every code change would reinstall every package, which can take minutes.

**Words to know**
- **Build cache**: saved results of earlier build steps.
- **Cache hit / miss**: reused, or rebuilt.
- **Invalidation**: when a change forces steps to rebuild.
- **Layer ordering**: arranging steps from least to most often changed.
- **BuildKit**: Docker's modern build engine.
- **Checksum**: a fingerprint of file contents used to decide whether COPY changed.

## The rules

For each instruction, the builder looks for a cached result whose **parent** is the same cached step and whose key
matches:

1. **Parent chain**: once a step misses, **every later step in that stage misses** (no going back to cache).
2. **RUN**: the key is the **command string** (plus env/args in effect). The builder does not look at what the
   command would download. `RUN npm ci` stays cached even if the registry has new versions; `RUN apt-get update`
   stays cached for months.
3. **COPY / ADD**: the key includes a **checksum of the copied files' content** (and modes). mtimes are ignored.
   Changing any file matched by the source invalidates that step.
4. **ARG / build args**: changing a build-arg value misses the cache at the first instruction that **uses** it.
5. `--no-cache` disables everything; `--no-cache-filter=stage` targets one stage.
6. In multi-stage builds each stage has its own chain, and stages the target does not depend on are skipped (BuildKit).

## Ordering: least-changing first

```dockerfile
# BAD: any source edit re-runs npm ci (minutes)
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build

# GOOD: manifests first, source last
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
```

The same pattern for Maven: `COPY pom.xml .` then `RUN mvn -B dependency:go-offline`, then `COPY src ./src`. For
Gradle copy `settings.gradle`, `build.gradle` and the wrapper first.

## Simulation: layer-cache invalidation

The model: each instruction is `{ op, args }`. COPY steps list their source globs. Given the previously cached
build, the set of changed files, and changed build args, decide HIT or MISS per step.

```js setup
function globToRe(g) {
  if (g === ".") return /.*/;
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + "(/.*)?$");
}
function simulateCache(steps, { changedFiles = [], changedArgs = [], ignored = [] } = {}) {
  let broken = false; const out = [];
  const ignoredRe = ignored.map(globToRe);
  const relevant = changedFiles.filter((f) => !ignoredRe.some((re) => re.test(f)));
  for (const s of steps) {
    let reason = null;
    if (broken) reason = "parent changed";
    else if (s.op === "COPY" && !s.from) {
      const hit = relevant.find((f) => s.src.some((g) => globToRe(g).test(f)));
      if (hit) reason = `content of ${hit} changed`;
    } else if ((s.uses || []).some((a) => changedArgs.includes(a))) {
      reason = `build arg ${(s.uses || []).find((a) => changedArgs.includes(a))} changed`;
    }
    if (reason) broken = true;
    out.push(`${reason ? "MISS" : "HIT "} ${s.text}${reason ? "   (" + reason + ")" : ""}`);
  }
  return out;
}
const goodNode = [
  { op: "FROM", text: "FROM node:22-slim" },
  { op: "WORKDIR", text: "WORKDIR /app" },
  { op: "COPY", src: ["package.json", "package-lock.json"], text: "COPY package*.json ./" },
  { op: "RUN", text: "RUN npm ci" },
  { op: "COPY", src: ["."], text: "COPY . ." },
  { op: "RUN", text: "RUN npm run build", uses: ["NEXT_PUBLIC_API_URL"] },
];
const badNode = [
  { op: "FROM", text: "FROM node:22-slim" },
  { op: "WORKDIR", text: "WORKDIR /app" },
  { op: "COPY", src: ["."], text: "COPY . ." },
  { op: "RUN", text: "RUN npm ci" },
  { op: "RUN", text: "RUN npm run build" },
];
```

```js run
console.log("-- good order, edited a component --");
simulateCache(goodNode, { changedFiles: ["src/app/page.tsx"] }).forEach((l) => console.log(l));
console.log("-- bad order, edited a component --");
simulateCache(badNode, { changedFiles: ["src/app/page.tsx"] }).forEach((l) => console.log(l));
console.log("-- good order, added a dependency --");
simulateCache(goodNode, { changedFiles: ["package.json", "package-lock.json"] }).forEach((l) => console.log(l));
```

Simplified: real keys hash file content and metadata per step; `FROM` misses when the base digest changes; RUN
keys also include the environment. The "HIT on unchanged command" behaviour for RUN is faithful.

## Exercise: README edits and .dockerignore

A developer edits only `README.md` and `.git/HEAD`. Run the **good** Dockerfile with these changes twice: without an
ignore list, then with `ignored: [".git", "*.md"]`. Print only the number of MISS steps for each run as `a,b`.

```js exercise id=cache-ignore
const changed = ["README.md", ".git/HEAD"];
// TODO: count MISS lines in simulateCache(goodNode, ...)
console.log("0,0");
```

```text expect id=cache-ignore
2,0
```

```js solution id=cache-ignore
const changed = ["README.md", ".git/HEAD"];
const misses = (r) => r.filter((l) => l.startsWith("MISS")).length;
const a = misses(simulateCache(goodNode, { changedFiles: changed }));
const b = misses(simulateCache(goodNode, { changedFiles: changed, ignored: [".git", "*.md"] }));
console.log(`${a},${b}`);
```

## Exercise: first miss

For the good Dockerfile, print the text of the **first** MISS step when only the build arg `NEXT_PUBLIC_API_URL`
changes.

```js exercise id=first-miss
// TODO
```

```text expect id=first-miss
RUN npm run build
```

```js solution id=first-miss
const first = simulateCache(goodNode, { changedArgs: ["NEXT_PUBLIC_API_URL"] }).find((l) => l.startsWith("MISS"));
console.log(first.slice(5).split("   (")[0]);
```

## Interview check

**Q: How does Docker decide whether a RUN step is cached?**
> Same parent step and the same instruction string (with its build args and env). It never inspects what the command
> fetches, so `RUN apt-get update` or `RUN npm ci` stays cached until the line, a build arg it uses, or an earlier step changes.

**Q: And COPY?**
> The key includes a content checksum of every file the source matches. Change one byte in any matched file and the
> COPY and everything after it rebuild. mtimes do not matter.

**Q: Your CI build reinstalls node_modules on every commit. What do you check?**
> Ordering (`COPY . .` before `npm ci`), files that change every commit landing in the context (`.git`, build output,
> logs) without `.dockerignore`, and whether CI has any cache at all (ephemeral runners need `--cache-from`/registry cache).

**Q: How do you force fresh OS packages without busting everything?**
> Rebuild with `--pull` to get the latest base digest (which invalidates from FROM), or a scheduled `--no-cache` build,
> or bump an ARG used only by the apt step. Better: pin the base digest and let a bot bump it.

**Q: Does a changed build arg invalidate everything after its declaration?**
> No, from the first instruction that uses it. Declaring ARGs as late as possible keeps earlier layers cached.
