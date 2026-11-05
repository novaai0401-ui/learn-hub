---
title: A complete Harness pipeline for a Next.js app
description: CI on Kubernetes build infrastructure with caching, tests, image build and scan, then CD to QA and production on Kubernetes with approval, all in Harness YAML.
minutes: 20
objectives:
  - Read a full Harness CI + CD pipeline for a Next.js app
  - Explain every stage's role, the data passed between stages and the guardrails
  - Validate pipeline structure with a JS checker
---

## Explain it like I'm 10

This lesson builds a full Harness pipeline for a Next.js web app, written in YAML: run tests with caching, build and scan a container image, then deploy to a QA environment and, after approval, to production on Kubernetes.

Think of a toy factory line. Parts are checked (tests), assembled into a boxed toy (image), inspected for safety (scan), tried by a small test group (QA), signed off by a manager (approval), and shipped to shops (production). The same boxed toy goes all the way.

Tiny example: CI stage on Kubernetes build infrastructure restores the npm cache, runs tests, builds the image with the standalone Dockerfile, and scans it. CD stage 1 deploys to QA with a rolling strategy. An approval stage waits for a lead. CD stage 2 deploys the same image digest to prod.

Words to know:
- **YAML**: the text format pipelines are written in.
- **Build infrastructure**: where CI steps run, here a Kubernetes cluster.
- **Cache step**: saves and restores files between runs.
- **Image scan**: checks the image for known vulnerabilities.
- **Standalone output**: Next.js mode producing a small server bundle.
- **Structural validator**: a script checking the pipeline file has the right shape.

## The shape

```text
 [CI: build-test-push] --> [Deploy QA (rolling)] --> [e2e on QA] --> [Approval] --> [Deploy prod (canary + CV)]
        |  outputs: VERSION, image digest                                                    |
        +---------------------------- same artifact everywhere ------------------------------+
```

## Dockerfile (standalone output)

Next.js `output: "standalone"` in `next.config.js` produces a minimal server in `.next/standalone`, which keeps the runtime image small.

```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# OpenShift runs with a random UID in group 0: make files group-readable
COPY --from=build --chown=1001:0 /app/.next/standalone ./
COPY --from=build --chown=1001:0 /app/.next/static ./.next/static
COPY --from=build --chown=1001:0 /app/public ./public
USER 1001
EXPOSE 3000
CMD ["node", "server.js"]
```

## The pipeline

```yaml
pipeline:
  name: shop-web
  identifier: shop_web
  orgIdentifier: retail
  projectIdentifier: shop
  properties:
    ci:
      codebase:
        connectorRef: org.github_shop
        repoName: shop-web
        build: <+input>
  variables:
    - { name: imageRepo, type: String, value: registry.example.com/shop/web }
  stages:
    - stage:
        name: build-test-push
        identifier: ci
        type: CI
        spec:
          cloneCodebase: true
          caching:
            enabled: true
            # custom paths need a key, or Cache Intelligence silently disables itself
            key: shop-web-{{ checksum "package-lock.json" }}
            paths: [/harness/node_modules, /harness/.next/cache]
          infrastructure:
            type: KubernetesDirect
            spec:
              connectorRef: account.ocp_build
              namespace: harness-builds
              automountServiceAccountToken: true
              os: Linux
          execution:
            steps:
              - step:
                  type: Run
                  name: install
                  identifier: install
                  spec:
                    connectorRef: org.dockerhub
                    image: node:20-alpine
                    shell: Sh
                    command: npm ci
              - parallel:
                  - step: { type: Run, name: lint, identifier: lint, spec: { connectorRef: org.dockerhub, image: node:20-alpine, shell: Sh, command: "npm run lint && npx tsc --noEmit" } }
                  - step:
                      type: Run
                      name: unit
                      identifier: unit
                      spec:
                        connectorRef: org.dockerhub
                        image: node:20-alpine
                        shell: Sh
                        command: npx vitest run --reporter=junit --outputFile=reports/junit.xml
                        reports: { type: JUnit, spec: { paths: [reports/junit.xml] } }
              - step:
                  type: Run
                  name: version
                  identifier: version
                  spec:
                    connectorRef: org.dockerhub
                    image: node:20-alpine
                    shell: Sh
                    command: export VERSION=$(node -p "require('./package.json').version")-<+codebase.shortCommitSha>
                    outputVariables: [{ name: VERSION }]
              - step:
                  type: BuildAndPushDockerRegistry
                  name: build and push
                  identifier: build_push
                  spec:
                    connectorRef: org.artifactory_docker
                    repo: <+pipeline.variables.imageRepo>
                    tags: [<+execution.steps.version.output.outputVariables.VERSION>]
                    caching: false   # Docker layer caching = privileged Buildx; keep Kaniko on OpenShift
              - step:
                  type: Background     # STO image scans on Kubernetes build infra need a Docker-in-Docker service
                  name: dind
                  identifier: dind
                  spec: { connectorRef: org.dockerhub, image: docker:dind, shell: Sh, privileged: true }
              - step:
                  type: AquaTrivy
                  name: image scan
                  identifier: trivy
                  spec:
                    mode: orchestration
                    config: default
                    target: { type: container, detection: auto }   # auto: target/variant from image name and tag
                    advanced: { log: { level: info }, fail_on_severity: critical }
                    privileged: true   # orchestration scans of images on Kubernetes need the dind Background step; both need a privileged SCC on OpenShift
                    image:
                      type: docker_v2
                      domain: registry.example.com      # registry host; docs examples use docker.io
                      name: shop/web
                      tag: <+execution.steps.version.output.outputVariables.VERSION>

    - stage:
        name: deploy-qa
        identifier: deploy_qa
        type: Deployment
        spec:
          deploymentType: Kubernetes
          service:
            serviceRef: shop_web
            serviceInputs:
              serviceDefinition:
                type: Kubernetes
                spec:
                  artifacts:
                    primary:
                      primaryArtifactRef: web_image
                      sources:
                        - identifier: web_image
                          type: DockerRegistry
                          spec: { tag: <+pipeline.stages.ci.spec.execution.steps.version.output.outputVariables.VERSION> }
          environment:
            environmentRef: qa
            infrastructureDefinitions: [{ identifier: qa_ocp }]
          execution:
            steps:
              - step: { type: K8sRollingDeploy, name: rolling, identifier: rolling, spec: { skipDryRun: false, pruningEnabled: false }, timeout: 10m }
              - step:
                  type: Run
                  name: e2e smoke
                  identifier: e2e
                  spec:
                    connectorRef: org.dockerhub
                    image: mcr.microsoft.com/playwright:v1.47.2-jammy
                    shell: Bash
                    command: BASE_URL=https://shop-qa.apps.example.com npx playwright test --grep @smoke
            rollbackSteps:
              - step: { type: K8sRollingRollback, name: rollback, identifier: rollback, spec: {}, timeout: 10m }
        failureStrategies:
          - onFailure: { errors: [AllErrors], action: { type: StageRollback } }

    - stage:
        name: prod-approval
        identifier: prod_approval
        type: Approval
        spec:
          execution:
            steps:
              - step:
                  type: HarnessApproval
                  name: release managers
                  identifier: rm
                  timeout: 1d
                  spec:
                    approvalMessage: Promote <+pipeline.stages.ci.spec.execution.steps.version.output.outputVariables.VERSION> to prod
                    includePipelineExecutionHistory: true
                    approvers: { userGroups: [org.release_managers], minimumCount: 1, disallowPipelineExecutor: true }

    - stage:
        name: deploy-prod
        identifier: deploy_prod
        template:
          templateRef: account.k8s_canary_deploy
          versionLabel: "2.1.0"
          templateInputs:
            type: Deployment
            spec:
              service:
                serviceRef: shop_web
                serviceInputs:
                  serviceDefinition:
                    type: Kubernetes
                    spec:
                      artifacts:
                        primary:
                          primaryArtifactRef: web_image
                          sources:
                            - identifier: web_image
                              type: DockerRegistry
                              spec: { tag: <+pipeline.stages.ci.spec.execution.steps.version.output.outputVariables.VERSION> }
              environment:
                environmentRef: prod
                infrastructureDefinitions: [{ identifier: prod_eu_ocp }]
```

Things to defend in an interview:

- **Same tag** flows to QA and prod via the fully qualified output expression; nothing is rebuilt.
- The CI stage on `KubernetesDirect` runs as a pod in the build namespace; on OpenShift the build needs a way to build images without a privileged Docker daemon (Harness's Build and Push steps use Kaniko on Kubernetes build infrastructure; Buildah is the OpenShift-native alternative in a Run step).
- Caching: `stage.spec.caching` is **Cache Intelligence**. It is on by default for new CI stages, auto-detects Node (`package-lock.json`, `yarn.lock`) and other supported tools when default paths are used, and stores the cache in Harness on Harness Cloud but needs a default S3/GCS/Azure object store configured for self-managed (Kubernetes) build infrastructure. Custom `paths` must be absolute (inside `/harness`, or also declared in `sharedPaths`) **and** need a `key`, otherwise Cache Intelligence is disabled. Other fields: `policy: pull | push | pull-push` (default `pull-push`) and `override`. `caching: true` on `BuildAndPushDockerRegistry` is separate: Docker layer caching, which switches the build from Kaniko to BuildKit/Buildx (privileged pods on self-managed Kubernetes, which OpenShift's restricted SCC will not allow).
- Explicit cache steps exist when you want control: `SaveCacheS3`/`RestoreCacheS3` (`connectorRef`, `bucket`, `region`, `key`, `sourcePaths`, `archiveFormat`), `SaveCacheGCS`/`RestoreCacheGCS` (no `region`), and `SaveCache`/`RestoreCache` for the Harness-hosted cache.
- Security scan with STO (`AquaTrivy`, `mode: orchestration`, `config: default`) fails on critical findings before anything deploys. `fail_on_severity` lives under `spec.advanced` and accepts `critical | high | medium | low | none`. On Kubernetes or Docker build infrastructure, orchestrated container scans need a Docker-in-Docker `Background` step; Harness Cloud does not. Both are privileged, which is the main friction on OpenShift build clusters (a dedicated build namespace with a custom SCC, or scan on Harness Cloud).
- The prod stage is a **template** owned by the platform team: it contains canary, CV and rollback.
- `NEXT_PUBLIC_*` values that differ per environment must not be baked in (module 02).

## Simulation: a structural validator

```js run
function validate(p) {
  const errs = [], ids = new Set(), outputs = new Set();
  for (const s of p.stages) {
    if (ids.has(s.id)) errs.push(`duplicate stage id ${s.id}`); ids.add(s.id);
    for (const st of s.steps || []) {
      (st.outputs || []).forEach(o => outputs.add(`${s.id}.${st.id}.${o}`));
      for (const ref of st.uses || []) if (!outputs.has(ref)) errs.push(`${s.id}.${st.id} uses ${ref} which is not produced earlier`);
    }
    if (s.type === "Deployment" && !s.rollback) errs.push(`${s.id}: deployment stage without rollback steps`);
  }
  return errs.length ? errs : ["valid"];
}
const pipeline = {
  stages: [
    { id: "ci", type: "CI", steps: [{ id: "version", outputs: ["VERSION"] }, { id: "build_push", uses: ["ci.version.VERSION"] }] },
    { id: "deploy_qa", type: "Deployment", rollback: true, steps: [{ id: "rolling", uses: ["ci.version.VERSION"] }] },
    { id: "deploy_prod", type: "Deployment", steps: [{ id: "canary", uses: ["ci.version.TAG"] }] },
  ],
};
console.log(validate(pipeline));
```

## Exercise: build the promotion plan

Given the pipeline `stages` (ids, types and an optional `env`) and an `executed` map of stage id to status, return `"next: <stageId>"` for the first stage not yet `Success`, or `"blocked: <stageId> <status>"` if that stage's status is `Failed` or `Rejected`, or `"complete"` if all succeeded. Stages without an entry are pending.

```js exercise id=promotion-plan
function nextStage(stages, executed) {
  // TODO
  return "complete";
}
const stages = [{ id: "ci", type: "CI" }, { id: "deploy_qa", type: "Deployment", env: "qa" }, { id: "prod_approval", type: "Approval" }, { id: "deploy_prod", type: "Deployment", env: "prod" }];
console.log(nextStage(stages, { ci: "Success" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Success", prod_approval: "Rejected" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Failed" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Success", prod_approval: "Success", deploy_prod: "Success" }));
```

```text expect id=promotion-plan
next: deploy_qa
blocked: prod_approval Rejected
blocked: deploy_qa Failed
complete
```

```js solution id=promotion-plan
function nextStage(stages, executed) {
  for (const s of stages) {
    const st = executed[s.id];
    if (st === "Success") continue;
    if (st === "Failed" || st === "Rejected") return `blocked: ${s.id} ${st}`;
    return `next: ${s.id}`;
  }
  return "complete";
}
const stages = [{ id: "ci", type: "CI" }, { id: "deploy_qa", type: "Deployment", env: "qa" }, { id: "prod_approval", type: "Approval" }, { id: "deploy_prod", type: "Deployment", env: "prod" }];
console.log(nextStage(stages, { ci: "Success" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Success", prod_approval: "Rejected" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Failed" }));
console.log(nextStage(stages, { ci: "Success", deploy_qa: "Success", prod_approval: "Success", deploy_prod: "Success" }));
```

## Interview check

**Q: Walk me through your Next.js pipeline.**
> CI clones, installs with a lockfile cache, runs lint/types and unit tests in parallel, computes a version, builds and pushes one image, scans it and fails on criticals. CD deploys that tag to QA with a rolling update and smoke e2e, waits for approval, then the prod stage template runs a canary with Continuous Verification and automatic rollback.

**Q: How does the deploy stage know which image to deploy?**
> The service's artifact tag is a runtime input set to the CI step's output variable through a fully qualified expression, so every stage uses the exact tag built once.

**Q: How do you build images in a Kubernetes or OpenShift build pod without Docker?**
> Harness Build and Push steps on Kubernetes infrastructure use Kaniko; alternatives are Buildah or BuildKit rootless in a Run step. On OpenShift the build pod also needs a suitable SCC.

**Q: Why use standalone output for Next.js images?**
> It traces and copies only the runtime dependencies into `.next/standalone` with a small `server.js`, cutting image size and attack surface. Static assets and `public` must be copied in separately.

**Q: What would you change for a team of 30 front-end apps?**
> Put the CI and deploy stages in versioned account-level templates, use input sets per environment, standardise the Dockerfile and health endpoints, and enforce via OPA that pipelines use the templates.
