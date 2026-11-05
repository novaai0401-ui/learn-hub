---
title: S2I and BuildConfig
description: Source-to-Image, the BuildConfig strategies (Source, Docker, Custom), build triggers, and what a build actually produces.
minutes: 14
objectives:
  - Explain the S2I lifecycle (assemble, run, save-artifacts)
  - Write a BuildConfig with Source and Docker strategies and an ImageStreamTag output
  - Configure ConfigChange, ImageChange and webhook triggers
  - Know when to build in-cluster vs in CI
---

## Explain it like I'm 10

OpenShift can turn your source code into a runnable container image inside the cluster. Source-to-Image (S2I) does it without you writing a Dockerfile, and a BuildConfig describes how and when a build should happen.

Think of a bread machine. You pour in ingredients (your code) and pick a programme (a builder image for Node.js or Java). The machine knows how to mix, knead and bake, and out comes a loaf (an image). The BuildConfig is the note taped to the machine: "use the Node programme, and bake again whenever new flour arrives".

Tiny example: a BuildConfig points to a Git repo and the nodejs builder image. A webhook fires on each push, a build starts, and the result is pushed as "shop:latest" to the internal registry.

Words to know:
- **Image**: a packaged, ready-to-run container file system.
- **S2I (Source-to-Image)**: builds images by injecting source into a builder image.
- **Builder image**: an image that knows how to build a given language.
- **BuildConfig**: an object describing build source, strategy, output and triggers.
- **Source / Docker / Custom strategy**: S2I / a Dockerfile / your own builder.
- **Build trigger**: an event that starts a build, such as a Git webhook or image change.

## Source-to-Image (S2I)

**S2I** turns source code into a runnable image **without a Dockerfile**. A *builder image* (for example
`ubi9/nodejs-22`, `ubi9/openjdk-21`) contains the language runtime plus S2I scripts in `/usr/libexec/s2i`:

| Script | When | Does |
|---|---|---|
| `assemble` | build | copy source to `/opt/app-root/src` (or similar), `npm ci` / `mvn package` |
| `run` | runtime | the image's start command |
| `save-artifacts` | incremental builds | stream reusable deps (`node_modules`, `~/.m2`) to the next build |
| `usage` | optional | help text |

```text
git repo --clone--> build pod --inject source into builder image--> assemble --> commit layer --> push
                                                                         image to ImageStreamTag web:latest
```

Override scripts by putting your own in `.s2i/bin/` in the repo, and set build env in `.s2i/environment`.
Red Hat builder images run as a **non-root** user with group 0 permissions, so their output already works with
arbitrary UIDs (module 05).

## BuildConfig

```yaml
apiVersion: build.openshift.io/v1
kind: BuildConfig
metadata:
  name: web
spec:
  source:
    git:
      uri: https://github.com/acme/web.git
      ref: main
    contextDir: apps/web
    sourceSecret:
      name: git-creds
  strategy:
    sourceStrategy:              # S2I
      from:
        kind: ImageStreamTag
        namespace: openshift
        name: nodejs:22-ubi9
      env:
        - name: NPM_CONFIG_PRODUCTION
          value: "false"
      incremental: true
  output:
    to:
      kind: ImageStreamTag
      name: web:latest
  triggers:
    - type: ConfigChange          # build when the BuildConfig is created/changed
    - type: ImageChange           # rebuild when the builder image (nodejs:22-ubi9) updates
      imageChange: {}
    - type: GitHub
      github:
        secretReference:
          name: web-webhook
  runPolicy: Serial               # or Parallel, SerialLatestOnly
  resources:
    limits: { cpu: "2", memory: 2Gi }
```

Strategies:

* **Source** (S2I), shown above.
* **Docker**: `dockerStrategy: { dockerfilePath: Dockerfile }`. Built with **Buildah** inside the build pod (no Docker
  daemon). `dockerStrategy.from` overrides the `FROM` image.
* **Custom**: your own builder image does anything; needs elevated permissions, rarely used.
* **JenkinsPipeline**: deprecated since 4.3; use OpenShift Pipelines (Tekton).
* **Binary source**: `oc start-build web --from-dir=. --follow` streams local files or an artifact (`--from-file=app.jar`).

Each run creates a **Build** object (`web-1`, `web-2`) and a build pod. `oc logs -f bc/web`, `oc cancel-build web-3`.

## In-cluster builds vs CI

| In-cluster BuildConfig/S2I | Build in CI (Tekton, Jenkins, GitHub Actions), push to a registry |
|---|---|
| Simple, image goes straight to an ImageStream | One image promoted across clusters and environments |
| Uses cluster capacity, build pods need permissions | Build once, scan, sign, deploy the same digest |
| Good for dev namespaces | The norm for production |

A senior answer: **build once, deploy many**. Building separately in each environment means prod runs a binary that
was never tested.

## Simulation: build trigger evaluation

```js run
function shouldBuild(bc, event) {
  for (const t of bc.triggers) {
    if (t.type === "ConfigChange" && event.kind === "bc-created") return "ConfigChange";
    if (t.type === "ImageChange" && event.kind === "image-updated" && event.ist === bc.from) return `ImageChange(${event.ist})`;
    if (t.type === "GitHub" && event.kind === "push" && event.secret === t.secret && event.ref === bc.ref) return "GitHub webhook";
  }
  return "no build";
}
const bc = { from: "nodejs:22-ubi9", ref: "main", triggers: [
  { type: "ConfigChange" }, { type: "ImageChange" }, { type: "GitHub", secret: "s3cr3t" } ] };
const events = [
  { kind: "bc-created" },
  { kind: "image-updated", ist: "nodejs:22-ubi9" },
  { kind: "image-updated", ist: "python:3.12-ubi9" },
  { kind: "push", ref: "main", secret: "s3cr3t" },
  { kind: "push", ref: "feature-x", secret: "s3cr3t" },
  { kind: "push", ref: "main", secret: "wrong" },
];
events.forEach(e => console.log(JSON.stringify(e), "=>", shouldBuild(bc, e)));
```

Simplification: the real GitHub webhook checks the secret in the URL path and the branch in the payload; a mismatched
branch is accepted by the endpoint but no build is started.

## Exercise: runPolicy SerialLatestOnly

Builds 1-4 are queued while build 1 runs. With `SerialLatestOnly`, queued builds except the newest are cancelled.
Given `queue = [2, 3, 4]` print which run and which are cancelled as `run=4 cancelled=2,3`.

```js exercise id=serial-latest
const queue = [2, 3, 4];
function serialLatestOnly(q) {
  // TODO
  return "";
}
console.log(serialLatestOnly(queue));
```

```text expect id=serial-latest
run=4 cancelled=2,3
```

```js solution id=serial-latest
const queue = [2, 3, 4];
function serialLatestOnly(q) {
  const latest = q[q.length - 1];
  return `run=${latest} cancelled=${q.slice(0, -1).join(",")}`;
}
console.log(serialLatestOnly(queue));
```

## Interview check

**Q: What is S2I and why use it over a Dockerfile?**

> Source-to-Image injects source into a builder image and runs its `assemble` script to produce a runnable image. No
> Dockerfile to maintain, consistent hardened base images, incremental builds, and non-root output. Dockerfiles give
> more control (multi-stage, custom OS packages).

**Q: Which BuildConfig strategies exist?**

> Source (S2I), Docker (Buildah inside a build pod), Custom, and the deprecated JenkinsPipeline. Sources can be Git,
> a Dockerfile inline, images, or binary uploads.

**Q: How does a BuildConfig rebuild automatically when a base image gets a CVE fix?**

> An ImageChange trigger on the builder ImageStreamTag. When the tag is re-imported with a new digest, a new build
> starts, and downstream image triggers redeploy the app.

**Q: Would you build production images inside the production cluster?**

> Usually not. Build once in CI, scan and sign, push to a registry, and promote the same digest through environments.
> In-cluster builds are fine for dev namespaces.

**Q: How do Docker-strategy builds run without a Docker daemon?**

> The build pod uses Buildah to build the Dockerfile; there is no daemon or docker.sock mounted. The build pod runs
> with the builder service account's permissions.
