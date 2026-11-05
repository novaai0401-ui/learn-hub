---
title: Troubleshooting route 503s and network policies
description: The "Application is not available" page, the chain from DNS to endpoint, and the OpenShift-specific causes of a 503 or timeout.
minutes: 13
objectives:
  - Walk the request path from DNS to pod in order
  - Diagnose 503s from empty endpoints, wrong targetPort, readiness failures and network policies
  - Know the router timeout annotation and when a 504 appears instead
---

## Explain it like I'm 10

When an OpenShift app's web address shows "Application is not available", the router found the Route but could not reach a healthy pod behind it. This lesson gives an ordered checklist to find which link in the chain is broken.

Think of a pizza order that never arrives. You check in order: did the phone number work (DNS), did the shop get the order (router), is the order on the right kitchen ticket (Route to Service), is a cook actually on duty (endpoints), and is the cook ready (readiness)? Checking in order finds the break fast.

Tiny example: the Route points to Service "shop", but the Service selector says "app: shop" while the pods are labelled "app: web". The Service has no endpoints, so the router returns 503. Fix the label and traffic flows.

Words to know:
- **503**: the HTTP code for "service unavailable".
- **Endpoint**: a ready pod address behind a Service.
- **Selector**: the label rule a Service uses to find pods.
- **targetPort**: the pod port the Service sends traffic to.
- **Readiness probe**: a check that must pass before a pod gets traffic.
- **NetworkPolicy**: rules that can block the router from reaching pods.

## What a 503 means

The HAProxy router returns its **"Application is not available"** 503 page when it **has no healthy backend** for the
host: there is no admitted Route for it, or the Route's Service has **no ready endpoints**. A timeout (504, or the
client giving up) is different: there *is* a backend, but it is slow or blocked.

## The checklist, in order

```text
1 DNS:          dig web.apps.c1.example.com      -> resolves to the router LB?
2 Route:        oc get route web -o yaml         -> status.ingress[].conditions Admitted=True? right host?
3 Service:      oc get svc web -o yaml           -> selector matches pod labels? port/targetPort right?
4 Endpoints:    oc get endpointslices -l kubernetes.io/service-name=web   -> any ready addresses?
5 Pods:         oc get pods -l app=web           -> Running AND Ready? readiness probe failing?
6 Port:         Route port.targetPort -> Service port name -> containerPort the app actually listens on (0.0.0.0, not 127.0.0.1)
7 NetworkPolicy:does a policy in the namespace allow ingress from the router?
8 Router:       oc logs -n openshift-ingress deploy/router-default    -> config reload errors
```

**Network policy gotcha.** A default-deny policy blocks the router too. Allow it explicitly:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-from-openshift-ingress
spec:
  podSelector: {}
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              policy-group.network.openshift.io/ingress: ""
  policyTypes: [Ingress]
```

(With the default OVN-Kubernetes network plugin, router pods on host network are matched by the
`policy-group.network.openshift.io/ingress` label; older docs used `network.openshift.io/policy-group: ingress`.)

**Timeouts.** The router's default server timeout is 30 s. Long requests need
`haproxy.router.openshift.io/timeout: 120s` on the Route. WebSockets work through edge routes; long-idle ones need
the tunnel timeout (`haproxy.router.openshift.io/timeout-tunnel`).

**Listening on localhost.** Apps that bind `127.0.0.1` (a common Next.js/Vite dev default) pass in a local container
but are unreachable from the router. Bind `0.0.0.0` (`HOSTNAME=0.0.0.0` for Next.js standalone).

## Simulation: diagnose a 503

```js run
function diagnose(c) {
  if (!c.dnsToRouter) return "DNS does not point at the router";
  if (!c.route?.admitted) return "Route not admitted (host claimed by another namespace or invalid TLS)";
  const pods = c.pods.filter(p => Object.entries(c.svc.selector).every(([k, v]) => p.labels[k] === v));
  if (pods.length === 0) return "Service selector matches no pods -> no endpoints -> 503";
  const ready = pods.filter(p => p.ready);
  if (ready.length === 0) return "Pods matched but none Ready (readiness probe) -> 503";
  if (!ready.some(p => p.listens.includes(c.svc.targetPort))) return `No pod listens on targetPort ${c.svc.targetPort}`;
  if (c.denyAllIngress && !c.allowRouter) return "NetworkPolicy blocks the router -> timeout/503";
  return "path looks healthy";
}
const base = {
  dnsToRouter: true, route: { admitted: true },
  svc: { selector: { app: "web" }, targetPort: 8080 },
  pods: [{ labels: { app: "web" }, ready: true, listens: [8080] }],
  denyAllIngress: false,
};
console.log(diagnose(base));
console.log(diagnose({ ...base, svc: { selector: { app: "frontend" }, targetPort: 8080 } }));
console.log(diagnose({ ...base, pods: [{ labels: { app: "web" }, ready: false, listens: [8080] }] }));
console.log(diagnose({ ...base, svc: { selector: { app: "web" }, targetPort: 3000 } }));
console.log(diagnose({ ...base, denyAllIngress: true }));
```

## Exercise: first failing check

Using `diagnose`, print the first failure for a case where the Route is admitted, the selector matches a Ready pod
listening on 8080, the Service targetPort is 8080, but a deny-all policy exists and there is an `allowRouter` policy.
Then for the same case with `allowRouter: false`. Print both lines.

```js exercise id=diag503
function diagnose(c) {
  if (!c.dnsToRouter) return "DNS does not point at the router";
  if (!c.route?.admitted) return "Route not admitted (host claimed by another namespace or invalid TLS)";
  const pods = c.pods.filter(p => Object.entries(c.svc.selector).every(([k, v]) => p.labels[k] === v));
  if (pods.length === 0) return "Service selector matches no pods -> no endpoints -> 503";
  const ready = pods.filter(p => p.ready);
  if (ready.length === 0) return "Pods matched but none Ready (readiness probe) -> 503";
  if (!ready.some(p => p.listens.includes(c.svc.targetPort))) return `No pod listens on targetPort ${c.svc.targetPort}`;
  if (c.denyAllIngress && !c.allowRouter) return "NetworkPolicy blocks the router -> timeout/503";
  return "path looks healthy";
}
const c = {
  dnsToRouter: true, route: { admitted: true },
  svc: { selector: { app: "web" }, targetPort: 8080 },
  pods: [{ labels: { app: "web" }, ready: true, listens: [8080] }],
  denyAllIngress: true,
};
// TODO: print diagnose with allowRouter true, then false
```

```text expect id=diag503
path looks healthy
NetworkPolicy blocks the router -> timeout/503
```

```js solution id=diag503
function diagnose(c) {
  if (!c.dnsToRouter) return "DNS does not point at the router";
  if (!c.route?.admitted) return "Route not admitted (host claimed by another namespace or invalid TLS)";
  const pods = c.pods.filter(p => Object.entries(c.svc.selector).every(([k, v]) => p.labels[k] === v));
  if (pods.length === 0) return "Service selector matches no pods -> no endpoints -> 503";
  const ready = pods.filter(p => p.ready);
  if (ready.length === 0) return "Pods matched but none Ready (readiness probe) -> 503";
  if (!ready.some(p => p.listens.includes(c.svc.targetPort))) return `No pod listens on targetPort ${c.svc.targetPort}`;
  if (c.denyAllIngress && !c.allowRouter) return "NetworkPolicy blocks the router -> timeout/503";
  return "path looks healthy";
}
const c = {
  dnsToRouter: true, route: { admitted: true },
  svc: { selector: { app: "web" }, targetPort: 8080 },
  pods: [{ labels: { app: "web" }, ready: true, listens: [8080] }],
  denyAllIngress: true,
};
console.log(diagnose({ ...c, allowRouter: true }));
console.log(diagnose({ ...c, allowRouter: false }));
```

## Interview check

**Q: A route shows "Application is not available". Walk me through it.**

> That page means the router has no healthy backend. Check the Route is admitted with the right host, the Service
> selector matches the pod labels, the EndpointSlice has ready addresses, pods pass readiness, targetPort matches the
> port the app listens on (on 0.0.0.0), and no NetworkPolicy blocks the router. Then router logs.

**Q: The pods are Ready and `curl` from another pod works, but the route times out. Likely cause?**

> A NetworkPolicy that allows same-namespace traffic but not the ingress namespace. Add a policy allowing the
> `policy-group.network.openshift.io/ingress` namespace selector.

**Q: Uploads longer than 30 seconds fail through the route. Fix?**

> Raise the route timeout with `haproxy.router.openshift.io/timeout`, or make the operation async. 30 s is the router's
> default server timeout.

**Q: Two teams want the same hostname. What happens?**

> With the default `namespaceOwnership: Strict`, the first namespace to claim the host wins; the second Route is not
> admitted (`HostAlreadyClaimed`). `InterNamespaceAllowed` permits different paths across namespaces.

**Q: Why might a 503 appear only during deployments?**

> No ready pods during rollout: readiness probe missing (pods marked ready before the app listens) or `maxUnavailable`
> letting all old pods go. Add proper readiness probes, `maxUnavailable: 0`, and a preStop sleep for graceful shutdown.
