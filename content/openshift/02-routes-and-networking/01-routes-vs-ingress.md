---
title: Routes vs Ingress and the HAProxy router
description: How Routes expose Services through the default IngressController, how Ingress objects become Routes, and the Route features that Ingress lacks.
minutes: 13
objectives:
  - Write a Route and explain each field
  - Explain how the Ingress Operator and HAProxy router serve Routes
  - Compare Routes with Kubernetes Ingress and Gateway API
---

## Explain it like I'm 10

A Route is OpenShift's way to let people outside the cluster reach an app by a web address. It came before Kubernetes Ingress and does similar work, with a few extra features. OpenShift's built-in router reads Routes and sends traffic to the right app.

Think of a school reception desk. Visitors arrive and say "I am here for room 12". The receptionist (the router) checks the list of signs (Routes), looks up which teachers belong to that classroom (the Service's list of pods), and walks the visitor straight to a teacher on duty (a pod).

Tiny example: a Route with host "shop.apps.example.com" points to Service "shop" on port 8080. A visitor types that address; DNS sends them to the router, which matches the host and forwards to a shop pod. If you create a standard Ingress instead, OpenShift turns it into a Route automatically.

Words to know:
- **Route**: an OpenShift object exposing a Service on a hostname.
- **Ingress**: the standard Kubernetes object for the same job.
- **IngressController**: the operator-managed router (HAProxy) that serves Routes.
- **Service**: a stable address for a group of pods.
- **Host matching**: choosing a Route by the requested hostname and path.
- **Wildcard domain**: the default "*.apps..." domain for Routes.

## A Route

A **Route** (`route.openshift.io/v1`) maps an external hostname to a Service. It predates Kubernetes Ingress.

```yaml
apiVersion: route.openshift.io/v1
kind: Route
metadata:
  name: web
  namespace: team-a
  annotations:
    haproxy.router.openshift.io/timeout: 60s
spec:
  host: web-team-a.apps.mycluster.example.com   # omit to get <name>-<namespace>.<apps domain>
  path: /
  to:
    kind: Service
    name: web
    weight: 100
  alternateBackends:            # A/B or blue-green by weight
    - kind: Service
      name: web-v2
      weight: 0
  port:
    targetPort: 8080-tcp        # Service port name or number
  tls:
    termination: edge
    insecureEdgeTerminationPolicy: Redirect
  wildcardPolicy: None
```

## How traffic gets there

```text
client -> DNS *.apps.mycluster.example.com -> cloud LB / VIP -> router pods (HAProxy, openshift-ingress)
       -> HAProxy picks backend by Host (and SNI for passthrough) -> pod IPs from the Service's endpoints
```

* The **Ingress Operator** (`openshift-ingress-operator`) manages **IngressController** resources; the `default`
  one runs `router-default` pods in `openshift-ingress`.
* The router **watches Routes and EndpointSlices** and sends traffic **directly to pod IPs**, not through the Service
  ClusterIP. The Service is used for its selector/endpoints.
* You can add **sharded** IngressControllers (for example an internal one) with `routeSelector` or
  `namespaceSelector`, so some Routes are only served by some routers.
* Default load balancing is `random` for HTTP routes and `source` for passthrough (`roundrobin`, `leastconn` and
  `source` are available via the `haproxy.router.openshift.io/balance` annotation). Sticky sessions use a cookie by
  default; set `haproxy.router.openshift.io/disable_cookies: "true"` if traffic must spread evenly.

## Ingress objects on OpenShift

OpenShift also accepts standard `networking.k8s.io/v1` **Ingress**. The ingress-to-route controller **creates a
Route** for each Ingress rule (owned by the Ingress) so the same router serves it. TLS in the Ingress becomes an edge
Route; the annotation `route.openshift.io/termination: reencrypt` or `passthrough` changes that.

| Feature | Route | Ingress (upstream) |
|---|---|---|
| Edge / passthrough / re-encrypt TLS | built in | edge only in the spec; others via controller annotations |
| Weighted backends (A/B) | `alternateBackends` | controller-specific |
| Auto hostname | `<name>-<ns>.<apps domain>` | no |
| Portable to other clusters | no | yes |
| Gateway API | OpenShift 4.19+ supports Gateway API GA through the Ingress Operator (backed by Service Mesh/Istio) | n/a |

Senior guidance: use **Routes** when you want OpenShift-specific TLS modes and weights; use **Ingress** (or
Gateway API) in Helm charts that must also run on vanilla Kubernetes.

## Simulation: router host matching

```js run
// Simplified router: exact host + longest path prefix wins; oldest route wins a host conflict.
const routes = [
  { ns: "team-a", name: "web", host: "shop.example.com", path: "/", created: 1 },
  { ns: "team-a", name: "api", host: "shop.example.com", path: "/api", created: 2 },
  { ns: "team-b", name: "steal", host: "shop.example.com", path: "/", created: 3 },
];
function admitted(routes) {
  const seen = new Map();
  for (const r of [...routes].sort((a, b) => a.created - b.created)) {
    const key = r.host + r.path;
    if (seen.has(key) && seen.get(key).ns !== r.ns) { r.status = "HostAlreadyClaimed"; continue; }
    seen.set(key, r); r.status = "Admitted";
  }
  return routes.filter(r => r.status === "Admitted");
}
function match(req, rs) {
  return rs.filter(r => r.host === req.host && req.path.startsWith(r.path))
           .sort((a, b) => b.path.length - a.path.length)[0]?.name ?? "503";
}
const live = admitted(routes);
console.log(routes.map(r => `${r.ns}/${r.name}: ${r.status}`));
console.log(match({ host: "shop.example.com", path: "/api/cart" }, live));
console.log(match({ host: "shop.example.com", path: "/index.html" }, live));
console.log(match({ host: "other.example.com", path: "/" }, live));
```

Simplifications: the real router also considers wildcard policy and the `routeAdmission.namespaceOwnership`
setting (`Strict` by default: a host claimed by one namespace cannot be claimed by another, even with a different path).

## Exercise: default hostname

Given route name, namespace and apps domain, print the default host OpenShift assigns for `name=web`, `ns=team-a`,
`domain=apps.c1.example.com`.

```js exercise id=route-host
function defaultHost(name, ns, domain) {
  // TODO
  return "";
}
console.log(defaultHost("web", "team-a", "apps.c1.example.com"));
```

```text expect id=route-host
web-team-a.apps.c1.example.com
```

```js solution id=route-host
function defaultHost(name, ns, domain) {
  return `${name}-${ns}.${domain}`;
}
console.log(defaultHost("web", "team-a", "apps.c1.example.com"));
```

## Interview check

**Q: Route vs Ingress?**

> Route is the OpenShift-native API with edge, passthrough and re-encrypt TLS, weighted backends and automatic
> hostnames. Ingress is portable upstream. On OpenShift, Ingress objects are converted into Routes and served by the
> same HAProxy router.

**Q: Does the router send traffic to the Service ClusterIP?**

> No. HAProxy load-balances directly to the endpoints (pod IPs) it learns from the Service's EndpointSlices, which is
> why sticky sessions and per-pod health checks work.

**Q: How would you do a blue-green or canary release with Routes?**

> `spec.to` plus `alternateBackends` with weights (for example 90/10), then shift weights with `oc set route-backends`.
> For blue-green, flip the weight to 0/100.

**Q: How do you expose some apps only internally?**

> Create a second IngressController with an internal load balancer scope and a `routeSelector` or `namespaceSelector`;
> label those routes or namespaces, and exclude them from the default controller.

**Q: What is a router shard?**

> An IngressController that serves only a subset of routes selected by labels or namespaces, used for isolation,
> different domains, or internal vs external traffic.
