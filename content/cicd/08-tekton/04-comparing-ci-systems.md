---
title: Comparing Harness, Tekton, Jenkins, GitHub Actions and GitLab CI
description: Architecture, execution model, configuration, secrets, extensibility and deployment capabilities of five CI/CD systems, and how to choose.
minutes: 15
objectives:
  - Compare the execution models and trade-offs of the major CI/CD systems
  - Translate the same pipeline into different tools' syntax
  - Argue a tool choice for a given organisation
---

## Explain it like I'm 10

There are many CI/CD systems, such as GitHub Actions, GitLab CI, Jenkins, Tekton and Harness. They do similar jobs but differ in where they run, how pipelines are written, how secrets work and how easily they deploy. This lesson compares them and shows how to choose.

Think of different ways to get to school: walking, bike, bus or car. All get you there. Which is best depends on distance, cost, weather and who you travel with. A good answer explains why one fits your situation, not that one is always the best.

Tiny example: the same pipeline, test then build then deploy, written four ways. In GitHub Actions it is jobs with "needs". In GitLab it is stages. In Jenkins it is a Jenkinsfile with stage blocks. In Tekton it is Tasks with runAfter. The graph is the same; only the dialect changes.

Words to know:
- **Execution model**: how and where jobs run, such as runners, agents or pods.
- **Configuration**: how pipelines are written, usually YAML or Groovy.
- **Extensibility**: plug-ins, actions or reusable tasks.
- **Hosted / self-hosted**: run by the vendor / run by you.
- **Jenkins**: an older, highly customisable CI server.
- **GitLab CI / GitHub Actions**: CI built into those Git platforms.

## The comparison

| | Harness | Tekton | Jenkins | GitHub Actions | GitLab CI |
|---|---|---|---|---|---|
| Model | SaaS (or self-managed) control plane + delegates/build infra | Kubernetes CRDs + controller | Self-hosted controller + agents | SaaS + hosted or self-hosted runners | SaaS or self-managed + runners |
| Config | YAML (studio UI or Git Experience) | Kubernetes YAML | Jenkinsfile (Groovy declarative/scripted) | `.github/workflows/*.yml` | `.gitlab-ci.yml` |
| Unit of execution | Stage pod / step containers | TaskRun pod / step containers | Agent workspace | Job on a runner VM/container | Job on a runner |
| Reuse | Templates (versioned, scoped) | Tasks, StepActions, resolvers (hub, git, bundles) | Shared libraries, plugins | Reusable workflows, composite/JS/Docker actions | `include`, `extends`, CI/CD components |
| Deploy features | Built in: canary/BG steps, CV, approvals, rollback, GitOps | None built in (you write tasks; pair with Argo CD) | Plugins | Environments + protection rules; strategies are DIY | Environments, review apps, deploy freezes; strategies mostly DIY |
| Secrets | Secrets managers, masking, scoped | Kubernetes Secrets, workload identity | Credentials plugin | Repo/org/environment secrets, OIDC to clouds | CI/CD variables, protected/masked, OIDC |
| Supply chain | STO, SCS (SBOM, SLSA) | Chains (signed provenance) | Plugins | Artifact attestations (Sigstore-based), dependency review | Built-in scanners (tier-dependent) |
| Ops burden | Low (SaaS) to medium | High (you run it) | High (plugins, upgrades, controller) | Low | Low (SaaS) to medium |

## How to choose (what interviewers want to hear)

- **Kubernetes-native platform team on OpenShift**: Tekton (OpenShift Pipelines) for CI is supported by Red Hat and runs in-cluster; pair with Argo CD (OpenShift GitOps) for delivery.
- **Enterprise with many teams, strict governance and progressive delivery**: Harness for CD (templates, RBAC, OPA, approvals, CV) is strong; CI can stay where it is (Harness can deploy artifacts built by Jenkins or GitHub Actions via artifact triggers).
- **Code already on GitHub/GitLab**: their native CI minimises context switching and integrates PR checks, merge queues, environments and OIDC.
- **Jenkins**: maximum flexibility and existing investment; costs are plugin sprawl, controller as a single point of failure, Groovy pipelines that are hard to test, and security patching.

The senior answer is rarely "tool X is best" - it is a mapping from **constraints** (where code lives, compliance, team skills, cluster platform, who operates it) to the tool, plus a migration plan.

## The same pipeline in four tools

```yaml
# GitHub Actions
name: ci
on: { pull_request: { branches: [main] } }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci && npm test
  build:
    needs: test
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write, id-token: write }
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t ghcr.io/acme/shop-web:${{ github.sha }} .
```

```yaml
# GitLab CI
stages: [test, build]
test:
  stage: test
  image: node:20-alpine
  cache: { key: { files: [package-lock.json] }, paths: [.npm/] }
  script: [npm ci --cache .npm, npm test]
build:
  stage: build
  needs: [test]
  image: quay.io/buildah/stable
  script: [buildah bud -t $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA .]
  rules: [{ if: $CI_COMMIT_BRANCH == "main" }]
```

```groovy
// Jenkins declarative
pipeline {
  agent { kubernetes { yamlFile 'ci/pod.yaml' } }
  options { timeout(time: 30, unit: 'MINUTES'); disableConcurrentBuilds(abortPrevious: true) }
  stages {
    stage('Test')  { steps { container('node') { sh 'npm ci && npm test' } } }
    stage('Build') { when { branch 'main' } steps { container('kaniko') { sh '/kaniko/executor --destination=reg/shop-web:${GIT_COMMIT}' } } }
  }
  post { always { junit 'reports/*.xml' } }
}
```

Tekton and Harness versions appear in the previous lessons and in module 07.

## Simulation: one DAG, many dialects

```js run
const dag = { test: [], build: ["test"], scan: ["build"], deploy: ["build", "scan"] };
function toActions(dag) {
  return Object.entries(dag).map(([job, needs]) => `  ${job}:${needs.length ? ` { needs: [${needs.join(", ")}] }` : " {}"}`).join("\n");
}
function toTekton(dag) {
  return Object.entries(dag).map(([t, needs]) => `- name: ${t}${needs.length ? `\n  runAfter: [${needs.join(", ")}]` : ""}`).join("\n");
}
console.log("jobs:\n" + toActions(dag));
console.log("tasks:\n" + toTekton(dag));
```

## Exercise: minimal dependencies

Users often over-specify dependencies (`deploy` needs `build` and `scan`, but `scan` already needs `build`). Implement `transitiveReduction(dag)` that removes any direct dependency already implied through another dependency. Keep the remaining order.

```js exercise id=transitive-reduction
function transitiveReduction(dag) {
  // TODO
  return dag;
}
console.log(transitiveReduction({ test: [], build: ["test"], scan: ["build", "test"], deploy: ["build", "scan", "test"] }));
```

```text expect id=transitive-reduction
{
  "test": [],
  "build": [
    "test"
  ],
  "scan": [
    "build"
  ],
  "deploy": [
    "scan"
  ]
}
```

```js solution id=transitive-reduction
function transitiveReduction(dag) {
  const reach = (from, seen = new Set()) => { for (const d of dag[from]) if (!seen.has(d)) { seen.add(d); reach(d, seen); } return seen; };
  const out = {};
  for (const [n, deps] of Object.entries(dag)) {
    out[n] = deps.filter(d => !deps.some(o => o !== d && reach(o).has(d)));
  }
  return out;
}
console.log(transitiveReduction({ test: [], build: ["test"], scan: ["build", "test"], deploy: ["build", "scan", "test"] }));
```

## Interview check

**Q: Tekton vs Jenkins?**
> Tekton is Kubernetes-native: pipelines are CRDs, every task is an ephemeral pod, no central controller state or plugins to manage. Jenkins is a long-lived controller with plugins and agents; more flexible and mature UI, but heavier to operate and secure.

**Q: What does Harness give you that Tekton does not?**
> Deployment intelligence out of the box: canary and blue/green steps, Continuous Verification, approvals with Jira/ServiceNow, rollback, RBAC, templates governance, OPA policies, and a managed control plane. Tekton gives primitives you assemble yourself.

**Q: Your company is on OpenShift with GitHub Enterprise. What do you propose?**
> Depends on constraints, but a common answer: GitHub Actions or OpenShift Pipelines for CI, signed images with provenance, Argo CD (OpenShift GitOps) or Harness CD for deployment with progressive delivery and approvals; templates for consistency.

**Q: How do GitHub Actions and GitLab avoid storing cloud keys?**
> OIDC: the job gets a short-lived signed identity token that the cloud trusts via a federation rule scoped to repo/branch/environment, and exchanges it for temporary credentials.

**Q: What makes Jenkins pipelines hard to maintain at scale?**
> Groovy scripted logic, plugin version conflicts, shared libraries without tests, a stateful controller, and credentials stored centrally. Mitigate with declarative pipelines, Kubernetes agents, configuration as code (JCasC) and minimal plugins.
