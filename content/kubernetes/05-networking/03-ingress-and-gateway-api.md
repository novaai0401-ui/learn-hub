---
title: Ingress vs Gateway API
description: Ingress resources and controllers, TLS termination, the ingress-nginx retirement, Gateway API's GatewayClass/Gateway/HTTPRoute role model, weighted routing, and OpenShift Routes.
minutes: 15
objectives:
  - Explain that Ingress is only an API and needs a controller
  - Write host and path routing with TLS for a front end and an API
  - Explain Gateway API's role-oriented model and what it adds over Ingress
  - Simulate path matching precedence
---

## Explain it like I'm 10

Services give apps an address inside the cluster. To let the outside world in by web address and path, you use Ingress, or its newer, more flexible replacement, the Gateway API.

Think of a shopping centre. The main entrance (Gateway) is run by the centre's management (platform team). Each shop (app team) puts up its own sign saying "visitors for /shoes come to me" (HTTPRoute). The type of entrance, revolving door or sliding door, is the GatewayClass. With older Ingress, one big sign list was shared and much harder to divide between teams.

Tiny example: an HTTPRoute sends shop.example.com/api to Service api and everything else to Service web. It can also send 90 percent to web-v1 and 10 percent to web-v2. Longer, more specific paths win over shorter ones. The popular ingress-nginx controller is being retired, which pushes teams towards Gateway API.

Words to know:
- **Ingress**: a resource defining HTTP routing rules into the cluster.
- **Ingress controller**: the software that implements Ingress rules.
- **TLS termination**: decrypting HTTPS at the entrance.
- **Gateway API**: the newer, role-oriented routing API.
- **GatewayClass / Gateway / HTTPRoute**: type of gateway / an instance / routing rules.
- **Weighted routing**: splitting traffic by percentage.
- **OpenShift Route**: OpenShift's own equivalent object.

## Ingress

An **Ingress** is L7 (HTTP) routing config. It does nothing without an **Ingress controller** (NGINX, HAProxy,
Traefik, AWS ALB, GKE, Contour...) watching it. `ingressClassName` picks the controller.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt      # cert-manager fills the TLS Secret
spec:
  ingressClassName: nginx
  tls:
    - hosts: [shop.example.com]
      secretName: shop-tls
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix         # Prefix | Exact | ImplementationSpecific
            backend: { service: { name: api, port: { number: 80 } } }
          - path: /
            pathType: Prefix
            backend: { service: { name: web, port: { number: 80 } } }
```

Pain points: anything beyond host, path and TLS (rewrites, timeouts, canary weights, header matching, CORS) lives in
**controller-specific annotations**, so manifests are not portable. One object mixes the cluster operator's concerns
(listeners, certificates) with the app team's (routes).

**ingress-nginx retirement:** in November 2025 SIG Network announced that the community `kubernetes/ingress-nginx`
controller would stop being maintained in **March 2026**: no further releases or security fixes. Existing installs keep
working, and the **Ingress API itself is not deprecated**. Migrate to Gateway API or another maintained controller.
(This is the community project, not F5's NGINX Ingress Controller.)

## Gateway API

GA (v1.0) in October 2023 as CRDs installed separately from Kubernetes. The core resources are role-oriented:

```text
 infra provider     GatewayClass  (which implementation: Envoy Gateway, Istio, Cilium, NGINX Gateway Fabric, cloud)
 cluster operator   Gateway       (listeners: hostname, port, TLS cert; which namespaces may attach routes)
 app developer      HTTPRoute / GRPCRoute (matches, filters, weighted backends), attached by parentRefs
```

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: { name: public, namespace: infra }
spec:
  gatewayClassName: envoy
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.example.com"
      tls: { certificateRefs: [{ name: wildcard-tls }] }
      allowedRoutes: { namespaces: { from: All } }
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: shop, namespace: shop }
spec:
  parentRefs: [{ name: public, namespace: infra }]
  hostnames: [shop.example.com]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /api } }]
      backendRefs:
        - { name: api,        port: 80, weight: 90 }
        - { name: api-canary, port: 80, weight: 10 }     # canary without annotations
    - matches: [{ path: { type: PathPrefix, value: / } }]
      backendRefs: [{ name: web, port: 80 }]
```

What Gateway API adds: portable header, query and method matching, weighted backends, redirects and rewrites as typed
**filters**, cross-namespace attachment controlled by `allowedRoutes` and `ReferenceGrant`, and GRPCRoute (GA in v1.1).
The status conditions on routes tell you *why* a route was not accepted.

**Maturity as of late 2026.** Gateway API ships on its own cadence with two channels: **Standard** (GA, backwards
compatible) and **Experimental**. Milestones interviewers ask about:

| Release | What reached Standard |
|---|---|
| v1.0 (Oct 2023) | GatewayClass, Gateway, HTTPRoute |
| v1.1 (May 2024) | GRPCRoute, service-mesh (GAMMA) support |
| v1.4 (Oct 2025) | BackendTLSPolicy (TLS to backends), `supportedFeatures` in GatewayClass status, named route rules |
| v1.5 (Feb 2026) | ListenerSet (teams add listeners to a shared Gateway), TLSRoute, ReferenceGrant moved to Standard, among others |

Ingress-NGINX's retirement made Gateway API the default answer for new clusters. Check that your implementation
(Envoy Gateway, Istio, Cilium, NGINX Gateway Fabric, a cloud controller, the OpenShift router) passes conformance for
the features you use: support is reported per feature, not per version.

**OpenShift Routes** predate Ingress and are still the native OpenShift way (`oc expose svc/web`). OpenShift converts
Ingress objects into Routes, and recent OpenShift releases support Gateway API as well. Route TLS modes (edge,
passthrough, re-encrypt) and the classic router 503s are taught in the OpenShift track:
[Routes vs Ingress](/learn/openshift/02-routes-and-networking/01-routes-vs-ingress).

## Simulation: path precedence

Ingress and Gateway API both prefer **Exact over Prefix, then the longest prefix**. Prefix matching is per path
**element**: `/api` matches `/api` and `/api/x`, but not `/apix`.

```js run
function prefixMatch(prefix, path) {
  if (prefix === "/") return true;
  const p = prefix.replace(/\/$/, "");
  return path === p || path.startsWith(p + "/");
}
function route(rules, path) {
  const hits = rules.filter(r => r.type === "Exact" ? r.path === path : prefixMatch(r.path, path));
  hits.sort((a, b) => (a.type === "Exact" ? -1 : 0) - (b.type === "Exact" ? -1 : 0) || b.path.length - a.path.length);
  return hits[0]?.backend ?? "404";
}
const rules = [
  { path: "/", type: "Prefix", backend: "web" },
  { path: "/api", type: "Prefix", backend: "api" },
  { path: "/api/v2", type: "Prefix", backend: "api-v2" },
  { path: "/api/health", type: "Exact", backend: "health" },
];
for (const p of ["/", "/products/7", "/api", "/apix", "/api/v2/cart", "/api/health"]) console.log(p, "->", route(rules, p));
```

## Exercise: weighted backends

Gateway API splits by `weight / sum(weights)`. Write `split(backends, requests)` that deterministically assigns
`requests` using a **smooth weighted round-robin** (as NGINX does). Each pick: add each backend's weight to its
`current`, pick the max `current` (ties to the earlier one), then subtract the total from the winner. Print the count
per backend and the first 10 picks.

```js exercise id=weighted-split
function split(backends, requests) {
  const picks = [];
  // TODO
  return picks;
}
const picks = split([{ name: "api", weight: 90 }, { name: "canary", weight: 10 }], 100);
console.log(picks.filter(p => p === "api").length, picks.filter(p => p === "canary").length);
console.log(split([{ name: "a", weight: 5 }, { name: "b", weight: 1 }, { name: "c", weight: 1 }], 10).join(""));
```

```text expect id=weighted-split
90 10
aabacaaaab
```

```js solution id=weighted-split
function split(backends, requests) {
  const picks = [];
  const cur = backends.map(() => 0);
  const total = backends.reduce((s, b) => s + b.weight, 0);
  for (let r = 0; r < requests; r++) {
    let best = 0;
    backends.forEach((b, i) => { cur[i] += b.weight; if (cur[i] > cur[best]) best = i; });
    cur[best] -= total;
    picks.push(backends[best].name);
  }
  return picks;
}
const picks = split([{ name: "api", weight: 90 }, { name: "canary", weight: 10 }], 100);
console.log(picks.filter(p => p === "api").length, picks.filter(p => p === "canary").length);
console.log(split([{ name: "a", weight: 5 }, { name: "b", weight: 1 }, { name: "c", weight: 1 }], 10).join(""));
```

## Interview check

**Q: Ingress vs a LoadBalancer Service?**
> A LoadBalancer Service is L4 and gives one external LB per Service. An Ingress is L7 host and path routing with TLS termination, so many Services share one entry point behind one LB, through a controller.

**Q: What does Gateway API fix compared with Ingress?**
> It separates roles (GatewayClass, Gateway, Routes), so platform teams own listeners and certificates and app teams own routes. Features such as header matching, weights, rewrites and redirects are typed fields instead of vendor annotations. It supports more protocols (gRPC, TCP and TLS routes), has safe cross-namespace references, and reports richer status.

**Q: What happened to ingress-nginx?**
> The community `kubernetes/ingress-nginx` project was retired in March 2026, after an announcement in November 2025. There are no more releases or security patches. The Ingress API remains, so you move to Gateway API or another maintained controller.

**Q: Does `pathType: Prefix` `/api` match `/apis`?**
> No. Prefix matching is element-wise on `/`-separated segments. It matches `/api` and `/api/...` only.

**Q: Where do you terminate TLS for a Next.js app plus API, and how are certs managed?**
> At the Gateway or Ingress. cert-manager issues certificates (ACME or an internal CA) into Secrets referenced by the listener. Re-encrypt to the backends or use a mesh with mTLS if policy needs encryption in transit inside the cluster.
