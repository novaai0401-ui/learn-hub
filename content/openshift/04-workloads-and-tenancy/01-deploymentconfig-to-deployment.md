---
title: DeploymentConfig is deprecated - migrating to Deployment
description: Why DeploymentConfig was deprecated in OpenShift 4.14, the feature differences, and a step-by-step migration with image triggers and hooks.
minutes: 13
objectives:
  - State when and why DeploymentConfig was deprecated
  - Map each DeploymentConfig feature to its Deployment equivalent
  - Migrate a DeploymentConfig without downtime
---

## Explain it like I'm 10

DeploymentConfig was OpenShift's own way to roll out apps before Kubernetes had a mature Deployment object. It is deprecated since OpenShift 4.14, so teams are moving to the standard Deployment. This lesson maps the differences and shows the migration.

Think of a school that invented its own homework diary years ago, before the national one existed. The national diary now does almost everything, so the school is switching. A few pages, like the "parent signature" page, work differently, so you need to know how to replace them.

Tiny example: a DeploymentConfig with an ImageStream trigger and a pre-deploy hook. Converted: a Deployment with an image trigger annotation, and the hook becomes a separate Job or an init container. Strategy "Rolling" becomes RollingUpdate with similar settings.

Words to know:
- **DeploymentConfig (DC)**: the older OpenShift-only rollout object.
- **Deployment**: the standard Kubernetes rollout object.
- **Deprecated**: still works but planned for removal; do not use for new work.
- **Lifecycle hook**: a step run before or after a rollout in a DC.
- **Image trigger annotation**: makes a Deployment redeploy on ImageStream changes.
- **Migration**: converting objects from the old kind to the new.

## The status

* **OpenShift 4.14 deprecated the `DeploymentConfig` API** (`apps.openshift.io/v1`). Existing objects keep working
  and receive security and critical fixes only. Red Hat has stated no current plan to remove it, but new work should
  use `apps/v1` Deployments (Red Hat KB 7041372).
* From 4.14, `DeploymentConfig` is an **optional cluster capability**; new clusters can be installed without it.
* Why: DCs are built on **ReplicationControllers**, which upstream no longer develops; they are OpenShift-only, and
  their design (a deployer pod drives the rollout) favours **consistency** over availability, so a rollout stalls if
  the deployer pod's node fails.

## Feature map

| DeploymentConfig | Deployment |
|---|---|
| ReplicationController per revision | ReplicaSet per revision |
| Deployer pod runs the rollout | Controller manager runs it (survives node loss) |
| `triggers: ImageChange` | `image.openshift.io/triggers` annotation (`oc set triggers`) |
| `triggers: ConfigChange` | Default behaviour: any template change rolls out |
| Lifecycle hooks `pre`, `mid`, `post` | No equivalent: use init containers, a Job, Helm hooks, Argo CD sync hooks, or Tekton steps |
| `strategy: Rolling` / `Recreate` / `Custom` | `RollingUpdate` / `Recreate` |
| `oc rollout latest dc/x` | `oc rollout restart deploy/x` |
| `oc rollback dc/x` | `oc rollout undo deploy/x` |
| Automatic rollback on failure | No auto rollback; `progressDeadlineSeconds` marks it failed; rollback with Argo Rollouts or CI |
| Proportional scaling not supported | Proportional scaling during rollouts |

## Migration steps

```bash
oc get dc web -o yaml > dc.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  annotations:
    image.openshift.io/triggers: '[{"from":{"kind":"ImageStreamTag","name":"web:prod"},"fieldPath":"spec.template.spec.containers[?(@.name==\"web\")].image"}]'
spec:
  replicas: 3
  selector:
    matchLabels: { app: web }          # DC used spec.selector as a plain map; Deployment needs matchLabels
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
  template:
    metadata:
      labels: { app: web, deployment: web }
    spec:
      containers:
        - name: web
          image: ' '                    # the trigger fills this in
          ports: [{ containerPort: 8080 }]
```

1. Write the Deployment with the **same pod labels** the Service selects, so new pods join the existing Service.
2. Replace image triggers with the annotation; replace hooks with Jobs or init containers.
3. Apply it, scale it up, verify readiness and traffic.
4. Scale the DC to 0, then delete it (`oc delete dc web`). Its RCs go with it.
5. Update pipelines, `oc rollout latest` calls, templates and Helm charts that create DCs.

## Simulation: convert a DC object

```js run
function convertDC(dc) {
  const out = {
    apiVersion: "apps/v1", kind: "Deployment",
    metadata: { name: dc.metadata.name, annotations: {} },
    spec: {
      replicas: dc.spec.replicas,
      selector: { matchLabels: dc.spec.selector },
      strategy: { type: dc.spec.strategy.type === "Rolling" ? "RollingUpdate" : "Recreate" },
      template: dc.spec.template,
    },
  };
  const warnings = [];
  for (const t of dc.spec.triggers ?? []) {
    if (t.type === "ImageChange") {
      const p = t.imageChangeParams;
      out.metadata.annotations["image.openshift.io/triggers"] = JSON.stringify(p.containerNames.map(c => ({
        from: { kind: "ImageStreamTag", name: p.from.name },
        fieldPath: `spec.template.spec.containers[?(@.name=="${c}")].image`,
      })));
    }
  }
  for (const h of ["pre", "mid", "post"]) if (dc.spec.strategy.rollingParams?.[h]) warnings.push(`${h} hook has no Deployment equivalent: use a Job or init container`);
  if (dc.spec.strategy.type === "Custom") warnings.push("Custom strategy unsupported");
  return { out, warnings };
}
const dc = {
  metadata: { name: "web" },
  spec: {
    replicas: 2, selector: { app: "web" },
    strategy: { type: "Rolling", rollingParams: { pre: { execNewPod: { command: ["./migrate"] } } } },
    triggers: [{ type: "ConfigChange" }, { type: "ImageChange", imageChangeParams: { containerNames: ["web"], from: { name: "web:prod" } } }],
    template: { metadata: { labels: { app: "web" } }, spec: { containers: [{ name: "web", image: " " }] } },
  },
};
const r = convertDC(dc);
console.log(r.out.spec.selector, r.out.spec.strategy);
console.log(r.out.metadata.annotations["image.openshift.io/triggers"]);
console.log(r.warnings);
```

## Exercise: command translation

Map each DC command to its Deployment equivalent. Print the translations, one per line.

```js exercise id=dc-cmds
const cmds = ["oc rollout latest dc/web", "oc rollback dc/web"];
function translate(c) {
  // TODO: rollout latest -> rollout restart deploy/web ; rollback -> rollout undo deploy/web
  return c;
}
cmds.forEach(c => console.log(translate(c)));
```

```text expect id=dc-cmds
oc rollout restart deploy/web
oc rollout undo deploy/web
```

```js solution id=dc-cmds
const cmds = ["oc rollout latest dc/web", "oc rollback dc/web"];
function translate(c) {
  const name = c.split("dc/")[1];
  if (c.startsWith("oc rollout latest")) return `oc rollout restart deploy/${name}`;
  if (c.startsWith("oc rollback")) return `oc rollout undo deploy/${name}`;
  return c;
}
cmds.forEach(c => console.log(translate(c)));
```

## Interview check

**Q: Is DeploymentConfig still supported?**

> Deprecated since OpenShift 4.14: existing DCs work with security and critical fixes, no new features, and it is an
> optional capability on new installs. Use Deployments.

**Q: Why did Red Hat deprecate it?**

> It is OpenShift-only, built on ReplicationControllers that upstream has stopped evolving, and its deployer-pod design
> makes rollouts stall if that pod's node dies. Deployments are portable and controller-driven.

**Q: How do you replace DC image triggers?**

> The `image.openshift.io/triggers` annotation on the Deployment, set with `oc set triggers deploy/x --from-image=is:tag -c container`.
> Or, in GitOps, update the digest in Git instead of using triggers.

**Q: How do you replace a pre-deployment hook that ran DB migrations?**

> A Kubernetes Job run before the rollout by the pipeline, an Argo CD PreSync hook, a Helm pre-upgrade hook, or an init
> container if the migration is idempotent and safe to run concurrently.

**Q: How do you migrate without downtime?**

> Create the Deployment with the same pod labels the Service selects, scale it up and verify, then scale the DC to zero
> and delete it. Update pipelines that call DC commands.
