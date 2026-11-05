---
title: Scenario and debugging questions
description: Realistic incidents an interviewer walks you through, with the investigation path and the fix, plus a Dockerfile review exercise.
minutes: 18
objectives:
  - Investigate common production container failures methodically
  - Review a Dockerfile and list every problem in priority order
---

## Explain it like I'm 10

Interviewers describe realistic incidents and ask how you would investigate. This lesson walks through six, from slow deploys to leaked secrets, and ends with reviewing a Dockerfile for problems.

Think of a detective game. You get a clue, like "the pod restarts every few hours with code 137", and you must reason step by step: what does 137 mean, what uses memory, what are the limits, and what would fix it.

Tiny example: "exec format error after new laptops." The new laptops use ARM chips, so images built on them are ARM-only and fail on Intel servers. Fix: build multi-arch images with buildx in CI. "Works on Kubernetes, crashes on OpenShift." OpenShift's random user cannot write to a folder owned by another user; give group 0 the owner's rights.

**Words to know**
- **Scenario**: a realistic incident described in an interview.
- **502**: a gateway error, often when a proxy cannot reach the app.
- **Exit code 137**: killed by SIGKILL, often memory.
- **CrashLoopBackOff**: Kubernetes repeatedly restarting a failing container.
- **exec format error**: running a binary built for a different CPU type.
- **Dockerfile review**: checking a Dockerfile for size, cache and security problems.
- **Root cause**: the real underlying reason for a problem.

## Scenario 1: "Deploys are 10 seconds slower and some requests 502"

Rolling deploys of a Next.js service; each old pod takes exactly 30 s to terminate and the ingress logs 502s.

**Path:** 30 s is the Kubernetes grace period, so SIGTERM is ignored. `CMD npm start` (shell form, npm as parent) →
the Node process never sees SIGTERM and new requests hit a server that gets SIGKILLed. **Fix:** `CMD ["node","server.js"]`
or tini, SIGTERM handler with `server.close()`, preStop sleep 5 s, readiness probe.

## Scenario 2: "CI build takes 12 minutes for a one-line change"

**Path:** look at the build log for which steps run. `COPY . .` before `npm ci`; no `.dockerignore` so `.git` changes
bust cache; ephemeral runners with no cache export. **Fix:** reorder, `.dockerignore`, `--cache-to/--cache-from
type=registry,mode=max`, cache mounts on a persistent builder.

## Scenario 3: "Spring Boot pod restarts every few hours, exit 137"

**Path:** `kubectl describe pod` shows `OOMKilled`. Limit 1 GiB, `-Xmx1g` set by someone. Heap plus metaspace, threads
and direct buffers exceed the cgroup limit, so the kernel kills it before the JVM throws. **Fix:** `-XX:MaxRAMPercentage=70`,
remove `-Xmx`, NMT to measure non-heap, `ExitOnOutOfMemoryError`, heap dump on OOM to a volume.

## Scenario 4: "Image works on Kubernetes, CrashLoopBackOff on OpenShift"

Logs: `EACCES: permission denied, mkdir '/app/.next/cache'`. **Path:** arbitrary UID in group 0; directory owned by
`node:node` 755. **Fix:** `COPY --chown=10001:0`, `chmod -R g=u /app`, or an `emptyDir` at `.next/cache`, and do not rely
on a passwd entry.

## Scenario 5: "`exec format error` after the new laptop rollout"

**Path:** developers on Apple Silicon pushed arm64-only images. `docker buildx imagetools inspect` shows one platform.
**Fix:** CI is the only pusher; build `--platform linux/amd64,linux/arm64`.

## Scenario 6: "Secret found in image by the security team"

**Path:** `docker history --no-trunc` shows `ARG NPM_TOKEN`. **Fix:** rotate first, then secret mounts, purge the
tags/digests, add Trivy secret scanning and `.dockerignore` for `.npmrc`/`.env`.

## Simulation: Dockerfile reviewer

```js setup
function review(lines) {
  const issues = [];
  const has = (re) => lines.some((l) => re.test(l));
  const idx = (re) => lines.findIndex((l) => re.test(l));
  if (has(/^FROM \S+:latest\b/) || has(/^FROM [^:@\s]+(\s|$)/)) issues.push("P1 unpinned base image");
  if (!has(/^USER /)) issues.push("P1 runs as root");
  if (has(/^(ARG|ENV) .*(TOKEN|PASSWORD|SECRET)/i)) issues.push("P1 secret in ARG/ENV");
  if (has(/^(CMD|ENTRYPOINT) [^[]/)) issues.push("P2 shell-form CMD/ENTRYPOINT breaks signals");
  if (has(/npm (start|run start)/)) issues.push("P2 npm as PID 1");
  const copyAll = idx(/^COPY \. /), install = idx(/^RUN .*npm (ci|install)/);
  if (copyAll >= 0 && install > copyAll) issues.push("P2 COPY . before dependency install busts cache");
  if (has(/npm install/) && !has(/npm ci/)) issues.push("P3 npm install instead of npm ci");
  if (lines.filter((l) => l.startsWith("FROM")).length === 1) issues.push("P3 single stage ships build tooling");
  if (has(/^ADD (?!.*\.tar)/)) issues.push("P3 ADD where COPY would do");
  return issues;
}
```

```js run
const bad = [
  "FROM node:latest",
  "ARG NPM_TOKEN",
  "WORKDIR /app",
  "ADD . .",
  "RUN npm install",
  "CMD npm start",
];
review(bad).forEach((i) => console.log(i));
```

A teaching linter, not hadolint: rules are deliberately few and pattern-based.

## Exercise: review this one

Run `review` on the Dockerfile below and print the issues; then fix the Dockerfile (edit `good`) so that `review`
returns no issues, and print `clean` when it does.

```js exercise id=review-fix
const df = [
  "FROM node:22-slim",
  "WORKDIR /app",
  "COPY . .",
  "RUN npm ci",
  "RUN npm run build",
  "CMD [\"node\", \"server.js\"]",
];
review(df).forEach((i) => console.log(i));
const good = df; // TODO: write a fixed multi-stage, non-root version
console.log(review(good).length === 0 ? "clean" : review(good).join("; "));
```

```text expect id=review-fix
P1 runs as root
P2 COPY . before dependency install busts cache
P3 single stage ships build tooling
clean
```

```js solution id=review-fix
const df = [
  "FROM node:22-slim",
  "WORKDIR /app",
  "COPY . .",
  "RUN npm ci",
  "RUN npm run build",
  "CMD [\"node\", \"server.js\"]",
];
review(df).forEach((i) => console.log(i));
const good = [
  "FROM node:22-slim AS build",
  "WORKDIR /app",
  "COPY package.json package-lock.json ./",
  "RUN npm ci",
  "COPY . .",
  "RUN npm run build",
  "FROM node:22-slim",
  "WORKDIR /app",
  "COPY --from=build --chown=node:node /app/.next/standalone ./",
  "USER node",
  "CMD [\"node\", \"server.js\"]",
];
console.log(review(good).length === 0 ? "clean" : review(good).join("; "));
```

## Interview check

**Q: Pods take the full grace period to terminate. Diagnose.**
> SIGTERM is not reaching or not handled by the app: shell-form CMD, npm/yarn wrapper, an entrypoint script without exec,
> or no handler with the app as PID 1. Check `ps` in the container for PID 1, fix exec form/tini and add a handler.

**Q: Image size jumped from 200 MB to 1.4 GB after a refactor. Where do you look?**
> `docker history` / dive: likely `.dockerignore` lost (node_modules, .next copied), a dropped multi-stage step (shipping
> the build stage), or a cleanup moved to a separate RUN.

**Q: Container cannot reach `localhost:5432` in Compose.**
> localhost is the container itself. Use the service name `db:5432` on the shared network, and ensure db is healthy first.

**Q: Builds are flaky: `npm ci` sometimes fails with ETIMEDOUT in CI.**
> Network to the registry; mitigate with a registry mirror/proxy (Artifactory, Nexus), cache mounts and layer cache so
> downloads are rare, retries in npm config, and pinned lockfiles.

**Q: How do you prove which commit is running in prod?**
> Deploy by digest; the image carries OCI labels (`org.opencontainers.image.revision`, `.source`) and provenance
> attestations; `kubectl get pod -o jsonpath='{..imageID}'` gives the digest to look up.
