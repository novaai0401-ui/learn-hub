---
title: Harness CD on Kubernetes and OpenShift in depth
description: Kubernetes vs Native Helm deployment types, manifest types including OpenShift templates, Harness-managed canary internals, Overrides V2 priority, and running delegates at scale.
minutes: 20
objectives:
  - Choose between the Kubernetes and Native Helm deployment types and explain what each runs
  - Explain how Harness-managed canary steps create, label, size and clean up canary workloads
  - Resolve a value through Overrides V2 priority and scope rules
  - Size, scale and upgrade delegates for many teams and clusters
---

## Explain it like I'm 10

This lesson digs into how Harness deploys to Kubernetes and OpenShift: two ways of handling Helm charts, the kinds of manifests supported, how its canary works step by step, how settings are overridden, and running many delegates.

Think of delivering furniture. One way, the company unpacks the flat-pack kit and assembles each piece themselves (Harness renders Helm and applies it). The other, the kit's own instruction robot does it (native Helm). Overrides are like sticky notes changing colour or size, where the most specific note wins.

Tiny example: service "shop" says replicas 2. The prod environment override says 4. A service-specific override for prod says 6. Overrides V2 picks 6, the most specific one. A Harness-managed canary creates a separate "shop-canary" deployment, verifies it, then deletes it before the primary rolls.

Words to know:
- **Kubernetes deployment type**: Harness renders manifests and applies them.
- **Native Helm**: Harness runs Helm itself, keeping Helm release history.
- **Manifest types**: plain K8s YAML, Helm, Kustomize, OpenShift templates.
- **Overrides V2**: layered setting overrides by environment, service and infrastructure.
- **Canary deployment object**: a temporary separate deployment for canary pods.
- **Delegate at scale**: many delegates with selectors and auto-upgrade.

## Two ways to deploy a Helm chart

A Harness service has a **deployment type**. For Kubernetes targets the two that matter are `Kubernetes` and `NativeHelm`. Both can take a Helm chart, which is the source of most confusion.

| | `Kubernetes` deployment type | `NativeHelm` deployment type |
|---|---|---|
| Manifest types | `K8sManifest` (plain YAML with Go-template values), `HelmChart`, `Kustomize`, `OpenshiftTemplate` (+ `OpenshiftParam`) | `HelmChart` (+ values files) |
| What the delegate runs | Fetch files, `helm template` (for charts) to render one manifest, then `kubectl apply` | `helm install` / `helm upgrade` |
| Release record | Harness release history stored in a Secret in the target namespace | Helm's own release Secrets (`helm history`) |
| Rollback | Harness re-applies the previous release's manifests (`K8sRollingRollback`) | `helm rollback <release>` |
| Versioning | Harness versions ConfigMaps and Secrets (`-1`, `-2` suffix) so a rollback gets the old config | No Harness versioning |
| Helm features | Hooks, subcharts' lifecycle and `helm test` are not run as Helm would, because Helm does not install anything | Full Helm semantics: hooks, dependencies, `helm test` |
| Strategies | `K8sRollingDeploy`, `K8sCanaryDeploy`, `K8sBlueGreenDeploy`, `K8sApply`, traffic routing, scale, patch | `HelmDeploy`, plus Helm canary and blue/green steps |

How to choose, the answer an interviewer wants:

- Pick **Kubernetes** when you want Harness's canary and blue/green steps, config versioning and Harness-driven rollback, and the chart is your own and does not depend on Helm hooks.
- Pick **Native Helm** when the chart relies on hooks (migrations as `pre-upgrade` Jobs, CRD installs), subchart dependencies, or when other tools (`helm list`, Argo CD's Helm view, operators) must see a real Helm release. Commodity third-party charts usually fall here.
- Do not switch a running release between the two. Kubernetes type leaves no Helm release, so Native Helm would try a fresh install over existing objects; the other way round, Helm still thinks it owns the objects.

## OpenShift specifics

- Infrastructure: `KubernetesDirect` (cluster connector, namespace, release name) works for OpenShift; there is no separate OpenShift infrastructure type.
- Manifests: plain Deployments plus `Route` objects are the common case. Old OpenShift template projects use the `OpenshiftTemplate` manifest with `OpenshiftParam` files, and Overrides V2 can override `OpenshiftParam` per environment.
- `DeploymentConfig` is deprecated since OpenShift 4.14; Harness canary and blue/green steps target Deployments.
- Security: the restricted-v2 SCC gives pods a random UID, so images must run as non-root with group-0-writable paths. The delegate's service account needs RBAC in each target namespace (create, get, list, patch, delete on the kinds you deploy, plus Secrets for the release history).

## Harness-managed canary, step by step

```yaml
execution:
  steps:
    - step:
        type: K8sCanaryDeploy
        name: canary
        identifier: canary
        timeout: 10m
        spec:
          instanceSelection: { type: Percentage, spec: { percentage: 25 } }
          skipDryRun: false
    - step: { type: Verify, name: verify, identifier: verify, timeout: 1h,
              spec: { type: Canary, monitoredService: { type: Default, spec: {} },
                      spec: { sensitivity: High, duration: 15m } } }
    - step: { type: K8sCanaryDelete, name: canary delete, identifier: canary_delete, spec: {}, timeout: 10m }
    - step: { type: K8sRollingDeploy, name: primary, identifier: primary, spec: { skipDryRun: false }, timeout: 15m }
  rollbackSteps:
    - step: { type: K8sCanaryDelete, name: canary delete, identifier: rb_canary_delete, spec: {}, timeout: 10m }
    - step: { type: K8sRollingRollback, name: rollback, identifier: rb_rollback, spec: {}, timeout: 10m }
```

What happens on the cluster:

1. `K8sCanaryDeploy` renders the **new** manifests and creates `<name>-canary` (Deployment, and an HPA as `<hpa>-canary` if you ship one) with `percentage x replicas` pods, **rounded up**. Canary pods carry `harness.io/track: canary`; the stable Deployment gets `harness.io/track: stable`.
2. The canary pods match the Service's selector, so they get a share of traffic proportional to pod count. For an exact weight, add a traffic routing step (Istio or SMI) instead of relying on pod ratio.
3. `Verify` with `type: Canary` compares canary nodes with stable nodes, which is why health-source metrics need a pod or host label.
4. `K8sCanaryDelete` removes the canary workloads; `K8sRollingDeploy` then rolls the stable Deployment to the new version.
5. On failure, rollback deletes the canary. The stable Deployment was never changed, so there is nothing else to undo, unless the failure came after the rolling step, in which case `K8sRollingRollback` re-applies the previous release.

The v0 schema also lists `canaryType: Standard | Progressive`, where `Progressive` requires `targetPercentage` instead of `instanceSelection`. `Standard` is the explicit model above; check the step reference for your account before relying on `Progressive`.

## Overrides V2

Overrides change service settings per environment or infrastructure without copying the service. Harness docs still label Overrides V2 Beta, enabled per account; once it is on, it is account-wide and the V1 "overrides inside the environment YAML" model goes away.

| Override type (highest priority first) | Applies when deploying | Typical use |
|---|---|---|
| 1. Service & Infrastructure Specific | this service to this infrastructure | One cluster needs a different ingress class |
| 2. Infrastructure Specific | any service to this infrastructure | Cluster-wide registry mirror, node selector |
| 3. Service Specific | this service to any infrastructure of this environment | `cart-api` gets 6 replicas in prod |
| 4. Global Environment | any service in this environment | `LOG_LEVEL=warn` in prod |

Rules worth stating precisely:

- **Values YAML** overrides are layered on the service's values files, so keys merge. **Variables** and **config files** are replaced whole.
- Overrides can be defined at project, org and account scope; on a conflict, **project beats org beats account**.
- Overrides are their own entities with their own YAML, can be **remote** in Git (Git Experience), and need Service or Environment edit permissions depending on type.
- Runtime inputs are not supported for Infrastructure Specific and Service & Infrastructure Specific variables.

## Simulation: Overrides V2 resolution

```js run
const PRIORITY = ["serviceInfra", "infra", "service", "globalEnv"]; // highest first
const SCOPES = ["project", "org", "account"];                         // highest first
function resolve(variable, ctx, overrides, serviceDefault) {
  for (const type of PRIORITY) {
    for (const scope of SCOPES) {
      const hit = overrides.find(o => o.type === type && o.scope === scope && o.matches(ctx) && variable in o.vars);
      if (hit) return `${variable}=${hit.vars[variable]} (${type}@${scope})`;
    }
  }
  return `${variable}=${serviceDefault[variable]} (service default)`;
}
const overrides = [
  { type: "globalEnv", scope: "account", matches: c => c.env === "prod", vars: { LOG_LEVEL: "warn", replicas: 3 } },
  { type: "globalEnv", scope: "project", matches: c => c.env === "prod", vars: { LOG_LEVEL: "error" } },
  { type: "service", scope: "project", matches: c => c.env === "prod" && c.service === "cart_api", vars: { replicas: 6 } },
  { type: "infra", scope: "org", matches: c => c.infra === "prod_eu_ocp", vars: { REGISTRY: "mirror.eu.example.com" } },
];
const ctx = { service: "cart_api", env: "prod", infra: "prod_eu_ocp" };
const defaults = { LOG_LEVEL: "info", replicas: 2, REGISTRY: "registry.example.com", TIMEOUT: 30 };
for (const v of ["LOG_LEVEL", "replicas", "REGISTRY", "TIMEOUT"]) console.log(resolve(v, ctx, overrides, defaults));
console.log(resolve("replicas", { ...ctx, service: "web" }, overrides, defaults));
```

`replicas` comes from the Service Specific override (6) even though a Global Environment override says 3, because override **type** priority is applied before scope.

## Delegates at scale

- **Sizing**: Harness's guideline is roughly one delegate per 300 to 500 service instances, with memory and CPU on top of what the node itself needs. CI-only delegates handle hundreds of parallel builds; CD tasks such as Terraform or large Helm renders can each need gigabytes.
- **High availability**: run at least 2 replicas per delegate name. Replicas of the same delegate share its tags and selectors, and a task goes to one connected replica that passes the capability check (can it reach the URL or cluster?).
- **Autoscaling**: the `harness-delegate-ng` Helm chart ships an HPA block, off by default (`autoscaling.enabled: false`, `minReplicas: 1`, `maxReplicas: 10`, `targetCPUUtilizationPercentage: 80`). Harness's guidance: CPU-based HPA is only meaningful when the container has a CPU limit; set `DELEGATE_CPU_THRESHOLD` so a busy delegate rejects new tasks, and watch Prometheus metrics such as `io_harness_custom_metric_task_execution_time` and `io_harness_custom_metric_delegate_connected`.
- **Upgrades**: Kubernetes delegates install an `upgrader` CronJob (hourly by default) that asks Harness which delegate version the account should run and rolls the Deployment. Pin it off only with a plan to upgrade manually, because old delegate versions stop being supported.
- **Topology**: one delegate per cluster or network zone, separate delegates (and selectors on the prod connectors) for production, and namespace-scoped RBAC for the delegate service account where possible.
- **Delegate 3.x**: a new lightweight, transaction-based delegate used by the v1 pipeline model. The Harness platform docs list it as **closed beta**; know it exists, do not design around it yet.

## Exercise: canary pod count and safe deployment type

Write `plan(svc)` returning a one-line plan. `svc` has `replicas`, `canary` (`{ type: "Count", count }` or `{ type: "Percentage", percentage }`), and `usesHooks`. Canary pods: Count as given, Percentage rounded **up** from `replicas * percentage / 100`, never more than `replicas`. Deployment type: `NativeHelm` if `usesHooks`, else `Kubernetes`. When the type is `NativeHelm` the canary pods are reported as `n/a` because the Kubernetes canary steps do not apply. Format: `<name>: type=<type> canary=<n> stable=<replicas>`.

```js exercise id=k8s-canary-plan
function plan(svc) {
  // TODO
  return "";
}
console.log(plan({ name: "cart-api", replicas: 3, canary: { type: "Percentage", percentage: 50 }, usesHooks: false }));
console.log(plan({ name: "web", replicas: 10, canary: { type: "Percentage", percentage: 5 }, usesHooks: false }));
console.log(plan({ name: "search", replicas: 4, canary: { type: "Count", count: 1 }, usesHooks: false }));
console.log(plan({ name: "keycloak", replicas: 2, canary: { type: "Percentage", percentage: 50 }, usesHooks: true }));
console.log(plan({ name: "tiny", replicas: 2, canary: { type: "Percentage", percentage: 150 }, usesHooks: false }));
```

```text expect id=k8s-canary-plan
cart-api: type=Kubernetes canary=2 stable=3
web: type=Kubernetes canary=1 stable=10
search: type=Kubernetes canary=1 stable=4
keycloak: type=NativeHelm canary=n/a stable=2
tiny: type=Kubernetes canary=2 stable=2
```

```js solution id=k8s-canary-plan
function plan(svc) {
  const type = svc.usesHooks ? "NativeHelm" : "Kubernetes";
  let canary = "n/a";
  if (type === "Kubernetes") {
    canary = svc.canary.type === "Count"
      ? svc.canary.count
      : Math.min(svc.replicas, Math.ceil(svc.replicas * svc.canary.percentage / 100));
  }
  return `${svc.name}: type=${type} canary=${canary} stable=${svc.replicas}`;
}
console.log(plan({ name: "cart-api", replicas: 3, canary: { type: "Percentage", percentage: 50 }, usesHooks: false }));
console.log(plan({ name: "web", replicas: 10, canary: { type: "Percentage", percentage: 5 }, usesHooks: false }));
console.log(plan({ name: "search", replicas: 4, canary: { type: "Count", count: 1 }, usesHooks: false }));
console.log(plan({ name: "keycloak", replicas: 2, canary: { type: "Percentage", percentage: 50 }, usesHooks: true }));
console.log(plan({ name: "tiny", replicas: 2, canary: { type: "Percentage", percentage: 150 }, usesHooks: false }));
```

Native Helm does have its own canary step (`helmDeployCanaryStep` in the v1 library); the exercise keeps the two models separate on purpose.

## Exercise: delegate HPA replicas

The Kubernetes HPA computes `desired = ceil(current * currentUtilization / target)`, does nothing if the ratio `currentUtilization / target` is within 10% of 1.0 (the default tolerance), and clamps the result to `[minReplicas, maxReplicas]`. Implement `desiredReplicas(current, utilization, cfg)` for the delegate chart's HPA.

```js exercise id=delegate-hpa
function desiredReplicas(current, utilization, cfg) {
  // TODO
  return current;
}
const cfg = { minReplicas: 2, maxReplicas: 10, target: 80 };
console.log(desiredReplicas(2, 160, cfg));
console.log(desiredReplicas(4, 85, cfg));
console.log(desiredReplicas(6, 20, cfg));
console.log(desiredReplicas(8, 200, cfg));
console.log(desiredReplicas(3, 100, cfg));
```

```text expect id=delegate-hpa
4
4
2
10
4
```

```js solution id=delegate-hpa
function desiredReplicas(current, utilization, cfg) {
  const ratio = utilization / cfg.target;
  if (Math.abs(ratio - 1) <= 0.1) return current;
  const desired = Math.ceil(current * ratio);
  return Math.min(cfg.maxReplicas, Math.max(cfg.minReplicas, desired));
}
const cfg = { minReplicas: 2, maxReplicas: 10, target: 80 };
console.log(desiredReplicas(2, 160, cfg));
console.log(desiredReplicas(4, 85, cfg));
console.log(desiredReplicas(6, 20, cfg));
console.log(desiredReplicas(8, 200, cfg));
console.log(desiredReplicas(3, 100, cfg));
```

85/80 is within tolerance, so 4 stays 4; 6 pods at 20% would want 2 (`ceil(1.5)`); 3 pods at 100% want `ceil(3.75) = 4`. Remember that a delegate's CPU is unlimited by default, so this only works once you set a CPU limit.

## Interview check

**Q: Kubernetes deployment type with a Helm chart vs Native Helm: what is the difference?**
> With the Kubernetes type, Harness runs `helm template` and applies the result with `kubectl`, keeps its own release history, versions ConfigMaps and Secrets and rolls back by re-applying the previous release. That gives you Harness canary and blue/green steps but no Helm release and no hooks. Native Helm runs `helm upgrade --install` and rolls back with `helm rollback`, so hooks, dependencies and `helm history` work, but Harness does not version config.

**Q: You set a 50% canary on a 3-replica Deployment. How many canary pods, and what traffic share?**
> Harness rounds up, so 2 canary pods named `<name>-canary` next to 3 stable pods. With pod-count splitting through the same Service that is about 2/5 = 40% of connections, not 50%. Use a traffic routing step if the percentage must be exact.

**Q: Two Overrides V2 entries disagree on `replicas`: a project-level Global Environment override and an account-level Service Specific override. Which wins?**
> The Service Specific one. Override type priority is applied first (Service & Infrastructure Specific, then Infrastructure Specific, then Service Specific, then Global Environment), and scope (project over org over account) only breaks ties within one type.

**Q: How do you scale delegates for 40 teams deploying to six OpenShift clusters?**
> A delegate per cluster or zone with 2+ replicas, tagged and selected from each cluster's connector; separate prod delegates; size by the 300 to 500 service instances guideline and by task type; set a CPU limit and `DELEGATE_CPU_THRESHOLD` and enable the chart's HPA; scrape the delegate metrics; keep the upgrader on.

**Q: What does OpenShift change for a Harness CD pipeline?**
> Images must run under a random non-root UID, Routes usually replace Ingress, DeploymentConfigs should be migrated to Deployments, the delegate's service account needs namespace RBAC, and image-building or scanning steps that need privileged pods need a dedicated SCC or a different build runtime.
