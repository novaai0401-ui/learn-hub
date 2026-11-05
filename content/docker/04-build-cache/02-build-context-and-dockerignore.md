---
title: The build context and .dockerignore
description: What gets sent to the builder, why a missing .dockerignore leaks secrets and slows builds, and how the pattern matching works.
minutes: 12
objectives:
  - Explain the build context and why it matters for speed, cache and security
  - Write a .dockerignore for a Node/Next.js monorepo and a Maven project
  - Predict which paths a set of .dockerignore patterns excludes, including negation
---

## Explain it like I'm 10

When you build an image, Docker sends a folder of files, called the build context, to the builder. A .dockerignore file lists what to leave out. Without it, you may send huge folders and even secret files into your image.

Think of packing for a school trip. You lay out the whole bedroom on the floor for the packer. Without a "do not pack" list, they might pack your diary, your game console, and your secret password note.

Tiny example: a Next.js project has node_modules, .next, .git and .env. Without .dockerignore, the context can be about 412 MB and COPY . . could copy .env into the image. Listing node_modules, .git, .next and .env* shrinks it to about 1 MB. A line starting with ! makes an exception.

**Words to know**
- **Build context**: the files sent to the builder.
- **.dockerignore**: a file listing paths to exclude from the context.
- **Pattern**: a rule like **/*.log that matches file paths.
- **Exception (!)**: a rule that re-includes something excluded earlier.
- **Secret leak**: a password or key accidentally included in an image.
- **COPY . .**: copies the whole context into the image.

## The context

`docker build .` sends the directory `.` (the **context**) to the builder. With BuildKit only the files actually
referenced by COPY/ADD are transferred, and incrementally, but anything under the context **can** be copied by
`COPY . .`, and that is where problems come from:

* **Secrets**: `.env`, `.npmrc` with tokens, `id_rsa`, cloud credentials copied into a layer forever.
* **Cache busting**: `.git/` changes every commit, so `COPY . .` always misses.
* **Wrong binaries**: a host `node_modules` built on macOS with native modules copied into a Linux image.
* **Size and time**: `.next/`, `target/`, `coverage/` uploaded for nothing.

```text
#  [internal] load build context
#  transferring context: 412.33MB 9.8s        <- without .dockerignore
#  transferring context: 1.21MB 0.1s          <- with it
```

## A good .dockerignore for Next.js

```text
.git
node_modules
.next
out
coverage
*.log
.env*
!.env.example
Dockerfile*
docker-compose*.yml
**/*.test.ts
```

For Spring Boot: `target/`, `build/`, `.gradle/`, `.idea/`, `*.iml`. In a monorepo, a per-Dockerfile ignore file
`apps/web/Dockerfile.dockerignore` (BuildKit) next to the Dockerfile overrides the root one.

## Matching rules

* Patterns use Go `filepath.Match` plus `**` for any number of directories, relative to the context root.
* `*.md` matches only at the root; `**/*.md` matches anywhere.
* A pattern matching a directory excludes everything inside it.
* `!pattern` re-includes; **the last matching line wins**.
* Lines starting with `#` are comments.

## Simulation: .dockerignore evaluator

```js setup
function patternToRe(p) {
  p = p.replace(/^\/+/, "").replace(/\/+$/, "");
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*" && p[i + 1] === "*") { re += ".*"; i++; if (p[i + 1] === "/") i++; }
    else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "(/.*)?$");
}
function isIgnored(path, lines) {
  let ignored = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const neg = line.startsWith("!");
    if (patternToRe(neg ? line.slice(1) : line).test(path)) ignored = !neg;
  }
  return ignored;
}
```

```js run
const rules = [".git", "node_modules", ".env*", "!.env.example", "*.md", "**/*.test.ts"];
for (const p of [".git/HEAD", "README.md", "docs/guide.md", ".env.local", ".env.example", "src/a.test.ts", "src/a.ts"]) {
  console.log((isIgnored(p, rules) ? "excluded " : "included ") + p);
}
```

Simplified: real matching is Go's `filepath.Match` semantics with `**`; edge cases with character classes are not modelled.

## Exercise: what reaches the build?

Print the included paths (joined by `,`) for the files below with the given rules.

```js exercise id=ignore-eval
const rules = ["target", "**/*.iml", ".idea", "*.log", "!keep.log"];
const files = ["pom.xml", "src/main/App.java", "target/app.jar", "module/x.iml", "build.log", "keep.log", ".idea/ws.xml"];
// TODO
```

```text expect id=ignore-eval
pom.xml,src/main/App.java,keep.log
```

```js solution id=ignore-eval
const rules = ["target", "**/*.iml", ".idea", "*.log", "!keep.log"];
const files = ["pom.xml", "src/main/App.java", "target/app.jar", "module/x.iml", "build.log", "keep.log", ".idea/ws.xml"];
console.log(files.filter((f) => !isIgnored(f, rules)).join(","));
```

## Interview check

**Q: What is the build context?**
> The set of files the builder can read for COPY/ADD, rooted at the path passed to `docker build`. You cannot copy
> anything outside it, and anything inside it can end up in a layer.

**Q: Why is `.dockerignore` a security control, not just a speed-up?**
> Without it, `COPY . .` copies `.env`, `.npmrc` tokens, keys and `.git` history into a layer that anyone who can pull
> the image can extract, and deleting them later does not remove them from earlier layers.

**Q: Why exclude node_modules if `npm ci` runs anyway?**
> Host modules can contain platform-specific native builds and would overwrite or conflict with the ones installed in
> the image, they bloat the context, and they change constantly, busting cache.

**Q: Order of `!` rules?**
> Last match wins. `*.md` then `!README.md` keeps the README; reversing the lines excludes it.

**Q: Monorepo with three apps: how do you keep contexts small?**
> Build from the repo root (shared packages needed) with per-Dockerfile ignore files, or use `turbo prune --docker` /
> `pnpm deploy` to produce a pruned workspace per app, and copy only that.
