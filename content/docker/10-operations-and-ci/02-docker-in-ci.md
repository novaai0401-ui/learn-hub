---
title: Building images in CI
description: DinD vs socket mounting vs daemonless builders, registry and GitHub Actions caches, multi-arch builds with buildx, and a Tekton/Harness-friendly pipeline for OpenShift.
minutes: 16
objectives:
  - Compare DinD, socket mount, rootless BuildKit, Buildah and Kaniko for CI on Kubernetes
  - Configure buildx remote cache with --cache-to and --cache-from
  - Lay out a pipeline that builds once, scans, signs and promotes by digest
---

## Explain it like I'm 10

CI pipelines build and push images automatically on every change. There are different ways to build inside a CI job, ways to cache so builds are fast, and ways to build for several CPU types at once.

Think of a school bake sale where pupils bake in the school kitchen. Docker-in-Docker is building a mini kitchen inside the kitchen. Socket mounting is borrowing the main oven, which means you could mess with everyone's food. Daemonless builders are portable ovens you bring yourself. A cache is keeping leftover dough in the fridge for next week.

Tiny example: GitHub Actions builds with buildx, using a registry cache so unchanged layers are reused, and produces images for amd64 and arm64 in one go. On OpenShift, a Tekton task uses Buildah, needing no privileged daemon, then pushes the image, and Harness deploys the same digest.

**Words to know**
- **CI pipeline**: automated steps that build, test and publish on each change.
- **DinD (Docker-in-Docker)**: running a Docker daemon inside a CI container.
- **Socket mounting**: giving the job access to the host's Docker daemon, which is risky.
- **Daemonless builder**: tools like Buildah or Kaniko that build without a daemon.
- **buildx**: Docker's CLI for BuildKit, including multi-arch builds.
- **Multi-arch**: images for several CPU types, like amd64 and arm64.
- **Tekton / Harness**: CI and CD tools used with OpenShift.

## Ways to build in CI

| Approach | How | Risk / trade-off |
|---|---|---|
| Host Docker on a VM runner | GitHub-hosted runners, plain `docker build` | Fine on throwaway VMs |
| Socket mount | `-v /var/run/docker.sock:/var/run/docker.sock` | **Host root** for every job; shared cache and name clashes |
| Docker-in-Docker | `docker:27-dind` sidecar, `--privileged` | Privileged pod; nested overlay; cold cache each job |
| Rootless BuildKit | `moby/buildkit:rootless` (`buildctl`) as a pod or remote builder | Needs user namespaces / some seccomp/AppArmor relaxation |
| Buildah | `buildah bud` in an unprivileged pod (vfs or fuse-overlayfs) | OpenShift/Tekton standard (`buildah` task) |
| Kaniko | executes the Dockerfile in user space, no daemon | Google archived the project in 2025; forks (e.g. Chainguard's) maintain it |
| Jib / Buildpacks | Builds from Maven/Gradle or source, no Dockerfile | Great for Spring Boot |

On OpenShift, privileged DinD and socket mounts are blocked by SCCs; Tekton `buildah` tasks or OpenShift Builds
(Shipwright/S2I) are the norm.

## Remote cache

Ephemeral runners start cold. Export the layer cache:

```bash
docker buildx create --use --name ci --driver docker-container
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  --cache-from type=registry,ref=ghcr.io/acme/web:buildcache \
  --cache-to   type=registry,ref=ghcr.io/acme/web:buildcache,mode=max \
  -t ghcr.io/acme/web:sha-${GIT_SHA} --push .
```

* `mode=min` (default) caches only layers of the final stage; `mode=max` caches **all** stages (deps and build
  stages), which is what makes multi-stage builds fast in CI.
* GitHub Actions: `type=gha`. Other backends: `local`, `s3`, `azblob`, `inline` (cache metadata inside the image, min only).
* Multi-arch: QEMU emulation is slow for `npm ci` or Maven; use native arm64 runners or `--platform=$BUILDPLATFORM`
  in build stages with cross-compilation, and only the runtime stage per target.

## A pipeline shape

```text
 checkout -> lint/test -> build (buildx/buildah, remote cache) -> push sha-<git>
   -> trivy scan (gate) -> SBOM + provenance attest -> cosign sign digest
   -> deploy dev by digest -> tests -> promote same digest (tag 1.4.2, copy to prod registry) -> deploy prod
```

Tekton sketch:

```yaml
apiVersion: tekton.dev/v1
kind: Pipeline
spec:
  tasks:
    - name: build
      taskRef: { resolver: cluster, params: [{ name: name, value: buildah }, { name: kind, value: task }, { name: namespace, value: openshift-pipelines }] }
      params: [{ name: IMAGE, value: "$(params.registry)/web:sha-$(params.git-sha)" }]
    - name: scan
      runAfter: [build]
      params: [{ name: IMAGE_DIGEST, value: "$(tasks.build.results.IMAGE_DIGEST)" }]
```

The build task's `IMAGE_DIGEST` result flows to scan, sign and deploy tasks so everything after build uses the
digest. In Harness, the same idea is an artifact source pinned by digest.

## Simulation: CI cache hits by cache mode

```js run
// Stages of a Next.js multi-stage build; which stages can be restored from a registry cache?
const stages = [
  { name: "deps", final: false, cost: 90 },
  { name: "build", final: false, cost: 120 },
  { name: "runtime", final: true, cost: 5 },
];
function ciTime(mode, changed) {
  let t = 0, broken = false;
  for (const s of stages) {
    const cached = mode === "max" || (mode === "min" && s.final);
    if (broken || changed.includes(s.name) || !cached) { t += s.cost; if (changed.includes(s.name)) broken = true; }
  }
  return t;
}
console.log("no cache, source change   ", ciTime("none", ["build"]));
console.log("mode=min, source change   ", ciTime("min", ["build"]));
console.log("mode=max, source change   ", ciTime("max", ["build"]));
```

`mode=min` saves nothing here: it caches only the final `runtime` stage, and that stage rebuilds anyway because its
parent `build` changed. `mode=max` also exports `deps`, so only `build` and `runtime` run (125 vs 215).
Simplified: real builds are not perfectly reproducible, so a rebuilt stage can invalidate later ones even when the
source change would not affect their output.

## Exercise: pick the builder

Write `pickBuilder({ platform, privilegedAllowed, hasDockerfile })`: `openshift` -> `buildah`; on any platform with no
Dockerfile -> `jib`; if privileged pods are allowed -> `dind`; otherwise `rootless-buildkit`. Platform check comes first,
then Dockerfile, then privilege.

```js exercise id=pick-builder
function pickBuilder(o) {
  // TODO
  return "";
}
console.log(pickBuilder({ platform: "openshift", privilegedAllowed: false, hasDockerfile: true }));
console.log(pickBuilder({ platform: "eks", privilegedAllowed: false, hasDockerfile: false }));
console.log(pickBuilder({ platform: "eks", privilegedAllowed: true, hasDockerfile: true }));
console.log(pickBuilder({ platform: "gke", privilegedAllowed: false, hasDockerfile: true }));
```

```text expect id=pick-builder
buildah
jib
dind
rootless-buildkit
```

```js solution id=pick-builder
function pickBuilder(o) {
  if (o.platform === "openshift") return "buildah";
  if (!o.hasDockerfile) return "jib";
  if (o.privilegedAllowed) return "dind";
  return "rootless-buildkit";
}
console.log(pickBuilder({ platform: "openshift", privilegedAllowed: false, hasDockerfile: true }));
console.log(pickBuilder({ platform: "eks", privilegedAllowed: false, hasDockerfile: false }));
console.log(pickBuilder({ platform: "eks", privilegedAllowed: true, hasDockerfile: true }));
console.log(pickBuilder({ platform: "gke", privilegedAllowed: false, hasDockerfile: true }));
```

## Multi-arch with buildx, in depth

A multi-platform push produces an **image index** (OCI index / Docker manifest list): one entry per platform, each
pointing at a normal image manifest. The client picks the entry matching its own platform at pull time.

```bash
docker buildx create --name multi --driver docker-container --use   # the default docker driver cannot build multi-platform with the classic store
docker run --privileged --rm tonistiigi/binfmt --install arm64        # QEMU handlers, only if you emulate
docker buildx build --platform linux/amd64,linux/arm64 -t ghcr.io/acme/api:sha-3f9a1c2 --push .
docker buildx imagetools inspect ghcr.io/acme/api:sha-3f9a1c2         # lists the per-platform digests
```

Three ways to produce the non-native platform:

| Strategy | How | Cost |
|---|---|---|
| QEMU emulation | binfmt handlers run arm64 binaries on amd64 | Simple; often 5-20x slower for `npm ci`, `mvn`, native compiles |
| Cross-compilation | `FROM --platform=$BUILDPLATFORM` build stage, using `$TARGETOS`/`$TARGETARCH` | Fast; needs output that is arch-neutral or a cross toolchain (Go, Rust, JVM bytecode, JS) |
| Native nodes | `docker buildx create --append` an arm64 node, or arm64 runners | Fast; more infrastructure |

```dockerfile
# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM maven:3.9-eclipse-temurin-21 AS build   # runs natively on the builder
WORKDIR /src
COPY . .
RUN mvn -q package -DskipTests                                          # bytecode is architecture-neutral
FROM eclipse-temurin:21-jre                                             # resolved per TARGETPLATFORM
COPY --from=build /src/target/app.jar /app/app.jar
```

Pitfalls: `--load` into the classic image store accepts one platform only (the containerd image store, the default
for new Engine 29 installs, can hold multi-platform images); a base image that lacks your platform fails the build;
`exec format error` at start means a single-arch image ran on the other architecture. BuildKit attestations
(provenance, SBOM) appear in the index as extra entries with platform `unknown/unknown`, which old tools mistake for
an image.

## Kaniko status

Google archived `GoogleContainerTools/kaniko` in June 2025: no further fixes or CVE patches upstream. Chainguard
maintains a fork, and the usual migrations are Buildah (OpenShift/Tekton), rootless BuildKit, or Jib/Buildpacks.
"We use Kaniko" in an interview should come with the migration plan. Existing pipelines keep working; the risk is
unpatched vulnerabilities in the executor image.

## Exercise: which manifest does each host pull?

Write `resolve(index, platform)` returning the digest a host pulls. Match `os` and `architecture` exactly; skip
entries with `os: "unknown"` (attestations). Prefer an entry with the same variant; for `arm64` a missing variant
means `v8`. Failing that, accept an entry with no variant. Otherwise return `"no match"`.

```js exercise id=resolve-platform
const index = [
  { digest: "sha256:aaa", os: "linux", architecture: "amd64" },
  { digest: "sha256:bbb", os: "linux", architecture: "arm64", variant: "v8" },
  { digest: "sha256:ccc", os: "linux", architecture: "arm", variant: "v7" },
  { digest: "sha256:ddd", os: "unknown", architecture: "unknown" },
];
function resolve(index, p) {
  // TODO
  return "no match";
}
console.log(resolve(index, { os: "linux", architecture: "amd64" }));
console.log(resolve(index, { os: "linux", architecture: "arm64" }));
console.log(resolve(index, { os: "linux", architecture: "arm", variant: "v7" }));
console.log(resolve(index, { os: "linux", architecture: "arm", variant: "v6" }));
console.log(resolve(index, { os: "windows", architecture: "amd64" }));
```

```text expect id=resolve-platform
sha256:aaa
sha256:bbb
sha256:ccc
no match
no match
```

```js solution id=resolve-platform
const index = [
  { digest: "sha256:aaa", os: "linux", architecture: "amd64" },
  { digest: "sha256:bbb", os: "linux", architecture: "arm64", variant: "v8" },
  { digest: "sha256:ccc", os: "linux", architecture: "arm", variant: "v7" },
  { digest: "sha256:ddd", os: "unknown", architecture: "unknown" },
];
function resolve(index, p) {
  const norm = (arch, v) => v || (arch === "arm64" ? "v8" : undefined);
  const want = norm(p.architecture, p.variant);
  const cands = index.filter((e) => e.os !== "unknown" && e.os === p.os && e.architecture === p.architecture);
  const exact = cands.find((e) => norm(e.architecture, e.variant) === want);
  if (exact) return exact.digest;
  const plain = cands.find((e) => !e.variant);
  return plain ? plain.digest : "no match";
}
console.log(resolve(index, { os: "linux", architecture: "amd64" }));
console.log(resolve(index, { os: "linux", architecture: "arm64" }));
console.log(resolve(index, { os: "linux", architecture: "arm", variant: "v7" }));
console.log(resolve(index, { os: "linux", architecture: "arm", variant: "v6" }));
console.log(resolve(index, { os: "windows", architecture: "amd64" }));
```

(Real clients also accept compatible older ARM variants, such as v6 on a v7 host; this model keeps exact matching.)

## Exercise: build time per strategy, and the archived-builder check

Estimate a two-platform build. Each step has a native cost in seconds; `archNeutral` means the output is identical
on every platform (like `mvn package`). `qemu`: every step runs natively for amd64 and at 10x cost for arm64,
sequentially. `cross`: arch-neutral steps run once natively and are shared; the rest run natively once per platform.
`native`: both platforms run in parallel on their own nodes, so the time is one platform's total. Print
`<strategy>: <seconds>s`, then `<name>: archived upstream (migrate or use a maintained fork)` for each builder whose
`upstreamArchived` is true.

```js exercise id=multiarch-cost
const steps = [
  { name: "mvn package", cost: 60, archNeutral: true },
  { name: "jlink runtime", cost: 20, archNeutral: false },
  { name: "copy jar", cost: 2, archNeutral: false },
];
const builders = [{ name: "kaniko", upstreamArchived: true }, { name: "buildah", upstreamArchived: false }];
function time(strategy) {
  // TODO
  return 0;
}
for (const s of ["qemu", "cross", "native"]) console.log(`${s}: ${time(s)}s`);
// TODO: print the archived-builder warning
```

```text expect id=multiarch-cost
qemu: 902s
cross: 104s
native: 82s
kaniko: archived upstream (migrate or use a maintained fork)
```

```js solution id=multiarch-cost
const steps = [
  { name: "mvn package", cost: 60, archNeutral: true },
  { name: "jlink runtime", cost: 20, archNeutral: false },
  { name: "copy jar", cost: 2, archNeutral: false },
];
const builders = [{ name: "kaniko", upstreamArchived: true }, { name: "buildah", upstreamArchived: false }];
function time(strategy) {
  const native = steps.reduce((t, s) => t + s.cost, 0);
  if (strategy === "qemu") return native + native * 10;
  if (strategy === "native") return native;
  return steps.reduce((t, s) => t + (s.archNeutral ? s.cost : 2 * s.cost), 0);
}
for (const s of ["qemu", "cross", "native"]) console.log(`${s}: ${time(s)}s`);
for (const b of builders) if (b.upstreamArchived) console.log(`${b.name}: archived upstream (migrate or use a maintained fork)`);
```

## Interview check

**Q: DinD vs mounting the Docker socket in CI?**
> Socket mounting shares the host daemon: fast and cached but gives every job root on the host and lets jobs see each
> other's containers. DinD runs a separate daemon but needs a privileged container and starts with a cold cache. Prefer
> daemonless or rootless builders on shared clusters.

**Q: How do you build images in Tekton on OpenShift?**
> The buildah task (or OpenShift Builds/Shipwright) running unprivileged, pushing to the internal or external registry,
> emitting `IMAGE_DIGEST` as a task result that later tasks use for scan, sign and deploy.

**Q: Why are CI builds slow even with a good Dockerfile?**
> Ephemeral runners have no cache. Use `--cache-from/--cache-to` with a registry or `gha` backend, `mode=max` for
> multi-stage, a persistent remote builder for cache mounts, and avoid QEMU for heavy steps.

**Q: Is Kaniko still a good choice?**
> Google archived upstream in June 2025, so it gets no fixes or CVE patches. Existing pipelines still run, but plan a
> move to Buildah, rootless BuildKit or Jib, or pin a maintained fork such as Chainguard's.

**Q: How do you produce multi-arch images?**
> `docker buildx build --platform linux/amd64,linux/arm64 --push`, producing an image index. Use native runners per
> architecture or cross-compile from `$BUILDPLATFORM` for speed.
