---
title: Services, Endpoints and EndpointSlices
description: ClusterIP, NodePort, LoadBalancer, ExternalName and headless Services, port vs targetPort, how selectors become EndpointSlices, readiness and terminating endpoints.
minutes: 15
objectives:
  - Choose the right Service type and explain how each builds on the previous
  - Distinguish port, targetPort and nodePort
  - Explain how the EndpointSlice controller turns a selector into endpoints
  - Simulate selector matching with readiness and named ports
---

## Explain it like I'm 10

Pods come and go and their addresses change. A Service gives a group of Pods one stable name and address, and keeps an up-to-date list of the Pods behind it that are ready.

Think of a school's main phone number. Teachers come and go and their desk phones change, but parents always dial the same number, and the switchboard forwards the call to a teacher who is free right now.

Tiny example: Service "shop" with selector "app: shop", port 80 and targetPort 8080. Three Pods carry that label; two are ready. The EndpointSlice lists those two addresses on 8080. Calling shop:80 reaches one of them. A NodePort type also opens a port on every node, and a LoadBalancer type asks the cloud for a public address.

Words to know:
- **Service**: a stable address for a set of Pods.
- **ClusterIP**: an internal-only virtual IP (the default).
- **NodePort / LoadBalancer**: open a port on every node / get a cloud load balancer.
- **ExternalName**: a DNS alias to an outside name.
- **Headless Service**: no virtual IP; DNS returns Pod IPs directly.
- **port / targetPort**: the Service port / the container port.
- **EndpointSlice**: the list of ready Pod addresses behind a Service.

## Why Services

Pod IPs change on every reschedule. A **Service** gives a stable virtual IP (ClusterIP) and DNS name in front of a
**label selector**. The set of backing Pod IPs is tracked in **EndpointSlices**.

```yaml
apiVersion: v1
kind: Service
metadata: { name: api, namespace: shop }
spec:
  type: ClusterIP              # default
  selector: { app: api }
  ports:
    - name: http
      port: 80                 # the Service's port (what clients call)
      targetPort: http         # container port: number or a NAMED containerPort
      protocol: TCP
```

## Types (each builds on the previous)

| Type | Reachable from | Mechanism |
|---|---|---|
| **ClusterIP** | Inside the cluster | Virtual IP programmed by kube-proxy on every node |
| **NodePort** | `<anyNodeIP>:<30000-32767>` | ClusterIP plus a port opened on every node |
| **LoadBalancer** | External cloud LB | NodePort plus a cloud LB provisioned by cloud-controller-manager (or MetalLB on-prem) |
| **ExternalName** | DNS alias | CNAME to an external name. No proxying, no selector |
| **Headless** (`clusterIP: None`) | DNS returns Pod IPs directly | No virtual IP. Used by StatefulSets and client-side load balancing |

Also worth knowing: `externalTrafficPolicy: Local` keeps the client source IP and avoids a second hop, but only nodes
with local endpoints receive traffic. `internalTrafficPolicy: Local` keeps traffic node-local. `sessionAffinity:
ClientIP` gives sticky clients.

## From selector to EndpointSlice

The EndpointSlice controller watches Services and Pods. For each Service with a selector it writes slices
(up to 100 endpoints each by default) with **conditions**:

```yaml
apiVersion: discovery.k8s.io/v1
kind: EndpointSlice
metadata:
  name: api-x7k2p
  labels: { kubernetes.io/service-name: api }
addressType: IPv4
ports: [{ name: http, port: 8080, protocol: TCP }]
endpoints:
  - addresses: ["10.244.1.17"]
    conditions: { ready: true, serving: true, terminating: false }
    nodeName: node-a
    zone: eu-west-1a
  - addresses: ["10.244.2.9"]
    conditions: { ready: false, serving: true, terminating: true }   # draining
```

* Only `ready` endpoints get new traffic. Terminating-but-serving ones may be used as a fallback when nothing else is
  available.
* The legacy `Endpoints` object (one big object per Service) is **deprecated as of 1.33**. EndpointSlices scale
  better because updating one Pod does not rewrite a list of 5,000 IPs.
* A Service **without a selector** gets no automatic slices. You create them yourself, for example to point at an
  external database.

```bash
kubectl get endpointslices -l kubernetes.io/service-name=api -o wide
kubectl describe svc api      # "Endpoints: <none>" = selector matches nothing Ready
```

## Simulation: selector to endpoints

**Simplifications:** a single slice, IPv4 only, and the serving fallback is ignored.

```js run
const pods = [
  { name: "api-1", ip: "10.244.1.17", labels: { app: "api", ver: "v2" }, ready: true,  ports: { http: 8080 } },
  { name: "api-2", ip: "10.244.2.9",  labels: { app: "api", ver: "v2" }, ready: false, ports: { http: 8080 } },
  { name: "api-3", ip: "10.244.3.4",  labels: { app: "api", ver: "v1" }, ready: true,  ports: { http: 9090 } },
  { name: "web-1", ip: "10.244.1.20", labels: { app: "web" },            ready: true,  ports: { http: 3000 } },
];
function endpoints(svc, pods) {
  return pods
    .filter(p => Object.entries(svc.selector).every(([k, v]) => p.labels[k] === v))
    .map(p => ({
      ip: p.ip,
      port: typeof svc.targetPort === "number" ? svc.targetPort : p.ports[svc.targetPort],
      ready: p.ready,
    }));
}
console.log(endpoints({ selector: { app: "api" }, targetPort: "http" }, pods));
```

Named `targetPort` lets v1 (9090) and v2 (8080) sit behind one Service during a migration.

## Exercise: why is my Service empty?

Write `diagnose(svc, pods)` that returns `"OK: n ready endpoints"`, or the first problem it finds:
`"no pods match selector"`, `"pods match but none are Ready"`, or `"targetPort <x> not exposed by <pod>"`
(for a named port missing on a matching ready Pod).

```js exercise id=svc-diagnose
function diagnose(svc, pods) {
  // TODO
  return "";
}
const pods = [
  { name: "a", labels: { app: "cart" }, ready: false, ports: { http: 8080 } },
  { name: "b", labels: { app: "cart" }, ready: true,  ports: { web: 8080 } },
  { name: "c", labels: { app: "cart" }, ready: true,  ports: { http: 8080 } },
];
console.log(diagnose({ selector: { app: "carts" }, targetPort: "http" }, pods));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, pods.slice(0, 1)));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, pods));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, [pods[0], pods[2]]));
```

```text expect id=svc-diagnose
no pods match selector
pods match but none are Ready
targetPort http not exposed by b
OK: 1 ready endpoints
```

```js solution id=svc-diagnose
function diagnose(svc, pods) {
  const m = pods.filter(p => Object.entries(svc.selector).every(([k, v]) => p.labels[k] === v));
  if (!m.length) return "no pods match selector";
  const ready = m.filter(p => p.ready);
  if (!ready.length) return "pods match but none are Ready";
  if (typeof svc.targetPort === "string")
    for (const p of ready) if (!(svc.targetPort in p.ports)) return `targetPort ${svc.targetPort} not exposed by ${p.name}`;
  return `OK: ${ready.length} ready endpoints`;
}
const pods = [
  { name: "a", labels: { app: "cart" }, ready: false, ports: { http: 8080 } },
  { name: "b", labels: { app: "cart" }, ready: true,  ports: { web: 8080 } },
  { name: "c", labels: { app: "cart" }, ready: true,  ports: { http: 8080 } },
];
console.log(diagnose({ selector: { app: "carts" }, targetPort: "http" }, pods));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, pods.slice(0, 1)));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, pods));
console.log(diagnose({ selector: { app: "cart" }, targetPort: "http" }, [pods[0], pods[2]]));
```

## Interview check

**Q: port vs targetPort vs nodePort?**
> `port` is what clients call on the Service. `targetPort` is the container port traffic is forwarded to, given as a number or a name. `nodePort` is the port opened on every node for NodePort and LoadBalancer Services, in the range 30000-32767 by default.

**Q: How does a LoadBalancer Service relate to NodePort?**
> It is a superset. Kubernetes allocates a ClusterIP and a NodePort, and the cloud controller provisions an external LB that targets the node ports, or Pod IPs directly with some cloud integrations.

**Q: `kubectl describe svc` shows `Endpoints: <none>`. What next?**
> Compare the selector with the Pod labels (`kubectl get pods --show-labels`), check that the Pods are Ready, and check that they are in the same namespace. Then check `targetPort` against the container's port.

**Q: Why were EndpointSlices introduced?**
> A single Endpoints object for a large Service had to be rewritten and sent to every node on any Pod change, which cost O(n) per update across the fleet. Slices shard it (100 per slice by default) and add conditions (`serving`, `terminating`) and topology (`zone`, `nodeName`).

**Q: When would you use a headless Service?**
> For StatefulSets (per-Pod DNS), for client-side load balancing such as gRPC clients that want every backend IP, and for discovery of peers in clustered software.
