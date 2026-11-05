---
title: Spring Boot canary on Kubernetes and OpenShift
description: Service manifests with probes and graceful shutdown, Harness canary stage with verification, OpenShift specifics, and how canary pod counts and traffic shares work out.
minutes: 18
objectives:
  - Prepare a Spring Boot service for safe progressive delivery
  - Write a Harness canary deployment stage for OpenShift with CV and rollback
  - Compute canary pod counts and approximate traffic share
---

## Explain it like I'm 10

This lesson deploys a Java Spring Boot service to OpenShift with Harness using a canary: a few new pods first, checked automatically, then the rest. The service itself must be ready for this, with health checks and clean shutdown.

Think of testing a new bus driver. First they drive one bus on the route while the experienced drivers drive the other nine. If passengers on that one bus are happy, more new-style buses join. The driver must also know how to finish the route and drop everyone off before parking (graceful shutdown).

Tiny example: 10 pods running v1. Canary step 1 adds pods equal to 20 percent: 2 v2 pods. Without traffic splitting, traffic goes roughly by pod count, so v2 gets about 2 in 12, around 17 percent, not exactly 20. Verification passes, the rest roll out, and canary pods are cleaned up.

Words to know:
- **Canary deployment**: a small batch of the new version first.
- **Readiness / liveness probe**: ready for traffic / still healthy.
- **Graceful shutdown**: finishing requests before stopping.
- **Canary delete**: removing the temporary canary pods.
- **Traffic share**: the fraction of requests reaching each version.
- **Route**: OpenShift's object exposing the service.

## Make the service deployable

Spring Boot (2.3+) gives you what a progressive rollout needs:

```yaml
# application.yaml
server:
  shutdown: graceful                       # finish in-flight requests on SIGTERM
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s
management:
  endpoint:
    health:
      probes:
        enabled: true                      # /actuator/health/liveness and /readiness
  endpoints:
    web:
      exposure:
        include: health,prometheus
  metrics:
    tags:
      application: cart-api
```

```yaml
# deploy/k8s/deployment.yaml (Harness renders {{.Values.*}} with Go templating)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{.Values.name}}
spec:
  replicas: {{int .Values.replicas}}
  selector: { matchLabels: { app: {{.Values.name}} } }
  template:
    metadata:
      labels: { app: {{.Values.name}} }
      annotations: { prometheus.io/scrape: "true", prometheus.io/path: /actuator/prometheus, prometheus.io/port: "8080" }
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: app
          image: {{.Values.image}}
          ports: [{ containerPort: 8080 }]
          env:
            - { name: JAVA_TOOL_OPTIONS, value: "-XX:MaxRAMPercentage=75" }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 }, periodSeconds: 5 }
          livenessProbe: { httpGet: { path: /actuator/health/liveness, port: 8080 }, periodSeconds: 10, failureThreshold: 6 }
          startupProbe: { httpGet: { path: /actuator/health/liveness, port: 8080 }, periodSeconds: 5, failureThreshold: 30 }
          lifecycle:
            preStop: { exec: { command: ["sh", "-c", "sleep 5"] } }   # let endpoints/routers drop the pod first
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }
---
apiVersion: v1
kind: Service
metadata: { name: {{.Values.name}} }
spec:
  selector: { app: {{.Values.name}} }
  ports: [{ port: 8080, targetPort: 8080 }]
---
apiVersion: route.openshift.io/v1
kind: Route
metadata: { name: {{.Values.name}} }
spec:
  to: { kind: Service, name: {{.Values.name}} }
  tls: { termination: edge }
```

```yaml
# deploy/values.yaml
name: cart-api
replicas: 6
image: <+artifacts.primary.image>
```

OpenShift notes: the restricted SCC assigns a random UID, so images must not need root or write outside group-writable dirs; `Route` replaces Ingress (both work on OpenShift 4); OpenShift `DeploymentConfig` is deprecated since OpenShift 4.14 - use standard `Deployment`. Harness also supports OpenShift templates (`OpenshiftTemplate` manifest type, with `OpenshiftParam` files overridable per environment) alongside plain K8s manifests, Helm charts and Kustomize.

## The canary stage

```yaml
- stage:
    name: deploy-prod
    identifier: deploy_prod
    type: Deployment
    spec:
      deploymentType: Kubernetes
      service: { serviceRef: cart_api }
      environment:
        environmentRef: prod
        infrastructureDefinitions: [{ identifier: prod_eu_ocp }]
      execution:
        steps:
          - step:
              type: K8sCanaryDeploy
              name: canary 1 pod
              identifier: canary_deploy
              spec:
                instanceSelection: { type: Count, spec: { count: 1 } }
                skipDryRun: false
              timeout: 10m
          - step:
              type: Verify
              name: verify canary
              identifier: verify
              timeout: 1h
              spec:
                type: Canary
                monitoredService: { type: Default, spec: {} }
                spec: { sensitivity: High, duration: 15m, deploymentTag: <+serviceConfig.artifacts.primary.tag> }
          - step: { type: K8sCanaryDelete, name: canary delete, identifier: canary_delete, spec: {}, timeout: 10m }
          - step: { type: K8sRollingDeploy, name: full rollout, identifier: rolling, spec: { skipDryRun: false }, timeout: 15m }
        rollbackSteps:
          - step: { type: K8sCanaryDelete, name: canary delete, identifier: rb_canary_delete, spec: {}, timeout: 10m }
          - step: { type: K8sRollingRollback, name: rolling rollback, identifier: rb_rolling, spec: {}, timeout: 10m }
    failureStrategies:
      - onFailure: { errors: [AllErrors], action: { type: StageRollback } }
```

Percentage rounding: with `instanceSelection: { type: Percentage, spec: { percentage: 50 } }` Harness takes that share of the manifest's `replicas` and **rounds up**, so 50% of 3 replicas is 2 canary pods (Harness docs, Canary Deployment step).

What happens: `K8sCanaryDeploy` creates `cart-api-canary` with 1 replica from the **new** manifests, labelled so it joins the same Service (traffic ~1/7 with 6 stable pods). CV compares canary pod metrics with stable pods. On pass, the canary Deployment is deleted and a rolling update moves all 6 stable pods to the new version. On fail, rollback deletes the canary; the stable Deployment never changed.

For larger services you may run two canary phases (e.g. 10% then 50%) using two `K8sCanaryDeploy` steps with verification between them.

Database migrations: run Flyway/Liquibase as a separate step or Kubernetes Job **before** the canary, and only with **expand** changes, because canary and stable share the database.

## Simulation: pod counts and traffic share

```js run
function canaryPods(replicas, sel) {
  if (sel.type === "Count") return sel.count;
  return Math.max(1, Math.ceil(replicas * sel.percentage / 100)); // Harness rounds a percentage UP: 50% of 3 replicas -> 2 pods
}
for (const sel of [{ type: "Count", count: 1 }, { type: "Percentage", percentage: 10 }, { type: "Percentage", percentage: 50 }]) {
  const c = canaryPods(6, sel);
  console.log(`${JSON.stringify(sel)} -> canary=${c}, stable=6, traffic~${(c / (c + 6) * 100).toFixed(1)}%`);
}
```

The share is approximate: Kubernetes Services (iptables/IPVS) and OpenShift routers (HAProxy, roundrobin or leastconn) balance per connection, so keep-alive clients skew it.

## Exercise: canary phases to pod counts

Given `replicas` and a list of canary phase percentages, return for each phase `phase <p>%: canary=<c> stable=<replicas> share=<s>%` where `c = max(1, ceil(replicas * p / 100))` and share is `c/(c+replicas)` rounded to 1 decimal.

```js exercise id=canary-phases
function phases(replicas, percents) {
  // TODO
  return [];
}
console.log(phases(6, [10, 50]));
console.log(phases(20, [5, 25]));
```

```text expect id=canary-phases
[
  "phase 10%: canary=1 stable=6 share=14.3%",
  "phase 50%: canary=3 stable=6 share=33.3%"
]
[
  "phase 5%: canary=1 stable=20 share=4.8%",
  "phase 25%: canary=5 stable=20 share=20.0%"
]
```

```js solution id=canary-phases
function phases(replicas, percents) {
  return percents.map(p => {
    const c = Math.max(1, Math.ceil(replicas * p / 100));
    return `phase ${p}%: canary=${c} stable=${replicas} share=${(c / (c + replicas) * 100).toFixed(1)}%`;
  });
}
console.log(phases(6, [10, 50]));
console.log(phases(20, [5, 25]));
```

Note how "50%" canary with pod-count splitting is only a third of traffic, because stable pods are not scaled down during the canary.

## Interview check

**Q: What does Harness's Kubernetes canary actually deploy?**
> A separate `<name>-canary` Deployment with the new version and a count or percentage of pods, sharing the Service with stable pods. After verification it is deleted and a rolling update upgrades the main Deployment; rollback just deletes the canary.

**Q: Which Spring Boot settings matter for zero-downtime rollouts?**
> Graceful shutdown with a phase timeout, readiness/liveness probe groups, a startup probe for slow JVM start, a preStop delay so routers drop the pod first, and a termination grace period longer than the shutdown timeout.

**Q: What breaks if you run a destructive migration before a canary?**
> Stable pods still run the old code against the changed schema and fail. Only expand-style migrations can run before a canary; contract later.

**Q: OpenShift-specific concerns for this pipeline?**
> Random UIDs under the restricted SCC, Routes and their weights, DeploymentConfig deprecation, internal registry or external registry pull secrets, and delegate permissions via service account and RBAC in the target namespace.

**Q: Why is a "50% canary" not 50% of traffic here?**
> Stable stays at full replica count, so 3 canary pods next to 6 stable pods get about one third of connections. For exact percentages use weighted routing.
