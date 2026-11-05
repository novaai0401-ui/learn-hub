---
title: Tekton Triggers, Pipelines as Code and OpenShift GitOps
description: EventListener, TriggerBinding and TriggerTemplate, Pipelines as Code, Argo CD on OpenShift, sync waves and a promotion design.
minutes: 15
objectives:
  - Wire a Git webhook to a PipelineRun with Triggers
  - Explain Pipelines as Code
  - Install and use OpenShift GitOps (Argo CD) with Applications and sync policies
  - Split CI (Tekton) and CD (Argo CD) with a promotion flow
---

## Explain it like I'm 10

This lesson connects pipelines to real events and to deployment. Tekton Triggers start pipelines when something happens, like a Git push. Pipelines as Code keeps pipeline files in the app's repo. OpenShift GitOps (Argo CD) keeps clusters matching what Git says.

Think of a doorbell system. The EventListener is the doorbell. The TriggerBinding reads the visitor's name tag. The TriggerTemplate is the instruction card: "for this visitor, start this pipeline with these details". Interceptors are the peephole: they check the visitor is genuine before opening.

Tiny example: GitHub sends a push webhook. An interceptor checks its signature and that the branch is main. The binding pulls out the commit id, and the template creates a PipelineRun that builds the image and updates a Git config repo. Argo CD notices the change and deploys it to staging, with sync waves ordering the database before the app.

Words to know:
- **EventListener**: a service that receives events.
- **TriggerBinding**: extracts fields from the event.
- **TriggerTemplate**: creates resources such as a PipelineRun.
- **Interceptor**: filters or validates events.
- **Pipelines as Code (PaC)**: pipelines defined in the app repo's .tekton folder.
- **Argo CD / OpenShift GitOps**: a tool syncing cluster state from Git.
- **Sync wave**: ordering for applying resources.

## Tekton Triggers

```text
Git push --webhook--> Route -> EventListener pod --interceptors (GitHub secret check, CEL filter)-->
   TriggerBinding (extract $(body.head_commit.id), $(body.repository.clone_url))
   --> TriggerTemplate (PipelineRun with those params) --> PipelineRun created
```

```yaml
apiVersion: triggers.tekton.dev/v1beta1
kind: EventListener
metadata: { name: web }
spec:
  serviceAccountName: pipeline
  triggers:
    - name: push-main
      interceptors:
        - ref: { name: github }
          params:
            - { name: secretRef, value: { secretName: github-webhook, secretKey: token } }
            - { name: eventTypes, value: [push] }
        - ref: { name: cel }
          params:
            - { name: filter, value: "body.ref == 'refs/heads/main'" }
      bindings:
        - { name: revision, value: $(body.head_commit.id) }
        - { name: git-url, value: $(body.repository.clone_url) }
      template:
        ref: web-ci-template
```

Expose the EventListener's Service with a Route (edge TLS) and register it as the repo webhook.

## Pipelines as Code (PaC)

Part of OpenShift Pipelines: install a GitHub App (or GitLab/Bitbucket webhook) and keep PipelineRuns in
`.tekton/` **in the application repo**. Annotations decide when they run:

```yaml
metadata:
  name: web-pr
  annotations:
    pipelinesascode.tekton.dev/on-event: "[pull_request]"
    pipelinesascode.tekton.dev/on-target-branch: "[main]"
    pipelinesascode.tekton.dev/max-keep-runs: "5"
```

PaC reports status as GitHub checks, supports `/retest` comments and runs untrusted PRs only after an owner's
`/ok-to-test`. It removes the need to hand-write EventListeners.

## OpenShift GitOps (Argo CD)

The **Red Hat OpenShift GitOps** operator installs Argo CD. It creates a default instance in `openshift-gitops`
(for cluster configuration); app teams usually get their own `ArgoCD` instances or AppProjects.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: web-prod, namespace: openshift-gitops }
spec:
  project: team-a
  source:
    repoURL: https://github.com/acme/web-deploy
    path: overlays/prod
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: team-a-prod
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions: [CreateNamespace=false]
```

Senior points:

* The Argo CD application controller's SA needs rights in the target namespace: label the namespace
  `argocd.argoproj.io/managed-by: openshift-gitops` (the operator then creates the RoleBindings).
* **Sync waves** (`argocd.argoproj.io/sync-wave: "-1"`) order resources; **hooks** (`PreSync` Job for DB migrations)
  replace DeploymentConfig lifecycle hooks.
* `selfHeal` reverts manual `oc edit` changes; `prune` deletes objects removed from Git.
* Secrets do not go in Git in plain text: use Sealed Secrets, External Secrets Operator or Vault.
* Route `spec.host` is often left empty and generated, which Argo CD shows as a diff; configure `ignoreDifferences`.

## CI/CD split and promotion

```text
app repo --PR--> PaC PipelineRun: lint, test, build, scan, sign --> push quay.io/acme/web@sha256:D
          --> pipeline opens a PR in deploy repo: overlays/dev image digest = D
deploy repo --merge--> Argo CD syncs dev
          --> promotion PR dev -> staging -> prod (same digest, approvals in Git)
```

Same digest everywhere, every change reviewed in Git, Argo CD as the only thing with write access to prod.

## Simulation: EventListener interceptors

```js run
function eventListener(req, cfg) {
  if (req.headers["X-GitHub-Event"] !== "push") return "rejected: event type";
  if (req.headers["X-Hub-Signature-256"] !== `sha256=${cfg.fakeHmac(req.body)}`) return "rejected: bad signature";
  if (req.body.ref !== "refs/heads/main") return "filtered by CEL: not main";
  const params = { revision: req.body.head_commit.id, "git-url": req.body.repository.clone_url };
  return { kind: "PipelineRun", generateName: "web-ci-", params };
}
const cfg = { fakeHmac: b => `h${b.head_commit.id.length}` }; // stand-in for HMAC-SHA256(secret, body)
const body = { ref: "refs/heads/main", head_commit: { id: "a1b2c3" }, repository: { clone_url: "https://github.com/acme/web" } };
console.log(eventListener({ headers: { "X-GitHub-Event": "push", "X-Hub-Signature-256": "sha256=h6" }, body }, cfg));
console.log(eventListener({ headers: { "X-GitHub-Event": "push", "X-Hub-Signature-256": "sha256=zz" }, body }, cfg));
console.log(eventListener({ headers: { "X-GitHub-Event": "push", "X-Hub-Signature-256": "sha256=h6" }, body: { ...body, ref: "refs/heads/dev" } }, cfg));
```

## Exercise: Argo CD sync status

Write `syncStatus(git, live)` returning `Synced` when every resource in Git matches live, otherwise
`OutOfSync: <names>` listing differing or missing names sorted. With `prune`, live resources not in Git also count.
Print the status for the data below.

```js exercise id=argo-sync
const git = { "deploy/web": { replicas: 3, image: "web@sha256:d" }, "svc/web": { port: 8080 } };
const live = { "deploy/web": { replicas: 5, image: "web@sha256:d" }, "svc/web": { port: 8080 }, "cm/old": { a: 1 } };
function syncStatus(git, live) {
  // TODO
  return "";
}
console.log(syncStatus(git, live));
```

```text expect id=argo-sync
OutOfSync: cm/old,deploy/web
```

```js solution id=argo-sync
const git = { "deploy/web": { replicas: 3, image: "web@sha256:d" }, "svc/web": { port: 8080 } };
const live = { "deploy/web": { replicas: 5, image: "web@sha256:d" }, "svc/web": { port: 8080 }, "cm/old": { a: 1 } };
function syncStatus(git, live) {
  const names = new Set([...Object.keys(git), ...Object.keys(live)]);
  const diff = [...names].filter(n => JSON.stringify(git[n]) !== JSON.stringify(live[n])).sort();
  return diff.length ? `OutOfSync: ${diff.join(",")}` : "Synced";
}
console.log(syncStatus(git, live));
```

## Interview check

**Q: Explain EventListener, TriggerBinding and TriggerTemplate.**

> The EventListener is a pod receiving webhooks, running interceptors to validate and filter. TriggerBindings extract
> fields from the payload into params. The TriggerTemplate is a parameterised PipelineRun it creates.

**Q: What does Pipelines as Code add?**

> PipelineRun definitions in the app repo's `.tekton/` directory, triggered by Git events via a GitHub App, with
> status checks, `/retest` and gated runs for external contributors, no EventListener to maintain.

**Q: Why separate CI (Tekton) from CD (Argo CD)?**

> CI builds and verifies an immutable artifact; CD makes the cluster match Git. The pipeline does not need cluster-admin
> on prod, changes are auditable PRs, drift is healed, and rollback is a Git revert.

**Q: How does Argo CD get permission to deploy into a namespace on OpenShift?**

> Label the namespace `argocd.argoproj.io/managed-by: <argocd namespace>`; the GitOps operator creates RoleBindings for
> that instance's controller. Cluster-scoped resources need extra cluster roles granted to the instance.

**Q: How do you run DB migrations before a rollout in GitOps?**

> A PreSync hook Job or an earlier sync wave, idempotent and backwards-compatible (expand/contract), so the old version
> keeps working during the rollout.
