---
title: BuildKit, cache mounts and secret mounts
description: The BuildKit engine, RUN --mount=type=cache for package managers, type=secret and type=ssh for credentials, and parallel stage execution.
minutes: 15
objectives:
  - Explain what BuildKit changed versus the legacy builder
  - Use cache mounts for npm, Maven and apt so dependency downloads survive cache misses
  - Pass a private registry token with a secret mount that never lands in a layer
---

## Explain it like I'm 10

BuildKit, Docker's modern build engine, has special mounts. A cache mount keeps a package download folder between builds. A secret mount lets a build step use a password without saving it in the image. Independent stages can build at the same time.

Think of a craft class. A cache mount is a shared box of beads kept in the cupboard between lessons, so you do not buy beads every week. A secret mount is the teacher whispering the cupboard code to you for one minute; it is never written on your project.

Tiny example: RUN --mount=type=cache,target=/root/.npm npm ci reuses downloaded packages, even when the layer itself must rebuild. RUN --mount=type=secret,id=npmrc npm ci reads a private token from a file only during that step; the token is not in any layer.

**Words to know**
- **BuildKit**: the default Docker build engine.
- **Cache mount**: a folder kept between builds, not stored in the image.
- **Secret mount**: a file available only during one RUN step.
- **SSH mount**: lets a step use your SSH agent, for private git.
- **Parallel stages**: building independent stages at the same time.
- **Layer cache vs cache mount**: reusing a whole step, versus reusing files inside a step that reruns.

## BuildKit

BuildKit is the default builder since **Docker Engine 23.0** (and in Docker Desktop earlier). `docker build` is now
an alias for `docker buildx build`. It brought:

* A DAG solver: independent stages build **in parallel**; unused stages are skipped.
* Content-addressed cache, exportable to registries or CI caches (`--cache-to` / `--cache-from`, module 10).
* `RUN --mount` types: `cache`, `secret`, `ssh`, `bind`, `tmpfs`.
* Multi-platform builds, SBOM and provenance attestations, heredocs.

## Cache mounts

A layer-cache miss on `RUN npm ci` normally re-downloads every package. A **cache mount** is a persistent directory
on the builder that is mounted during the RUN and **not** stored in the image:

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=cache,target=/root/.npm npm ci
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends git
```

* The layer cache decides **whether** a step runs; the cache mount makes it **faster** when it does run.
* Cache mounts live on the builder. Ephemeral CI runners lose them unless you persist the builder (or use a
  remote builder); they are not exported with `--cache-to`.
* `sharing=locked` serialises concurrent builds that use apt (it is not safe for parallel writers).
* If running as a non-root USER, set `uid=` on the mount or target the user's cache dir.

## Secret mounts

```dockerfile
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci
```

```bash
docker build --secret id=npmrc,src=$HOME/.npmrc -t web .
# or from an environment variable (buildx 0.11+ / dockerfile 1.x)
docker build --secret id=npm_token,env=NPM_TOKEN -t web .
```

The file exists only for that RUN, under tmpfs, and is excluded from the layer, the cache key and history.
Compare the anti-patterns:

| Approach | Where the token ends up |
|---|---|
| `ARG NPM_TOKEN` + `RUN echo //...:_authToken=$NPM_TOKEN > .npmrc` | build history, provenance, maybe the layer |
| `COPY .npmrc .` then `RUN rm .npmrc` | the COPY layer forever |
| `RUN --mount=type=secret` | nowhere in the image |

`--mount=type=ssh` forwards the host SSH agent for `git clone` of private repos: `docker build --ssh default .`

## Simulation: layer cache vs cache mount

```js run
// Model: npm ci time = download (only uncached packages) + install. Layer HIT means no run at all.
function npmCiCost({ layerHit, mountWarm, packages, changedPackages }) {
  if (layerHit) return 0;
  const toDownload = mountWarm ? changedPackages : packages;
  return toDownload * 0.2 + packages * 0.05; // seconds, illustrative
}
const pkgs = 1200;
console.log("source edit (layer hit)          ", npmCiCost({ layerHit: true, packages: pkgs }));
console.log("lockfile bump, no cache mount    ", npmCiCost({ layerHit: false, mountWarm: false, packages: pkgs, changedPackages: 3 }));
console.log("lockfile bump, warm cache mount  ", npmCiCost({ layerHit: false, mountWarm: true, packages: pkgs, changedPackages: 3 }));
```

Numbers are illustrative; the shape (download dominates, cache mount removes it) is the real effect.

## Exercise: does the secret leak?

For each build method, print `leaks` or `safe` depending on whether the token is recoverable from the final image or
its history. Rules: ARG-based and COPY-based methods leak, secret mounts are safe, and a multi-stage build where the
token is only used in a build stage leaks into the build stage's cache and history but **not** the final image, which
counts as `safe-final-only`.

```js exercise id=secret-leak
const methods = ["arg", "copy-then-rm", "secret-mount", "multistage-arg"];
// TODO
```

```text expect id=secret-leak
arg=leaks
copy-then-rm=leaks
secret-mount=safe
multistage-arg=safe-final-only
```

```js solution id=secret-leak
const methods = ["arg", "copy-then-rm", "secret-mount", "multistage-arg"];
const verdict = { "arg": "leaks", "copy-then-rm": "leaks", "secret-mount": "safe", "multistage-arg": "safe-final-only" };
for (const m of methods) console.log(`${m}=${verdict[m]}`);
```

Even "safe-final-only" is weak: the builder cache, CI logs and provenance attestations (`mode=max` records build args)
can still expose it. Use secret mounts.

## Interview check

**Q: Layer cache vs cache mount?**
> Layer cache skips a step entirely if its key matches. A cache mount is a persistent directory available while a step
> runs, so a step that must re-run (lockfile changed) reuses downloaded packages. It never becomes part of the image.

**Q: How do you install from a private npm registry in a Docker build?**
> `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci` with `docker build --secret id=npmrc,src=...`. The file is
> present only during that RUN and is not in any layer or history.

**Q: Why not ARG for tokens?**
> Build-arg values used by RUN steps are recorded in image history and in provenance attestations; anyone with pull
> access can read them.

**Q: What changed when BuildKit became default?**
> Engine 23.0 made BuildKit the default: parallel stage execution, skipping unused stages, better cache (including
> remote export), `RUN --mount`, secrets, SSH forwarding, multi-platform builds and attestations.

**Q: Why are my cache mounts useless in GitHub Actions?**
> Each job gets a fresh builder, so the mount is cold. Persist the builder, use a remote BuildKit, or rely on exported
> layer cache (`type=gha` or `type=registry`), which does not include cache mounts (there are actions that work around it).
