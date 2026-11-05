---
title: FROM, RUN, COPY and ADD
description: Base image selection, RUN shell vs exec form and chaining, COPY semantics, and why ADD is almost never what you want.
minutes: 14
objectives:
  - Write FROM with pinned versions and platform awareness
  - Combine RUN steps correctly with set -e semantics and cleanup
  - Predict COPY destination paths and know when ADD extracts
---

## Explain it like I'm 10

A Dockerfile is the recipe for building an image. FROM picks a starting image, RUN runs commands during the build, COPY puts your files in, and ADD is a COPY with extra surprises.

Think of baking a cake. FROM is choosing a ready-made sponge to start from. RUN is mixing and baking steps. COPY is placing your own decorations on top. ADD is a helper who, if you hand them a wrapped box, unwraps it automatically, and if you give them an address, goes and fetches something from the internet, which you may not want.

Tiny example: FROM node:22-slim, then COPY package.json /app/, then RUN npm ci. Joining apt-get update and apt-get install in one RUN keeps them in one layer, so the package list is never stale. With WORKDIR /app, COPY src ./src copies the contents of src into /app/src.

**Words to know**
- **Dockerfile**: a text file of build instructions.
- **FROM**: sets the base image.
- **Base image**: the image you build on.
- **RUN**: runs a command and saves the result as a layer.
- **Shell form vs exec form**: a plain string run by a shell, or a JSON list run directly.
- **COPY**: copies files from the build context into the image.
- **ADD**: like COPY, but also unpacks local archives and can download URLs.

## FROM

```dockerfile
# syntax=docker/dockerfile:1
FROM node:22.11-bookworm-slim AS base
```

* `# syntax=` (first line) pins the Dockerfile frontend version that BuildKit uses; `docker/dockerfile:1` tracks
  the latest 1.x and gives you `--mount`, heredocs, `COPY --link`, `ADD --checksum`.
* Pin at least major.minor and the distro (`bookworm`) so a base switch is a deliberate change. Add `@sha256:` for
  full reproducibility.
* `FROM scratch` is an empty image, used for static Go/Rust binaries.
* `--platform=$BUILDPLATFORM` on a build stage runs compilers natively during cross builds.

## RUN

```dockerfile
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
```

* Shell form `RUN cmd` runs `/bin/sh -c "cmd"`; exec form `RUN ["exe","arg"]` runs without a shell (no `$VAR`
  expansion, no `&&`).
* `update` and `install` in the **same** RUN: a cached `apt-get update` layer from months ago plus a fresh install
  line is the classic "package not found" bug.
* `/bin/sh -c` stops on the first failed command only with `&&` or `set -e`. A pipe hides failures: `curl ... | sh`
  succeeds if `sh` succeeds. Use `SHELL ["/bin/bash", "-o", "pipefail", "-c"]` before RUNs with pipes.

## COPY

```dockerfile
WORKDIR /app
COPY package.json package-lock.json ./     # dest ends in / -> directory
COPY src ./src                             # copies the CONTENTS of src into /app/src
COPY --chown=node:node . .
COPY --from=build /app/dist ./dist         # from another stage or an image
```

* Source paths are relative to the **build context**; you cannot `COPY ../secret` (outside the context).
* Copying a directory copies its **contents**, not the directory itself.
* With multiple sources the destination must end in `/`.
* `--chown` / `--chmod` set ownership in the same layer; a later `RUN chown -R` duplicates every file into a new layer.
* `COPY --link` (dockerfile 1.4+) makes the layer independent of the layers below, so a base image change does not
  invalidate it and it can be rebased.

## ADD: COPY plus surprises

| Source | `COPY` | `ADD` |
|---|---|---|
| Local file/dir | copies | copies |
| Local `.tar`, `.tar.gz`, `.tar.xz` | copies the archive | **auto-extracts** |
| Remote URL | not allowed | downloads (does **not** extract), permissions 600 |
| Git URL | not allowed | clones (dockerfile 1.x frontend) |

Docker's guidance: prefer `COPY`; use `ADD` only for local tar extraction or `ADD --checksum=sha256:... <url>`
when you want a verified remote download cached by BuildKit.

## Simulation: COPY destination resolver

```js setup
function copyDest(src, dest, workdir, srcIsDir) {
  const abs = dest.startsWith("/") ? dest : (workdir.replace(/\/$/, "") + "/" + dest.replace(/^\.\/?/, ""));
  const destIsDir = dest.endsWith("/") || dest === "." || dest === "./" || srcIsDir;
  const base = src.split("/").filter(Boolean).pop();
  if (srcIsDir) return abs.replace(/\/$/, "") + "/  (contents of " + src + ")";
  return destIsDir ? abs.replace(/\/$/, "") + "/" + base : abs;
}
```

```js run
console.log(copyDest("package.json", "./", "/app", false));
console.log(copyDest("config/app.yml", "settings.yml", "/app", false));
console.log(copyDest("src", "./src", "/app", true));
console.log(copyDest("nginx.conf", "/etc/nginx/conf.d/", "/app", false));
```

Simplified: ignores wildcards and the rule that a non-existent dest without a trailing slash is treated as a file.

## Exercise: lint a RUN line

Write `lintRun(line)` returning an array of warnings for a shell-form RUN string:
`"apt-get update without install"` if it contains `apt-get update` but not `apt-get install`,
`"missing --no-install-recommends"` if it installs with apt-get without that flag,
`"apt lists not cleaned"` if it installs with apt-get but does not contain `rm -rf /var/lib/apt/lists`,
`"pipe without pipefail"` if it contains ` | ` and not `pipefail`. Keep that order.

```js exercise id=lint-run
function lintRun(line) {
  const w = [];
  // TODO
  return w;
}
console.log(lintRun("apt-get update"));
console.log(lintRun("apt-get update && apt-get install -y curl"));
console.log(lintRun("curl -fsSL https://x.sh | sh"));
console.log(lintRun("apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*"));
```

```text expect id=lint-run
[
  "apt-get update without install"
]
[
  "missing --no-install-recommends",
  "apt lists not cleaned"
]
[
  "pipe without pipefail"
]
[]
```

```js solution id=lint-run
function lintRun(line) {
  const w = [];
  const installs = line.includes("apt-get install");
  if (line.includes("apt-get update") && !installs) w.push("apt-get update without install");
  if (installs && !line.includes("--no-install-recommends")) w.push("missing --no-install-recommends");
  if (installs && !line.includes("rm -rf /var/lib/apt/lists")) w.push("apt lists not cleaned");
  if (line.includes(" | ") && !line.includes("pipefail")) w.push("pipe without pipefail");
  return w;
}
console.log(lintRun("apt-get update"));
console.log(lintRun("apt-get update && apt-get install -y curl"));
console.log(lintRun("curl -fsSL https://x.sh | sh"));
console.log(lintRun("apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*"));
```

This is a mini [hadolint](https://github.com/hadolint/hadolint) (rules DL3009, DL3015, DL4006). Run the real one in CI.

## Interview check

**Q: COPY vs ADD?**
> Both copy from the context. ADD also auto-extracts local tar archives and can fetch URLs and git repos. That
> implicit behaviour surprises reviewers, so use COPY by default and ADD only for local tar extraction or a
> checksum-verified remote download.

**Q: Why must `apt-get update` and `install` be in one RUN?**
> Caching. A separate update layer stays cached indefinitely while a changed install line runs against a stale index,
> failing or installing outdated packages. Same-layer also lets you delete the lists in the layer that created them.

**Q: A RUN with `curl | bash` succeeded although curl got a 404. Why?**
> `/bin/sh -c` returns the exit status of the last command in the pipe. Use `curl -f` and `SHELL ["/bin/bash","-o","pipefail","-c"]`.

**Q: Why prefer `COPY --chown` over `RUN chown -R`?**
> RUN chown rewrites metadata on every file, which overlay records as a full copy-up, duplicating the layer size.
> `--chown` sets ownership as the layer is created.

**Q: What does the `# syntax=docker/dockerfile:1` line do?**
> It tells BuildKit which Dockerfile frontend image to use, so features like `RUN --mount`, heredocs and `COPY --link`
> are available regardless of the installed engine version.
