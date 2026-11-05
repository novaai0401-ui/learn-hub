---
title: Harness GitOps and Git Experience
description: Pipelines as code with Harness Git Experience (remote entities, branches, PR-based changes) and Harness GitOps (Argo CD-based agents, applications and PR pipelines).
minutes: 15
objectives:
  - Store pipelines, templates and input sets in Git with Git Experience and explain how branches are resolved
  - Describe Harness GitOps architecture and how it relates to Argo CD
  - Build a GitOps promotion that updates a config repo
---

## Explain it like I'm 10

Two Harness features connect it to Git. Git Experience stores pipelines and other Harness objects as files in your Git repo, changed through pull requests. Harness GitOps runs Argo CD agents that keep clusters matching what Git says.

Think of a class rule book. With Git Experience, the rule book (pipeline) is kept in the class's shared binder (Git) instead of the teacher's desk, and any change is a proposal everyone can review. With GitOps, a monitor walks the room checking that every desk matches the seating chart in the binder and fixes any that do not.

Tiny example: a pipeline lives at .harness/deploy.yaml on main. You edit it on a branch and open a PR. Separately, a release pipeline opens a PR that changes "image: shop:1.8" to "shop:1.9" in the config repo; after merge, the GitOps agent syncs the cluster.

Words to know:
- **Git Experience**: Harness objects stored remotely in Git.
- **Remote entity**: a pipeline or template whose source of truth is a Git file.
- **Harness GitOps**: Harness's managed Argo CD-based GitOps.
- **GitOps agent**: the component in the cluster that syncs from Git.
- **Application**: a GitOps object linking a repo path to a cluster.
- **Release repo**: the Git repo holding deployment configuration.

## Git Experience: pipelines as code

With Git Experience, Harness entities (pipelines, templates, input sets, services, environments, infrastructure definitions) can be stored **remotely** in a Git repository instead of **inline** in the Harness database. The YAML file is the source of truth.

- On creation you choose **Inline** or **Remote** and, for remote, the connector, repo, branch and file path, for example `.harness/pipelines/shop-web.yaml`.
- When you run or edit a remote pipeline you pick a **branch**; Harness fetches the YAML from that branch. So a feature branch can change its own pipeline, reviewed in the same PR as the code.
- Edits in the Harness UI become commits (to the same branch or a new branch with a PR).
- Remote templates referenced from a remote pipeline are resolved from the same branch when they are in the same repo, otherwise from their default branch (or the branch you specify).
- Harness caches remote YAML and refreshes via webhooks; you can force reload from Git.
- Older "bi-directional sync" Git Sync was the previous generation; Git Experience is the current model.

```text
shop-web repo
  .harness/
    pipelines/shop-web.yaml
    inputsets/prod-eu.yaml
  deploy/k8s/*.yaml
  src/...
```

Governance: protect `.harness/` with CODEOWNERS so platform engineers review pipeline changes; combine with OPA policies evaluated on save and run.

## Harness GitOps

Harness GitOps is a managed GitOps service built on **Argo CD**:

- A **GitOps Agent** (installed in the cluster, contains Argo CD components) connects outbound to Harness, like a delegate.
- **Clusters**, **repositories** and **applications** are Argo CD concepts surfaced in Harness, with ApplicationSets for multi-cluster generation.
- An existing Argo CD instance can be **brought under** a Harness agent (BYOA - bring your own Argo).
- **PR pipelines**: a CD stage (`deploymentType: Kubernetes`, `gitOpsEnabled: true`) with GitOps steps, so promotion is a pipeline with approvals while the actual apply is Argo CD's pull-based sync. Step `type` values as in the Harness PR-pipeline docs and v0 schema:

| Step | `type` | What it does |
|---|---|---|
| Update Release Repo | `GitOpsUpdateReleaseRepo` | Commits config changes (image tag, values) to the release repo and raises a PR; `variables`, `prTitle`, `allowNoFilesChanged` |
| Merge PR | `MergePR` | Merges that PR; `mergeStrategy`, `deleteSourceBranch` |
| Fetch Linked Apps | `GitOpsFetchLinkedApps` | Finds the Argo CD applications linked to the service and environment. ApplicationSet workflows only |
| GitOps Sync | `GitOpsSync` | Syncs the applications (`applicationsList`, `prune`, `waitTillHealthy`, `failOnTimeout`); uses Fetch Linked Apps output when present |
| Revert PR | `RevertPR` | Reverts the merged commit (`commitId` from `<+execution.steps.<id>.updateReleaseRepoOutcome.commitId>`); used in `rollbackSteps` with another `MergePR` |
| Others | `UpdateGitOpsApp`, `GitOpsRollback`, `GitOpsGetAppDetails` | Patch an app's values/revision, roll an app back, read app status |

Harness's docs say the Deployment Repository manifest on GitOps services is deprecated and stops working on 4 October 2026; services must use ApplicationSet references instead. Expect interviewers who use Harness GitOps to ask whether you model environments with ApplicationSets.

```text
 CI builds image --> CD stage: update config repo (PR) --> approval --> merge PR --> Argo CD (agent) syncs cluster
                                                                         |
                                                     cluster pulls desired state from Git
```

When to use which: **Harness CD (push)** gives rich strategies (canary steps, CV, step-level rollback) and works without a config repo; **GitOps (pull)** gives Git as the audit log, drift detection and self-healing. Many organisations use GitOps for platform/config and Harness CD or Argo Rollouts for progressive delivery.

## Simulation: update the release repo

```js run
// Config repo modelled as files -> YAML-like objects.
const repo = {
  "envs/qa/values.yaml": { image: { tag: "1.7.0-aa11" }, replicas: 2 },
  "envs/prod/values.yaml": { image: { tag: "1.6.3-ff00" }, replicas: 6 },
};
function updateReleaseRepo(repo, env, changes) {
  const path = `envs/${env}/values.yaml`;
  const before = repo[path];
  const after = structuredClone(before);
  const diff = [];
  for (const [k, v] of Object.entries(changes)) {
    const keys = k.split(".");
    let o = after; keys.slice(0, -1).forEach(x => (o = o[x]));
    const last = keys[keys.length - 1];
    if (o[last] !== v) { diff.push(`${path}: ${k} ${o[last]} -> ${v}`); o[last] = v; }
  }
  return { repo: { ...repo, [path]: after }, diff };
}
const r = updateReleaseRepo(repo, "prod", { "image.tag": "1.7.0-aa11" });
console.log(r.diff);
console.log(updateReleaseRepo(r.repo, "prod", { "image.tag": "1.7.0-aa11" }).diff);
```

The second call produces an empty diff: an idempotent promotion step should not open an empty PR.

## Exercise: resolve remote entity branches

Implement `resolveBranch(entity, ctx)` for Git Experience: an inline entity returns `"inline"`; a remote entity in the **same repo** as the running pipeline uses `ctx.branch`; a remote entity in another repo uses `entity.branch` if set, else that repo's `defaultBranch`. Return `"<repo>@<branch>:<path>"`.

```js exercise id=git-exp-branch
function resolveBranch(entity, ctx) {
  // TODO
  return "inline";
}
const ctx = { repo: "shop-web", branch: "feature/new-cache" };
console.log(resolveBranch({ storeType: "INLINE" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "shop-web", path: ".harness/inputsets/prod.yaml" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "platform-templates", defaultBranch: "main", path: "templates/canary.yaml" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "platform-templates", defaultBranch: "main", branch: "v2", path: "templates/canary.yaml" }, ctx));
```

```text expect id=git-exp-branch
inline
shop-web@feature/new-cache:.harness/inputsets/prod.yaml
platform-templates@main:templates/canary.yaml
platform-templates@v2:templates/canary.yaml
```

```js solution id=git-exp-branch
function resolveBranch(entity, ctx) {
  if (entity.storeType === "INLINE") return "inline";
  const branch = entity.repo === ctx.repo ? ctx.branch : (entity.branch || entity.defaultBranch);
  return `${entity.repo}@${branch}:${entity.path}`;
}
const ctx = { repo: "shop-web", branch: "feature/new-cache" };
console.log(resolveBranch({ storeType: "INLINE" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "shop-web", path: ".harness/inputsets/prod.yaml" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "platform-templates", defaultBranch: "main", path: "templates/canary.yaml" }, ctx));
console.log(resolveBranch({ storeType: "REMOTE", repo: "platform-templates", defaultBranch: "main", branch: "v2", path: "templates/canary.yaml" }, ctx));
```

Simplification: Harness's exact rules for cross-repo references have options (you can set the branch on the reference); check the docs for your version.

## Interview check

**Q: Inline vs remote pipelines in Harness?**
> Inline YAML is stored in Harness. Remote YAML lives in your Git repo (Git Experience); Harness fetches it per branch, UI edits become commits, and changes go through PR review.

**Q: How does a feature branch test a pipeline change safely?**
> With a remote pipeline, run it selecting the feature branch; Harness loads that branch's YAML. Combine with non-prod environments only, and OPA policies so a branch cannot target production.

**Q: What is Harness GitOps under the hood?**
> Argo CD, run through a Harness GitOps Agent in your cluster that connects outbound to Harness, with Harness adding UI, RBAC, multi-agent management and PR pipeline steps.

**Q: Push-based Harness CD vs GitOps?**
> Push CD runs deployments from the pipeline with rich strategies and verification. GitOps makes Git the desired state and the cluster pulls it, giving audit, drift detection and self-heal; promotion is a commit or PR to the config repo.

**Q: How do you promote with GitOps in Harness?**
> A PR pipeline: `GitOpsUpdateReleaseRepo` writes the new tag into the environment's values and raises a PR, an approval gates it, `MergePR` merges it, `GitOpsFetchLinkedApps` (ApplicationSet setups) finds the apps and `GitOpsSync` syncs them and waits for Healthy. Rollback steps run `RevertPR` and `MergePR`, so even rollback is a Git commit.
