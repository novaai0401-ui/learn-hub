---
title: OpenShift Service Mesh (Istio)
description: What the mesh gives you, Service Mesh 2 (Maistra) vs Service Mesh 3 (Sail operator, upstream Istio), sidecars and ambient, mTLS and traffic splitting.
minutes: 14
objectives:
  - Explain what a service mesh adds (mTLS, traffic management, telemetry)
  - Distinguish OpenShift Service Mesh 2.x and 3.x
  - Configure a canary with VirtualService and DestinationRule
  - Know when a mesh is not worth it
---

## Explain it like I'm 10

A service mesh adds a layer between your services that handles security, traffic control and observation, without changing app code. OpenShift Service Mesh is based on Istio. Version 3 follows upstream Istio closely and is managed by the Sail operator.

Think of a postal service between houses in a village. Without a mesh, each house delivers its own letters. With a mesh, every house has a little post box (a sidecar proxy) that seals letters (mTLS), keeps a delivery log, and can send 10 percent of letters to a new house address for testing.

Tiny example: you deploy shop v2 next to v1. A VirtualService sends 90 percent of requests to v1 and 10 percent to v2. All traffic between services is encrypted automatically, and you see request rates and errors per service.

Words to know:
- **Service mesh**: infrastructure managing service-to-service traffic.
- **Istio**: the open-source mesh OpenShift Service Mesh is built on.
- **Sidecar**: a proxy container added to each pod.
- **Ambient mode**: a sidecar-less mode using shared node proxies.
- **mTLS**: mutual TLS, both sides prove identity and encrypt.
- **Traffic splitting**: sending fixed percentages to different versions.
- **Sail operator**: the operator that installs Istio for Service Mesh 3.

## What it gives you

A mesh puts an **Envoy proxy** next to (or under) every workload. The control plane (**istiod**) programs them:

* **mTLS** between services with automatic certificate rotation and identity (SPIFFE IDs from service accounts).
* **Traffic management**: weighted routing, retries, timeouts, circuit breaking, fault injection, mirroring.
* **Telemetry**: golden-signal metrics and traces without code changes; Kiali visualises the graph.
* **Authorization policies** by identity, not IP.

## Versions on OpenShift

| | Service Mesh 2.x | Service Mesh 3.x |
|---|---|---|
| Based on | **Maistra**, a Red Hat fork of Istio | **Upstream Istio**, via the **Sail operator** |
| Control plane CR | `ServiceMeshControlPlane` (SMCP), `ServiceMeshMemberRoll` | `Istio` and `IstioCNI` CRs |
| Multi-tenancy | Multiple SMCPs, namespaces join via member roll | Upstream model: discovery selectors, revisions, multiple control planes |
| Bundled addons | Kiali, Jaeger, Grafana, Prometheus installed by SMCP | Integrate separately: Kiali operator, Tempo, OpenShift monitoring |
| Upgrades | SMCP version field | Istio revisions and canary control-plane upgrades (`IstioRevision`) |

OpenShift Service Mesh 3.0 reached GA on **11 March 2025** (Istio 1.24, Kiali 2.4); 2.6 is the last 2.x line, and Red Hat provides migration guidance
from 2.6 to 3. OpenShift also uses the mesh's Istio for **Gateway API** support. **Ambient mode** (ztunnel per
node plus optional waypoint proxies, no sidecars) is upstream GA since Istio 1.24, but on OpenShift it was
**Developer Preview in SM 3.0** and **Technology Preview in SM 3.1**, so not supported for production there. Ambient needs
Gateway API CRDs, which ship by default from OCP 4.19.

Sidecar injection in SM3 uses the upstream namespace label (`istio-injection=enabled` or `istio.io/rev=<revision>`).
On OpenShift, the **Istio CNI** plugin sets up traffic redirection so app pods do not need `NET_ADMIN` and can stay on
restricted-v2.

## A canary

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: reviews }
spec:
  host: reviews
  subsets:
    - { name: v1, labels: { version: v1 } }
    - { name: v2, labels: { version: v2 } }
  trafficPolicy:
    outlierDetection: { consecutive5xxErrors: 5, interval: 30s, baseEjectionTime: 60s }
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: reviews }
spec:
  hosts: [reviews]
  http:
    - match: [{ headers: { x-canary: { exact: "true" } } }]
      route: [{ destination: { host: reviews, subset: v2 } }]
    - route:
        - { destination: { host: reviews, subset: v1 }, weight: 90 }
        - { destination: { host: reviews, subset: v2 }, weight: 10 }
      retries: { attempts: 2, perTryTimeout: 2s }
      timeout: 5s
---
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: shop }
spec:
  mtls: { mode: STRICT }
```

Routes vs mesh: a Route's `alternateBackends` splits **north-south** traffic at the router; a VirtualService splits
**east-west** traffic between services, by header or weight.

## Simulation: weighted routing

```js run
// Deterministic weighted split: use a hash of the request id instead of randomness.
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
function route(req, vs) {
  for (const rule of vs.http) {
    if (rule.match && !rule.match.every(m => req.headers[m.header] === m.exact)) continue;
    if (rule.match) return rule.route[0].subset;
    const total = rule.route.reduce((a, r) => a + r.weight, 0);
    let x = hash(req.id) % total;
    for (const r of rule.route) { if (x < r.weight) return r.subset; x -= r.weight; }
  }
}
const vs = { http: [
  { match: [{ header: "x-canary", exact: "true" }], route: [{ subset: "v2" }] },
  { route: [{ subset: "v1", weight: 90 }, { subset: "v2", weight: 10 }] },
] };
const counts = { v1: 0, v2: 0 };
for (let i = 0; i < 1000; i++) counts[route({ id: `req-${i}`, headers: {} }, vs)]++;
console.log(counts);
console.log(route({ id: "x", headers: { "x-canary": "true" } }, vs));
```

Envoy picks weighted clusters with its own random selection; the split is approximate per request and exact in
aggregate, like here.

## Exercise: effective timeout budget

With `retries.attempts = 2` and `perTryTimeout = 2s` under an overall `timeout = 5s`, the client waits at most
`min(timeout, (attempts + 1) * perTryTimeout)`. Print the result in seconds.

```js exercise id=mesh-timeout
const timeout = 5, attempts = 2, perTry = 2;
// TODO
console.log(0);
```

```text expect id=mesh-timeout
5
```

```js solution id=mesh-timeout
const timeout = 5, attempts = 2, perTry = 2;
console.log(Math.min(timeout, (attempts + 1) * perTry));
```

## Interview check

**Q: What is a service mesh and when is it worth it?**

> A dataplane of proxies plus a control plane that provides mTLS, traffic management and telemetry without app code
> changes. Worth it with many services, zero-trust requirements or advanced rollouts; not worth it for a handful of
> services where NetworkPolicies, Routes and library-level retries suffice, given the CPU, memory, latency and
> operational cost.

**Q: OpenShift Service Mesh 2 vs 3?**

> 2.x is based on Maistra with ServiceMeshControlPlane and member rolls and bundled addons. 3.x (GA 2025) runs upstream
> Istio through the Sail operator with `Istio`/`IstioCNI` CRs, revision-based upgrades and separately integrated Kiali
> and tracing.

**Q: How does mTLS work in the mesh?**

> istiod issues each workload a short-lived certificate for its service account identity; sidecars (or ztunnel)
> handshake mutually; PeerAuthentication STRICT rejects plain text; AuthorizationPolicy allows calls by identity.

**Q: Why does OpenShift use Istio CNI?**

> Sidecar redirection with iptables normally needs an init container with NET_ADMIN, which restricted-v2 forbids. The
> CNI plugin does the redirection at pod network setup so app pods stay unprivileged.

**Q: Route canary vs mesh canary?**

> Route weights split external traffic at the router between Services. Mesh VirtualServices split service-to-service
> traffic by weight or header with retries, timeouts and outlier detection, and give per-version metrics.
