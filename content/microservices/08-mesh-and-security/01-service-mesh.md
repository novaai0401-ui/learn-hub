---
title: Service mesh
description: Sidecars, ambient mode, what a mesh does and costs.
minutes: 12
objectives:
  - Separate data plane from control plane
  - Compare sidecar and ambient
  - Decide whether a mesh is needed
---

## Explain it like I'm 10

A service mesh is a layer of networking helpers that sits beside your services and handles shared jobs such as encryption, retries, timeouts and metrics, without changing application code. It brings power, but also cost and complexity.

Think of giving every classroom its own receptionist. The receptionist checks visitors' IDs, keeps a log, and redirects visitors if a room is closed. Teachers just teach. But you now pay many receptionists, and they need managing.

Tiny example: in a sidecar mesh, each pod has an extra proxy container. When Orders calls Payments, the call goes Orders to its proxy, across the network encrypted with mTLS, to Payments' proxy, then Payments. Ambient mode uses shared proxies per node instead of one per pod, which saves resources.

Words to know:
- **Service mesh**: infrastructure that manages service-to-service traffic.
- **Sidecar**: a helper container running beside each service.
- **Ambient mode**: a mesh design with shared node-level proxies instead of sidecars.
- **Data plane**: the proxies that carry traffic.
- **Control plane**: the component that configures the proxies.
- **mTLS**: mutual TLS, encryption with identity on both sides.
- **Istio / Linkerd**: popular service mesh products.

## What it is

A mesh moves retries, timeouts, mTLS, traffic splitting and telemetry out of application libraries.

* **Data plane:** proxies handling traffic. Envoy in Istio; Linkerd has its own Rust proxy.
* **Control plane:** pushes config and certificates (`istiod`).

**Sidecar:** a proxy per pod, with memory and hop costs. **Istio ambient:** a per-node `ztunnel` for L4 and mTLS (over HBONE), plus optional **waypoint** proxies for L7, deployed per namespace or per service as needed. Cilium offers an eBPF-based approach.

Adopt when you have many services in several languages and need uniform mTLS and policy. Skip it for a handful of services.

```python run
rules = [("reviews", "v2", 10), ("reviews", "v1", 90)]
counts = {"v1": 0, "v2": 0}
for i in range(100):
    counts["v2" if i % 100 < 10 else "v1"] += 1
print(counts)
```

```python exercise id=outlier
# Outlier ejection: eject hosts with 5 or more consecutive errors. Print those ejected.
errs = {"a": 2, "b": 5, "c": 9}
print("TODO")
```
```text expect id=outlier
['b', 'c']
```
```python solution id=outlier
errs = {"a": 2, "b": 5, "c": 9}
print([h for h, n in errs.items() if n >= 5])
```

The mesh is config, so the application code in any language only forwards trace headers:

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: reviews }
spec:
  hosts: [reviews]
  http:
    - timeout: 2s
      retries: { attempts: 2, perTryTimeout: 500ms, retryOn: 5xx }
      route:
        - { destination: { host: reviews, subset: v1 }, weight: 90 }
        - { destination: { host: reviews, subset: v2 }, weight: 10 }
```

Facts interviewers probe, from the Istio reference:

* **Retries are on by default.** With no policy Istio retries twice on `connect-failure,refused-stream,unavailable,cancelled`, with a 25 ms base backoff. Add app retries and you multiply them without having written a mesh retry.
* **Request timeouts are off by default.** `perTryTimeout` defaults to the route timeout, which means none.
* **Outlier detection** lives in a `DestinationRule`: `consecutive5xxErrors` 5, `interval` 10s, `baseEjectionTime` 30s, `maxEjectionPercent` 10. It ejects one bad host from the pool, which is different from a breaker on the whole dependency. Configuring it can also switch on locality failover.
* Connection pool limits (`http2MaxRequests`, `maxRetries`, and so on) default to effectively unlimited, so a mesh bulkhead does nothing until set.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: reviews }
spec:
  host: reviews
  trafficPolicy:
    connectionPool: { http: { http2MaxRequests: 100 } }
    outlierDetection: { consecutive5xxErrors: 5, interval: 10s, baseEjectionTime: 30s, maxEjectionPercent: 50 }
  subsets:
    - { name: v1, labels: { version: v1 } }
    - { name: v2, labels: { version: v2 } }
```

**TypeScript (Node)**
```ts
const headers = { traceparent: req.headers.traceparent ?? "" }; // pass on, or use OTel auto-instrumentation
```
**Java (Spring Boot)**
```java
// Micrometer Tracing propagates traceparent through RestClient built from the auto-configured builder.
RestClient client = builder.baseUrl("http://reviews").build();
```
**Python (FastAPI)**
```python
r = await http.get(url, headers={"traceparent": req.headers.get("traceparent", "")})
```
**Go**
```go
client := http.Client{Transport: otelhttp.NewTransport(http.DefaultTransport)}
```

## Interview check

**Q: Library or mesh?**
> Mesh gives uniform polyglot behaviour; libraries give domain awareness. Use mesh for transport, code for business fallbacks.

**Q: What does a mesh not do?**
> Business logic, compensation, or idempotency.

**Q: Why does ambient exist?**
> To cut per-pod sidecar cost and rollout friction by splitting L4 from L7.

**Q: Why must apps forward headers?**
> A proxy cannot link an inbound request to the outbound call the app makes.

**Q: Retry double counting?**
> Mesh and app both retrying multiplies load. Pick one.
