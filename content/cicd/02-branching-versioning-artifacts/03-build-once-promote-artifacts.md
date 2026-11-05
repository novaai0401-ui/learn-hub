---
title: Build once, deploy many - artifacts, environments and promotion
description: Immutable artifacts, image tags vs digests, environment promotion paths, externalised configuration and the Next.js build-time env trap.
minutes: 15
objectives:
  - Explain build once, deploy many and why rebuilding per environment is a defect
  - Promote artifacts by digest through environment gates
  - Externalise configuration, including for Next.js where some env vars are inlined at build time
---

## Explain it like I'm 10

Build once, promote means you build your app one time into a sealed package and move that same package through testing and into production. You never rebuild for each environment, because a rebuild could differ from what you tested.

Think of a science fair project. You build it once, the judges test it, and that same project goes on the winners' table. If you built a fresh one for the table, the judges' approval would not apply to it.

Tiny example: CI builds image shop with digest sha256:ab12 and tags it 1.8.0. QA runs sha256:ab12; tests pass. Production deploys sha256:ab12 too. Settings like API URLs come from the environment at startup. The trap: Next.js bakes variables named NEXT_PUBLIC_ into the code at build time, so they cannot change per environment unless you load them at runtime instead.

Words to know:
- **Artifact**: a built output, such as a container image or jar.
- **Immutable**: never changed after creation.
- **Tag**: a movable name for an image, like 1.8.0 or latest.
- **Digest**: a fixed fingerprint of an image's exact contents.
- **Promotion**: moving the same artifact to the next environment.
- **Externalised configuration**: settings supplied at runtime, not baked in.

## The principle

Build the artifact **once**, from one commit, then deploy that **same bytes** to dev, QA, staging and production. Only configuration differs. If you rebuild per environment you are testing something other than what you ship: a dependency could resolve differently, a base image could have moved, a compiler flag could differ.

| Artifact type | Store | Identity |
|---|---|---|
| Container image | Registry (Artifactory, Nexus, Harbor, ECR, Quay, OpenShift internal registry) | `sha256:` digest |
| npm package | npm registry / Artifactory | name@version (immutable once published) |
| Java jar | Maven repository | GAV coordinates; releases immutable |
| Static front-end bundle | Object storage + CDN | content hashes in filenames |
| Helm chart | OCI registry / chart repo | chart version |

## Tags vs digests

A tag (`shop-web:1.8.0`, `:latest`) is a **mutable pointer**. A digest (`shop-web@sha256:9f2c...`) is the content hash of the image manifest and cannot change. Deploy production by digest (or by a tag you make immutable through registry policy), and record the digest in the deployment record.

```bash
docker buildx build -t registry.example.com/shop/web:${GIT_SHA} --push .
crane digest registry.example.com/shop/web:${GIT_SHA}
```

```text
Sample output
sha256:9f2c4a1b7e0d3c5a8b6e2f1d0c9b8a7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a
```

## Promotion

Promotion means **moving the same artifact to the next environment after gates pass**: tests, scans, approvals, change windows. Common implementations:

- Re-tag or copy between repositories (`dev-local` -> `prod-local` in Artifactory) without rebuilding.
- GitOps: a PR that changes the image digest in the `prod` overlay of the config repo.
- Harness: the same service artifact flows through stages targeting different environments, with approvals between.

```text
 build (sha 4e1a) --> dev --> qa --> staging --> [approval] --> prod
                       same digest sha256:9f2c... at every hop
```

## Configuration per environment

12-factor: config that varies between deploys goes in the environment, not the artifact. In Kubernetes: ConfigMaps, Secrets (ideally from Vault / External Secrets), and Helm values or Kustomize overlays per environment.

**Next.js trap:** variables prefixed `NEXT_PUBLIC_` are **inlined into the client bundle at `next build` time**. Building once and deploying to many environments with different `NEXT_PUBLIC_API_URL` values does not work - every environment gets the value present at build. Options:

1. Read config server-side at request time (Server Components, route handlers, `getServerSideProps`) where `process.env` is read at runtime.
2. Serve a runtime config endpoint or inject a `window.__CONFIG__` script from the server.
3. Use relative URLs and let the ingress route per environment.

Non-public `process.env.X` read in server code is evaluated at runtime when the page is dynamically rendered, but statically generated pages capture values at build time.

```js run
// Simulate why rebuilding per environment breaks "what you tested is what you ship".
const registryVersions = { "lodash": ["4.17.20", "4.17.21"] }; // 4.17.21 published between builds
function resolve(range, publishedSoFar) { return publishedSoFar[publishedSoFar.length - 1]; } // simplified ^ resolution, no lockfile
const buildQA = resolve("^4.17.0", registryVersions.lodash.slice(0, 1));
const buildProd = resolve("^4.17.0", registryVersions.lodash);
console.log({ qaTested: buildQA, prodShipped: buildProd, same: buildQA === buildProd });
```

A lockfile plus `npm ci` reduces this risk, but base images, transitive OS packages and build tools can still drift. Building once removes the whole class.

## Exercise: promotion gate

Implement `promote(history, digest, target)` where the path is `dev -> qa -> staging -> prod`. A digest may go to `target` only if it is recorded as `passed` in the previous environment. Return `"promoted <short> to <target>"` (short = first 12 chars of digest) or `"rejected: <short> has not passed <prev>"`. Promotion to `dev` is always allowed.

```js exercise id=promotion-gate
const PATH = ["dev", "qa", "staging", "prod"];
function promote(history, digest, target) {
  // TODO
  return "";
}
const history = [
  { env: "dev", digest: "sha256:9f2c4a1b7e0d3c", result: "passed" },
  { env: "qa", digest: "sha256:9f2c4a1b7e0d3c", result: "passed" },
  { env: "dev", digest: "sha256:11aa22bb33cc44", result: "passed" },
  { env: "qa", digest: "sha256:11aa22bb33cc44", result: "failed" },
];
console.log(promote(history, "sha256:9f2c4a1b7e0d3c", "staging"));
console.log(promote(history, "sha256:11aa22bb33cc44", "staging"));
console.log(promote(history, "sha256:9f2c4a1b7e0d3c", "prod"));
console.log(promote(history, "sha256:ffffffffffff00", "dev"));
```

```text expect id=promotion-gate
promoted sha256:9f2c4 to staging
rejected: sha256:11aa2 has not passed qa
rejected: sha256:9f2c4 has not passed staging
promoted sha256:fffff to dev
```

```js solution id=promotion-gate
const PATH = ["dev", "qa", "staging", "prod"];
function promote(history, digest, target) {
  const short = digest.slice(0, 12);
  const i = PATH.indexOf(target);
  if (i === 0) return `promoted ${short} to ${target}`;
  const prev = PATH[i - 1];
  const ok = history.some(h => h.env === prev && h.digest === digest && h.result === "passed");
  return ok ? `promoted ${short} to ${target}` : `rejected: ${short} has not passed ${prev}`;
}
const history = [
  { env: "dev", digest: "sha256:9f2c4a1b7e0d3c", result: "passed" },
  { env: "qa", digest: "sha256:9f2c4a1b7e0d3c", result: "passed" },
  { env: "dev", digest: "sha256:11aa22bb33cc44", result: "passed" },
  { env: "qa", digest: "sha256:11aa22bb33cc44", result: "failed" },
];
console.log(promote(history, "sha256:9f2c4a1b7e0d3c", "staging"));
console.log(promote(history, "sha256:11aa22bb33cc44", "staging"));
console.log(promote(history, "sha256:9f2c4a1b7e0d3c", "prod"));
console.log(promote(history, "sha256:ffffffffffff00", "dev"));
```

## Interview check

**Q: What does build once, deploy many buy you?**
> The bytes you tested are the bytes you ship. Rebuilding can pull different dependencies, base images or tool versions, so test results would not apply to production.

**Q: Why deploy by digest rather than tag?**
> Tags are mutable; someone can push a new image under `1.8.0` or `latest`. A digest is a content hash, so the deployment is reproducible and auditable, and signatures attach to digests.

**Q: How do you handle per-environment API URLs in a Next.js app built once?**
> Do not use `NEXT_PUBLIC_` for values that differ per environment, since they are inlined at build. Read them on the server at runtime, expose them through a runtime config endpoint or injected script, or use relative URLs behind the ingress.

**Q: What is promotion in a GitOps setup?**
> A commit (usually a PR) that changes the image digest or chart version in the next environment's folder or overlay; Argo CD then syncs it. The PR is the approval and audit record.

**Q: Where do secrets come from if not the artifact?**
> A secrets manager (Vault, cloud secret managers, Harness secrets manager connectors) injected at deploy or run time, often via External Secrets Operator or CSI driver in Kubernetes. Never baked into images.
