---
title: Base images - distroless, alpine and slim
description: Trade-offs between full, slim, alpine (musl) and distroless bases, the musl caveats that bite Node and Java apps, and how to choose.
minutes: 14
objectives:
  - Compare full, slim, alpine, distroless and scratch bases on size, tooling and CVEs
  - Explain the musl vs glibc differences that break native modules and DNS behaviour
  - Choose a base image for a Next.js app and a Spring Boot service
---

## Explain it like I'm 10

The base image decides what comes with your container: a full operating system, a slimmed-down one, a tiny one, or almost nothing. Smaller is faster and safer, but each choice has catches.

Think of choosing a backpack. A full base is a huge hiking pack with every tool. Slim is a school bag with essentials. Alpine is a tiny bag that uses a different kind of zip, so some of your things do not fit. Distroless is just a pocket: only what the app needs, no toolbox at all.

Tiny example: node:22-bookworm is about 1.1 GB, node:22-bookworm-slim about 200 MB, node:22-alpine about 150 MB, and a distroless Node image around 130 MB with no shell. On Alpine, some packages with native code built for normal Linux may break, because Alpine uses musl instead of glibc. In distroless, you cannot open a shell to debug.

**Words to know**
- **Base image**: the starting image a Dockerfile builds on.
- **slim**: a Debian-based image with fewer packages.
- **Alpine**: a tiny Linux distribution using musl and busybox.
- **musl vs glibc**: two C libraries; programs built for one may not work with the other.
- **Distroless**: images with only the app's runtime, no shell or package manager.
- **Attack surface**: the amount of software an attacker could exploit.
- Where the picture stops working: base image sizes vary by version, so treat these numbers as rough.

## The menu (approximate sizes, uncompressed)

| Base | Example | Size | libc | Shell / pkg manager | Notes |
|---|---|---|---|---|---|
| Full | `node:22-bookworm` | ~1.1 GB | glibc | yes / apt | Build tools included; use for build stages |
| Slim | `node:22-bookworm-slim` | ~200 MB | glibc | yes / apt | Safe default runtime |
| Alpine | `node:22-alpine` | ~150 MB | **musl** | yes / apk | Small; compatibility caveats |
| Distroless | `gcr.io/distroless/nodejs22-debian12` | ~130 MB | glibc | **no** | Runtime only, fewer CVEs, `:nonroot` and `:debug` tags |
| Hardened | Chainguard, Docker Hardened Images, UBI micro | varies | glibc mostly | minimal | Near-zero CVE targets, SBOMs, signed |
| Scratch | `scratch` | 0 | none | no | Static binaries only |

For OpenShift shops, **Red Hat UBI** (`ubi9/nodejs-22-minimal`, `ubi9/openjdk-21-runtime`) are freely redistributable
and supported on RHEL hosts, which matters for support contracts.

## musl caveats (Alpine)

1. **Native modules**: prebuilt binaries for glibc (`sharp`, `bcrypt`, `@swc/core`, Prisma engines, `canvas`) do not
   load on musl. You need musl builds (`linux-musl` targets, Prisma `binaryTargets = ["linux-musl-openssl-3.0.x"]`) or
   a toolchain (`apk add python3 make g++`) to compile.
2. **Build and run on the same libc**: a `node_modules` installed on a Debian build stage copied into an Alpine runtime
   crashes with `Error loading shared library ld-linux-x86-64.so.2`.
3. **DNS**: musl's resolver behaves differently: it queries nameservers in parallel, historically had no TCP
   fallback for large responses (added in **musl 1.2.4**, Alpine 3.18), and treats `search`/`ndots` differently.
   Kubernetes `ndots:5` plus short names can produce odd lookups.
4. **Performance**: musl's `malloc` is slower under multithreaded load; JVM and Python workloads can regress.
   Many Java teams avoid Alpine for that and use Temurin JRE on Ubuntu/UBI.
5. **Official images**: Node's Alpine variants are marked "experimental" in the Node.js docs support tiers.

## Distroless caveats

* No shell: shell-form CMD/HEALTHCHECK fail, `docker exec sh` fails. Debug with `:debug` tags, `docker debug`, or
  `kubectl debug --image=busybox --target=app`.
* Entry point is fixed (`/nodejs/bin/node` for the Node image), so CMD is just `["server.js"]`.
* Fewer packages means fewer scanner findings, which is the main enterprise selling point.

## Simulation: choose a base

```js run
function chooseBase({ nativeGlibcModules, needShell, cveBudget, openshiftSupport }) {
  if (openshiftSupport) return "ubi9 minimal";
  if (cveBudget === "near-zero") return needShell ? "hardened (chainguard/DHI) dev variant" : "distroless or hardened";
  if (nativeGlibcModules) return "slim (glibc)";
  if (needShell) return "slim";
  return "distroless";
}
console.log(chooseBase({ nativeGlibcModules: true, needShell: false, cveBudget: "normal" }));
console.log(chooseBase({ nativeGlibcModules: false, needShell: false, cveBudget: "near-zero" }));
console.log(chooseBase({ openshiftSupport: true }));
```

A decision aid, not a rule: teams weigh debugging comfort, support contracts and scanner policy.

## Exercise: will it load?

A native module ships prebuilt binaries for some `platform-libc` targets. For each runtime, print `ok` if a matching
prebuilt exists, `compile` if not but the image has a toolchain, otherwise `crash`.

```js exercise id=native-libc
const prebuilt = ["linux-x64-glibc", "linux-arm64-glibc", "linux-x64-musl"];
const runtimes = [
  { image: "node:22-slim (amd64)", target: "linux-x64-glibc", toolchain: false },
  { image: "node:22-alpine (arm64)", target: "linux-arm64-musl", toolchain: false },
  { image: "node:22-alpine (arm64) + build-base", target: "linux-arm64-musl", toolchain: true },
  { image: "node:22-alpine (amd64)", target: "linux-x64-musl", toolchain: false },
];
// TODO: print "<image>: <verdict>"
```

```text expect id=native-libc
node:22-slim (amd64): ok
node:22-alpine (arm64): crash
node:22-alpine (arm64) + build-base: compile
node:22-alpine (amd64): ok
```

```js solution id=native-libc
const prebuilt = ["linux-x64-glibc", "linux-arm64-glibc", "linux-x64-musl"];
const runtimes = [
  { image: "node:22-slim (amd64)", target: "linux-x64-glibc", toolchain: false },
  { image: "node:22-alpine (arm64)", target: "linux-arm64-musl", toolchain: false },
  { image: "node:22-alpine (arm64) + build-base", target: "linux-arm64-musl", toolchain: true },
  { image: "node:22-alpine (amd64)", target: "linux-x64-musl", toolchain: false },
];
for (const r of runtimes) console.log(`${r.image}: ${prebuilt.includes(r.target) ? "ok" : r.toolchain ? "compile" : "crash"}`);
```

## Interview check

**Q: Alpine vs slim for a Node service?**
> Slim (glibc) is the safer default: prebuilt native modules work and behaviour matches CI and dev. Alpine is smaller
> but uses musl, which breaks glibc native binaries, differs in DNS resolution and can be slower. The size win after
> compression is often only tens of MB.

**Q: What is distroless and what do you give up?**
> An image with only the runtime and its libraries: no shell, no package manager. Fewer CVEs and attack surface; you give
> up `exec sh`, shell-form commands and in-container debugging tools, so you use debug variants or ephemeral containers.

**Q: A Next.js image on Alpine fails with an `sharp` load error. Fix?**
> Install dependencies in an Alpine stage so the musl build of sharp is fetched (`npm ci` on the same base as runtime),
> or switch both stages to slim. Never copy node_modules between libc families.

**Q: Why might a Java team avoid Alpine?**
> musl's allocator and threading behave worse under JVM workloads, some JDK features and agents assume glibc, and vendor
> support (Temurin, Red Hat) focuses on glibc images. UBI or Ubuntu-based JRE images are common.

**Q: Why do enterprises standardise on UBI or hardened images?**
> Vendor support, predictable patch cadence, SBOMs and signatures, and scanner results that meet policy. On OpenShift,
> UBI images are built to run with arbitrary UIDs.
