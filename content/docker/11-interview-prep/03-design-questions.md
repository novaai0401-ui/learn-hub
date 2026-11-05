---
title: Design questions
description: Senior-level design prompts - a container platform standard for a micro-frontend estate, a golden base image programme, and a build-once promotion pipeline - with model answers.
minutes: 18
objectives:
  - Structure an answer to an open-ended containerisation design question
  - Defend trade-offs on base images, build tooling, security gates and promotion
---

## Explain it like I'm 10

Senior interviews ask you to design container practices for a whole organisation, like standards for many apps, a shared base image programme, or a build-once pipeline. This lesson gives model answers.

Think of planning school uniforms for a whole district. You set a standard that works for every school, provide one approved shirt everyone builds on (a golden base image), and when the shirt design changes, you plan how every school gets the new one without chaos.

Tiny example: 40 micro-frontends and 15 Spring services on OpenShift all build from two golden base images. When the base gets a security fix, every app is rebuilt automatically. Image pull time on 400 nodes is cut by using shared base layers, so most layers are already cached on each node.

**Words to know**
- **Container standard**: shared rules for building and running containers.
- **Golden base image**: an approved, maintained base image all teams use.
- **Build once, promote**: build one image and move the same digest through environments.
- **Pull time**: how long a node takes to download an image.
- **Layer sharing**: images reusing the same base layers, so nodes download them once.
- **Micro-frontend**: a front-end split into parts owned by different teams.
- **Fleet**: a large group of servers or clusters.

## How to answer

1. Clarify scale and constraints (number of apps, OpenShift vs EKS, regulated?).
2. Propose the standard (images, Dockerfiles, pipeline, runtime policy).
3. Name the trade-offs and the failure modes you are designing against.
4. Say how you would measure and roll it out.

## Design 1: Container standard for 40 micro-frontends and 15 Spring services on OpenShift

* **Golden base images**: `ubi9/nodejs-22-minimal` and `ubi9/openjdk-21-runtime` re-published weekly to the internal
  registry with patches; teams `FROM` internal tags pinned by digest via Renovate.
* **Shared Dockerfile templates**: Next.js standalone multi-stage; Spring Boot layered jar or Jib. Lint with hadolint.
* **Runtime contract**: non-root, works with arbitrary UID (group 0 writable paths), read-only rootfs with emptyDir for
  caches, exec-form CMD, SIGTERM handling, `/health` endpoints, logs to stdout as JSON.
* **Micro-frontends**: each MFE is a static bundle served by an unprivileged nginx (8080) or pushed to a CDN; the shell app
  is the Next.js runtime image. Runtime config injected (env.js) so one image promotes across environments.
* **Pipeline** (Tekton/Harness): buildah with registry cache → Trivy gate → SBOM + cosign → deploy by digest → promote.
* **Admission**: only signed images from the internal registry (ACS or Kyverno), restricted-v2 SCC.

Trade-offs: UBI is larger than distroless but supported and OpenShift-friendly; weekly rebuilds create churn but keep CVE
counts down; templates reduce autonomy but give consistent security posture.

## Design 2: Cut image pull time for a 400-node cluster

Pull time dominates cold starts. Levers: fewer and smaller layers that change (layered jars, standalone output),
shared base layers across services (same base digest), regional registry mirrors / pull-through caches, pre-pulling
DaemonSets for hot images, zstd compression, and lazy pulling (stargz/SOCI) where supported.

## Simulation: pull cost across a fleet

```js run
// Nodes already hold the shared base layers. Each deploy pulls only layers the node does not have.
function fleetPullGB({ nodes, layers, cachedNames }) {
  const perNode = layers.filter((l) => !cachedNames.includes(l.name)).reduce((s, l) => s + l.mb, 0);
  return Math.round((perNode * nodes) / 1024 * 10) / 10;
}
const fat = [{ name: "base", mb: 190 }, { name: "app.jar", mb: 80 }];
const layered = [{ name: "base", mb: 190 }, { name: "deps", mb: 75 }, { name: "app", mb: 3 }];
console.log("fat jar, base cached      ", fleetPullGB({ nodes: 400, layers: fat, cachedNames: ["base"] }), "GB");
console.log("layered, base+deps cached ", fleetPullGB({ nodes: 400, layers: layered, cachedNames: ["base", "deps"] }), "GB");
```

## Exercise: golden image rebuild impact

The golden base image is rebuilt weekly. Each service image must be rebuilt when its base digest changes. Given
services and the base each uses, print how many services need a rebuild when only `node22` changes, and list them
sorted, as `n=<count> <names>`.

```js exercise id=golden-rebuild
const services = { "shell-app": "node22", "mfe-cart": "nginx", "mfe-search": "node22", "orders-api": "jre21", "bff": "node22" };
const changed = ["node22"];
// TODO
```

```text expect id=golden-rebuild
n=3 bff,mfe-search,shell-app
```

```js solution id=golden-rebuild
const services = { "shell-app": "node22", "mfe-cart": "nginx", "mfe-search": "node22", "orders-api": "jre21", "bff": "node22" };
const changed = ["node22"];
const hit = Object.entries(services).filter(([, b]) => changed.includes(b)).map(([n]) => n).sort();
console.log(`n=${hit.length} ${hit.join(",")}`);
```

## Interview check

**Q: Design an image standard for many teams. What goes in it?**
> Approved, regularly patched base images pinned by digest; Dockerfile templates (multi-stage, non-root, exec-form,
> healthy shutdown); a pipeline that builds once, scans with a severity gate, produces SBOM/provenance, signs the
> digest and promotes it; runtime policy enforced at admission. Plus ownership: who patches bases and how fast.

**Q: One image for all environments with a Next.js app: how?**
> Keep environment-specific values out of the build: server-side env vars at runtime, and for client-side values a
> runtime config endpoint or entrypoint-rendered `env.js` instead of `NEXT_PUBLIC_*` build-time inlining.

**Q: How do you roll out a critical base-image CVE fix to 55 services?**
> Patch and publish the golden base, let Renovate (or a pipeline trigger) open digest bumps, rebuild automatically, scan,
> and deploy through normal promotion. SBOMs tell you exactly which images contain the vulnerable package.

**Q: Distroless vs UBI-minimal for an OpenShift estate?**
> Distroless is smaller and has fewer packages; UBI-minimal is Red Hat supported, built for arbitrary UIDs and accepted by
> enterprise support contracts. On OpenShift with Red Hat support, UBI usually wins; elsewhere distroless or hardened images.

**Q: What metrics prove the container platform is healthy?**
> Build duration and cache hit rate, image size trends, open fixable HIGH/CRITICAL counts and age, time-to-patch base
> CVEs, pull times/cold-start latency, OOMKill and restart rates, and percentage of deploys by signed digest.
