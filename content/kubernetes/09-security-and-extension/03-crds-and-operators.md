---
title: CRDs and operators
description: Extending the API with CustomResourceDefinitions (schema, versions, status subresource, printer columns), the operator pattern, finalizers and when an operator is the right tool.
minutes: 14
objectives:
  - Write a CRD with an OpenAPI schema and status subresource
  - Explain the operator pattern as a domain-specific reconcile loop
  - Implement a toy operator reconcile with status conditions and a finalizer
  - Judge when to write an operator vs use Helm
---

## Explain it like I'm 10

Kubernetes can be taught new kinds of objects. A CustomResourceDefinition adds a new type, like "Frontend". An operator is a program that watches those objects and does the real work to make them true, like an expert who knows how to run that thing.

Think of adding a new form to the school office: "Field trip request". The CRD is the blank form design, with rules about which boxes are required. Filling one in creates a custom resource. The operator is the trip organiser who reads each form and books buses, collects slips and reports back on the form's status section.

Tiny example: a CRD defines kind "Frontend" with spec.image, spec.replicas and a status subresource. You create "shop-web" with 3 replicas. The operator creates a Deployment with 3 replicas and sets the Ready condition in status. When you delete it, a finalizer makes the API server wait until the operator has cleaned up the external DNS record.

Words to know:
- **CustomResourceDefinition (CRD)**: defines a new API type.
- **Custom resource (CR)**: one object of that type.
- **OpenAPI schema**: validation rules for the CR's fields.
- **Versions**: multiple API versions of the same type.
- **Status subresource**: a separate part for status updates.
- **Printer columns**: extra columns shown by kubectl get.
- **Operator**: a controller with domain knowledge managing CRs.
- **Finalizer**: delays deletion until clean-up is done.

## CustomResourceDefinition

A CRD teaches the API server a new kind. It gets REST endpoints, storage in etcd, RBAC, `kubectl get`, and watch,
for free. There is no behaviour until a **controller** acts on it.

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata: { name: frontends.platform.example.com }
spec:
  group: platform.example.com
  scope: Namespaced
  names: { kind: Frontend, plural: frontends, singular: frontend, shortNames: [fe] }
  versions:
    - name: v1
      served: true
      storage: true                     # exactly one storage version
      subresources: { status: {} }      # status written separately from spec
      additionalPrinterColumns:
        - { name: Ready, type: string, jsonPath: ".status.conditions[?(@.type=='Ready')].status" }
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              required: [image]
              properties:
                image: { type: string }
                replicas: { type: integer, minimum: 1, maximum: 50, default: 2 }
                host: { type: string }
              x-kubernetes-validations:           # CEL validation, GA 1.29
                - rule: "!self.image.endsWith(':latest')"
                  message: "pin an image tag"
```

```yaml
apiVersion: platform.example.com/v1
kind: Frontend
metadata: { name: shop-web }
spec: { image: registry.example.com/web:1.4.2, replicas: 3, host: shop.example.com }
```

Multiple versions need a **conversion webhook** if the schemas differ. Deleting a CRD deletes **all** its objects.

## Operators

An **operator** is a CRD plus a controller that encodes operational knowledge: how to install, upgrade, back up and
fail over a specific piece of software. Examples: Prometheus Operator, cert-manager, Strimzi (Kafka), CloudNativePG,
Argo CD itself. On OpenShift they are delivered through OLM and OperatorHub.

Built with **controller-runtime / Kubebuilder** or the **Operator SDK** (Go), or Java Operator SDK, kopf (Python), and
others. The core is the same reconcile loop from module 02:

```text
Reconcile(Frontend shop-web):
  if deletionTimestamp set: clean external resources (DNS record) -> remove finalizer -> return
  ensure finalizer present
  ensure Deployment(shop-web) with spec.image/replicas   (ownerReference -> Frontend, so GC cleans up)
  ensure Service + HTTPRoute for spec.host
  status.conditions = [Ready=True|False with reason], status.observedGeneration = metadata.generation
```

Good operators are **idempotent**, set **ownerReferences** on what they create, report **conditions** and
`observedGeneration`, and never depend on in-memory state.

## Simulation: a toy operator

```js run
const store = { frontends: { "shop-web": { generation: 2, spec: { image: "web:1.4.2", replicas: 3 }, finalizers: [] } }, deployments: {} };

function reconcile(name) {
  const fe = store.frontends[name];
  const log = [];
  if (fe.deleting) {
    log.push("cleanup external DNS record");
    fe.finalizers = fe.finalizers.filter(f => f !== "platform.example.com/dns");
    delete store.deployments[name];
    if (!fe.finalizers.length) { delete store.frontends[name]; log.push("finalizer removed -> object deleted"); }
    return log;
  }
  if (!fe.finalizers.includes("platform.example.com/dns")) { fe.finalizers.push("platform.example.com/dns"); log.push("add finalizer"); }
  const want = { image: fe.spec.image, replicas: fe.spec.replicas, owner: name };
  const have = store.deployments[name];
  if (!have) log.push("create Deployment");
  else if (JSON.stringify(have) !== JSON.stringify(want)) log.push("update Deployment");
  else log.push("Deployment up to date");
  store.deployments[name] = want;
  fe.status = { observedGeneration: fe.generation, conditions: [{ type: "Ready", status: "True" }] };
  return log;
}
console.log(reconcile("shop-web"));
console.log(reconcile("shop-web"));        // idempotent
store.frontends["shop-web"].spec.image = "web:1.4.3"; store.frontends["shop-web"].generation = 3;
console.log(reconcile("shop-web"), store.frontends["shop-web"].status.observedGeneration);
store.frontends["shop-web"].deleting = true;
console.log(reconcile("shop-web"), Object.keys(store.frontends).length);
```

## Exercise: status conditions

Write `computeReady(deployment)` for an operator. It returns a condition `{ type, status, reason }`:
`False/Progressing` if `updatedReplicas < replicas`, `False/Unavailable` if `availableReplicas < replicas`, else
`True/AllReplicasAvailable`. Also return `stale: true` when `observedGeneration < generation`, because the controller
has not seen the latest spec yet.

```js exercise id=operator-status
function computeReady(d) {
  // TODO
  return {};
}
console.log(computeReady({ generation: 4, observedGeneration: 4, replicas: 3, updatedReplicas: 1, availableReplicas: 3 }));
console.log(computeReady({ generation: 4, observedGeneration: 4, replicas: 3, updatedReplicas: 3, availableReplicas: 2 }));
console.log(computeReady({ generation: 5, observedGeneration: 4, replicas: 3, updatedReplicas: 3, availableReplicas: 3 }));
```

```text expect id=operator-status
{
  "type": "Ready",
  "status": "False",
  "reason": "Progressing",
  "stale": false
}
{
  "type": "Ready",
  "status": "False",
  "reason": "Unavailable",
  "stale": false
}
{
  "type": "Ready",
  "status": "True",
  "reason": "AllReplicasAvailable",
  "stale": true
}
```

```js solution id=operator-status
function computeReady(d) {
  let cond;
  if (d.updatedReplicas < d.replicas) cond = { type: "Ready", status: "False", reason: "Progressing" };
  else if (d.availableReplicas < d.replicas) cond = { type: "Ready", status: "False", reason: "Unavailable" };
  else cond = { type: "Ready", status: "True", reason: "AllReplicasAvailable" };
  return { ...cond, stale: d.observedGeneration < d.generation };
}
console.log(computeReady({ generation: 4, observedGeneration: 4, replicas: 3, updatedReplicas: 1, availableReplicas: 3 }));
console.log(computeReady({ generation: 4, observedGeneration: 4, replicas: 3, updatedReplicas: 3, availableReplicas: 2 }));
console.log(computeReady({ generation: 5, observedGeneration: 4, replicas: 3, updatedReplicas: 3, availableReplicas: 3 }));
```

## Interview check

**Q: CRD vs operator?**
> A CRD only adds a new API type with storage and validation. An operator is a controller that watches those resources and reconciles real infrastructure to them, encoding operational knowledge.

**Q: When would you write an operator instead of a Helm chart?**
> When the software needs ongoing day-2 automation: failover, backups, scaling with ordering, upgrades with data migration, or reacting to cluster events. Helm only renders and applies templates once per release. For a stateless app, Helm or Kustomize is enough.

**Q: What is `observedGeneration` for?**
> `metadata.generation` increments on every spec change. The controller writes the generation it last acted on into status. If `observedGeneration < generation`, the status describes an older spec. CI and GitOps health checks rely on this.

**Q: Why use the status subresource?**
> So spec and status have separate write paths and RBAC. Users cannot fake status, controllers do not bump generation by writing status, and update conflicts are reduced.

**Q: How do CRD schema validations work now?**
> Through an OpenAPI v3 structural schema (types, required, min and max, enums, defaults) plus CEL rules via `x-kubernetes-validations` (GA 1.29) for cross-field logic, all evaluated in the API server without a webhook.
