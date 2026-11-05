---
title: Rapid-fire OpenShift questions
description: Thirty short questions with crisp answers across the whole track, plus a self-quiz you can run.
minutes: 15
objectives:
  - Answer the most-asked OpenShift questions in one or two sentences
  - Spot the version-specific facts interviewers check
---

## Explain it like I'm 10

This lesson is a quick-fire review of the OpenShift track: thirty short questions with crisp answers, plus a self-quiz you can run.

Think of flash cards before a test. Each card asks one thing, and you should answer in a sentence without looking. The ones you hesitate on show you where to revise.

Tiny example: "Route versus Ingress?" A Route is OpenShift's object with extras like re-encrypt TLS and weighted backends; Ingress objects are converted to Routes. "Why do root images fail?" OpenShift runs a random user id, so files must be group-0 writable. "What replaced DeploymentConfig?" The standard Deployment, since 4.14.

Words to know (quick reminders):
- **Route**: exposes a Service on a hostname.
- **SCC**: pod security rules.
- **Arbitrary UID**: a random user id per namespace.
- **ImageStream**: tags pointing to images, with triggers.
- **OLM**: installs and upgrades operators.
- **CVO**: upgrades the platform.
- **Tekton**: in-cluster pipelines.
- **Argo CD**: GitOps deployment.

## Rapid fire

| # | Question | Crisp answer |
|---|---|---|
| 1 | OpenShift vs Kubernetes? | Certified K8s distribution plus RHCOS, operator-managed install/upgrade, Routes, builds, ImageStreams, SCCs, OAuth, OperatorHub, supported add-ons |
| 2 | OKD? | Community upstream of OpenShift, no Red Hat support |
| 3 | ROSA / ARO / OSD? | Managed OpenShift on AWS / Azure / Red Hat-managed on AWS or GCP |
| 4 | What runs the platform upgrade? | The Cluster Version Operator applying the release payload; MCO updates nodes |
| 5 | Node OS? | RHCOS, immutable, configured by MachineConfigs via the MCO |
| 6 | MachineSet? | Keeps N cloud Machines (VMs), like a ReplicaSet for nodes |
| 7 | Project vs namespace? | Project = namespace + metadata + self-service request template |
| 8 | Route vs Ingress? | Route is native with edge/passthrough/re-encrypt and weights; Ingress is converted to Routes |
| 9 | Passthrough route limitation? | No path routing or cookies; router only sees SNI |
| 10 | Re-encrypt pod cert? | Service serving certificate from the service CA |
| 11 | Route 503 page? | No ready endpoints for the route |
| 12 | S2I? | Injects source into a builder image and runs `assemble` to make a runnable image |
| 13 | BuildConfig strategies? | Source, Docker (Buildah), Custom; JenkinsPipeline deprecated |
| 14 | ImageStream? | Tag-to-digest history pointers with imports and triggers, no layers |
| 15 | Image trigger on a Deployment? | `image.openshift.io/triggers` annotation |
| 16 | DeploymentConfig status? | Deprecated in 4.14; use Deployments |
| 17 | Default SCC? | restricted-v2 (since 4.11) |
| 18 | SCC selection order? | Priority, then most restrictive, then name; first that validates |
| 19 | Why random UIDs? | Defence in depth: no root, unique UID range per project |
| 20 | Fix for arbitrary UID? | `chgrp -R 0` + `chmod -R g=u`, non-root USER, port > 1024 |
| 21 | Cross-project image pull? | Grant `system:image-puller` to the pulling SAs |
| 22 | OLM objects? | CatalogSource, OperatorGroup, Subscription, InstallPlan, CSV |
| 23 | Manual approval? | InstallPlans need approving; for change windows |
| 24 | Update channels? | candidate, fast, stable, eus (even minors) |
| 25 | Downgrade? | Not supported; restore etcd backup |
| 26 | Tekton Task vs Pipeline? | Task = steps in one pod; Pipeline = DAG of tasks |
| 27 | finally tasks? | Always run; read `$(tasks.status)` |
| 28 | OpenShift GitOps? | Argo CD via operator; namespaces opt in with `argocd.argoproj.io/managed-by` |
| 29 | Logging 6? | Vector + LokiStack, `observability.openshift.io/v1` ClusterLogForwarder |
| 30 | OpenShift Lightspeed? | In-console gen-AI assistant, operator + OLSConfig + LLM provider; GA May 2025 |

## Self-quiz

```js run
const quiz = [
  { q: "Default SCC on OpenShift 4.11+", a: "restricted-v2" },
  { q: "Version that deprecated DeploymentConfig", a: "4.14" },
  { q: "Route mode for mTLS to the pod", a: "passthrough" },
  { q: "Annotation key for Deployment image triggers", a: "image.openshift.io/triggers" },
  { q: "Channel family for even-numbered long-support minors", a: "eus" },
];
function grade(answers) {
  return quiz.map((x, i) => `${answers[i] === x.a ? "ok  " : "MISS"} ${x.q}${answers[i] === x.a ? "" : ` -> ${x.a}`}`);
}
grade(["restricted-v2", "4.12", "passthrough", "image.openshift.io/triggers", "stable"]).forEach(l => console.log(l));
```

## Exercise: score yourself

Write `score(answers)` returning `"<correct>/<total>"`. Print the score for the answers below.

```js exercise id=quiz-score
const quiz = ["restricted-v2", "4.14", "passthrough", "image.openshift.io/triggers", "eus"];
const answers = ["restricted-v2", "4.14", "reencrypt", "image.openshift.io/triggers", "eus"];
function score(a) {
  // TODO
  return "";
}
console.log(score(answers));
```

```text expect id=quiz-score
4/5
```

```js solution id=quiz-score
const quiz = ["restricted-v2", "4.14", "passthrough", "image.openshift.io/triggers", "eus"];
const answers = ["restricted-v2", "4.14", "reencrypt", "image.openshift.io/triggers", "eus"];
function score(a) {
  return `${a.filter((x, i) => x === quiz[i]).length}/${quiz.length}`;
}
console.log(score(answers));
```

## Interview check

**Q: In one minute, why would a regulated enterprise choose OpenShift?**

> One supported platform across on-prem and clouds, secure defaults (SCCs, random UIDs, RHCOS), operator-managed
> upgrades with EUS releases, integrated CI/CD, GitOps, mesh and observability, and a certified ecosystem.

**Q: What are the OpenShift-only API groups you use most?**

> `route.openshift.io`, `build.openshift.io`, `image.openshift.io`, `project.openshift.io`, `security.openshift.io`
> (SCC), `template.openshift.io`, `config.openshift.io` (cluster config), `machineconfiguration.openshift.io`.

**Q: Name three things that break when you move a Helm chart from EKS to OpenShift.**

> Images that run as root or bind port 80 (SCC/UID), pod specs with fixed `runAsUser` or privileged settings, and
> Ingress annotations specific to another controller. Also NetworkPolicies that do not allow the router.

**Q: What is an infra node?**

> A worker labelled and usually tainted for platform components (router, registry, monitoring, logging), isolating them
> from apps and typically not consuming OpenShift subscriptions.

**Q: What is the single most useful debugging command on OpenShift?**

> `oc get events --sort-by=.lastTimestamp` in the namespace, followed by `oc describe` on the object the events point
> to; `oc debug` for reproducing inside the pod's security context.
