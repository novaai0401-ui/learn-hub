---
title: L7 proxies, service meshes, xDS and gRPC in Kubernetes
description: Envoy configuration for gRPC, Linkerd and Istio, proxyless gRPC with xDS, Kubernetes Services, Ingress and Gateway API for gRPC, and a least-request (power of two choices) simulation.
minutes: 18
objectives:
  - Configure Envoy as a gRPC-aware L7 load balancer
  - Explain service meshes vs proxyless gRPC with xDS
  - Deploy gRPC on Kubernetes with correct Services, probes, ingress and shutdown
---

## Explain it like I'm 10

In bigger systems, gRPC traffic is often balanced by smart proxies like Envoy, or by a service mesh. Clients can also get balancing rules straight from a control plane using a protocol called xDS. This lesson covers these options and the Kubernetes setup they need.

Think of a city's traffic system. Envoy is a clever traffic officer at each junction who reads every car's destination and sends it down the best road. A service mesh puts such an officer next to every building. Proxyless xDS is giving every driver a live sat-nav fed by the city control room, so no officer is needed.

Tiny example: with "power of two choices", the balancer picks two random servers and sends the request to whichever has fewer active requests. That simple trick spreads load almost as well as checking every server. Outlier detection removes a server that keeps failing.

Words to know:
- **Envoy**: a popular L7 proxy that understands gRPC.
- **Service mesh (Istio, Linkerd)**: proxies beside every service, managed together.
- **xDS**: APIs that send routing and balancing config to proxies or clients.
- **Proxyless gRPC**: gRPC clients using xDS directly, without a sidecar.
- **Gateway API / Ingress**: Kubernetes ways to route outside traffic in.
- **Power of two choices**: pick two at random, choose the less busy.
- **Outlier detection**: ejecting servers that keep failing.

## Envoy as a gRPC load balancer

```yaml
# envoy.yaml (static config, v3 API)
static_resources:
  listeners:
    - name: grpc_listener
      address: { socket_address: { address: 0.0.0.0, port_value: 8080 } }
      filter_chains:
        - filters:
            - name: envoy.filters.network.http_connection_manager
              typed_config:
                "@type": type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager
                stat_prefix: grpc
                codec_type: AUTO
                route_config:
                  virtual_hosts:
                    - name: orders
                      domains: ["*"]
                      routes:
                        - match: { prefix: "/acme.orders.v1.OrderService/" }
                          route:
                            cluster: orders
                            timeout: 0s                                   # use the grpc-timeout header instead
                            max_stream_duration: { grpc_timeout_header_max: 30s }
                            retry_policy:
                              retry_on: "unavailable,resource-exhausted"  # gRPC status based
                              num_retries: 2
                http_filters:
                  - name: envoy.filters.http.router
                    typed_config: { "@type": type.googleapis.com/envoy.extensions.filters.http.router.v3.Router }
  clusters:
    - name: orders
      type: STRICT_DNS                                   # resolve all pod IPs (point at a headless Service)
      lb_policy: LEAST_REQUEST
      typed_extension_protocol_options:
        envoy.extensions.upstreams.http.v3.HttpProtocolOptions:
          "@type": type.googleapis.com/envoy.extensions.upstreams.http.v3.HttpProtocolOptions
          explicit_http_config: { http2_protocol_options: {} }     # REQUIRED: speak HTTP/2 to the backends
      health_checks:
        - timeout: 1s
          interval: 5s
          unhealthy_threshold: 2
          healthy_threshold: 1
          grpc_health_check: { service_name: "acme.orders.v1.OrderService" }
      load_assignment:
        cluster_name: orders
        endpoints: [{ lb_endpoints: [{ endpoint: { address: { socket_address: { address: orders-headless, port_value: 50051 } } } }] }]
```

The classic mistake is forgetting `http2_protocol_options` on the cluster: Envoy then talks HTTP/1.1 upstream and
every call fails (gRPC needs HTTP/2 and trailers).

## Service meshes

* **Linkerd**: Rust micro-proxies; gRPC load balancing is automatic and uses an EWMA latency-aware algorithm per
  request; mTLS by default.
* **Istio**: Envoy sidecars (or ambient mode with ztunnel plus waypoint proxies for L7); `DestinationRule` sets
  `loadBalancer.simple: LEAST_REQUEST | ROUND_ROBIN`, outlier detection and connection pools; `VirtualService`
  sets retries and timeouts. Name the Service port `grpc` (or set `appProtocol: grpc`) so the mesh treats it as HTTP/2.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: orders }
spec:
  host: orders.prod.svc.cluster.local
  trafficPolicy:
    loadBalancer: { simple: LEAST_REQUEST }
    outlierDetection: { consecutive5xxErrors: 5, interval: 10s, baseEjectionTime: 30s }
```

## Proxyless gRPC with xDS

gRPC libraries implement the **xDS** APIs (the same discovery protocol Envoy uses: LDS, RDS, CDS, EDS). With a
target like `xds:///orders.prod:50051` and a bootstrap file (`GRPC_XDS_BOOTSTRAP=/etc/grpc/bootstrap.json`
pointing at a control plane such as Istio's istiod or Google Cloud Service Mesh / Traffic Director), the client
receives endpoints, LB policy (round_robin, ring_hash, least_request, weighted), retries, timeouts, fault injection
and mTLS certificates directly, with no sidecar hop. In Go, import `_ "google.golang.org/grpc/xds"`; in Java add
`grpc-xds`; in Python the C-core xDS support is enabled by the `xds:` scheme. Feature coverage differs by
language: check the gRPC xDS features table.

## Kubernetes checklist for gRPC

```yaml
apiVersion: v1
kind: Service
metadata: { name: orders-headless }
spec:
  clusterIP: None                     # headless: DNS returns pod IPs, for client-side LB or Envoy STRICT_DNS
  selector: { app: orders }
  ports:
    - name: grpc
      port: 50051
      appProtocol: grpc               # hints meshes and gateways that this is HTTP/2 gRPC
---
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute                       # Gateway API: GA in v1.1
metadata: { name: orders }
spec:
  parentRefs: [{ name: public-gateway }]
  hostnames: ["api.acme.example"]
  rules:
    - matches: [{ method: { service: acme.orders.v1.OrderService } }]
      backendRefs: [{ name: orders, port: 50051 }]
```

* Ingress-NGINX needs `nginx.ingress.kubernetes.io/backend-protocol: "GRPC"` (or `GRPCS`) and TLS, since browsers
  and most clients only negotiate HTTP/2 over TLS at the edge.
* Probes: native `grpc:` readiness and liveness probes (module 11).
* Graceful shutdown: `preStop` sleep (5-10 s) so endpoints are removed, then `server.stop(grace)` on SIGTERM, and
  `terminationGracePeriodSeconds` longer than the grace.
* Servers: `max_connection_age` (for example 5-30 min) so clients rebalance after scale-outs.
* HPA on CPU works only if load is actually balanced; fix LB first.

## Circuit breaking and outlier detection

Two different protections that interviewers like to see separated:

* **Outlier detection** ejects *individual backends* that misbehave: after N consecutive 5xx/gateway errors, or a
  success rate far below the cluster's, the host is removed from the LB rotation for `baseEjectionTime` (growing on
  repeat ejections), capped by `maxEjectionPercent`. Envoy and Istio (`outlierDetection` in a DestinationRule) do it
  in the proxy; gRPC clients have an `outlier_detection` LB policy (gRFC A50) that wraps round_robin and is configured
  through xDS or service config.
* **Circuit breaking** limits load on a *whole upstream* so a slow dependency cannot absorb all your resources:
  Envoy `circuit_breakers.thresholds` (`max_connections`, `max_pending_requests`, `max_requests` (concurrent
  streams for HTTP/2), `max_retries`); requests over the limit fail fast (Envoy returns 503 with the `x-envoy-overloaded`
  header, which gRPC clients see as UNAVAILABLE). gRPC's xDS client honours `max_requests` per cluster.

```yaml
clusters:
  - name: payments
    circuit_breakers:
      thresholds: [{ priority: DEFAULT, max_requests: 1000, max_pending_requests: 100, max_retries: 3 }]
    outlier_detection: { consecutive_5xx: 5, interval: 10s, base_ejection_time: 30s, max_ejection_percent: 50 }
```

In application code the same idea is a client-side breaker (resilience4j in Java, for example) that opens after a
failure rate threshold and returns UNAVAILABLE locally; combine it with deadlines and retry throttling, never with
unbounded retries.

## Least request: power of two choices

```python run
import random

def simulate(policy, n_backends=5, calls=3000, seed=3):
    rng = random.Random(seed)
    speed = [1, 1, 1, 1, 8]                      # backend 4 is 8x slower (bad node)
    outstanding, served = [0] * n_backends, [0] * n_backends
    rr = 0
    for _ in range(calls):
        if policy == "round_robin":
            b = rr % n_backends; rr += 1
        else:                                     # P2C: sample two, pick the one with fewer in flight
            x, y = rng.sample(range(n_backends), 2)
            b = x if outstanding[x] <= outstanding[y] else y
        outstanding[b] += speed[b]; served[b] += 1
        for i in range(n_backends):               # every tick each backend finishes one unit of work
            outstanding[i] = max(0, outstanding[i] - 1)
    return served, max(outstanding)

for p in ["round_robin", "least_request"]:
    served, backlog = simulate(p)
    print(f"{p:<14} served={served} worst backlog={backlog}")
```

Round robin keeps feeding the slow node its full share, so its queue grows without bound; least request sends it
far fewer calls. This is why Envoy and Linkerd default to load-aware algorithms for gRPC.

## Exercise: P2C picker

Implement `p2c_pick(outstanding, rng)`: sample two distinct indices with `rng.sample(range(len(outstanding)), 2)`
and return the one with fewer outstanding calls (the first sampled on ties). Then run 6 picks, incrementing the
chosen backend's count, and print the chosen indices and final counts.

```python exercise id=p2c
import random

def p2c_pick(outstanding, rng):
    # TODO
    return 0

rng = random.Random(42)
outstanding = [3, 0, 5, 1]
picks = []
for _ in range(6):
    b = p2c_pick(outstanding, rng)
    outstanding[b] += 1
    picks.append(b)
print(picks, outstanding)
```

```text expect id=p2c
[3, 0, 1, 0, 0, 3] [6, 1, 5, 3]
```

```python solution id=p2c
import random

def p2c_pick(outstanding, rng):
    x, y = rng.sample(range(len(outstanding)), 2)
    return x if outstanding[x] <= outstanding[y] else y

rng = random.Random(42)
outstanding = [3, 0, 5, 1]
picks = []
for _ in range(6):
    b = p2c_pick(outstanding, rng)
    outstanding[b] += 1
    picks.append(b)
print(picks, outstanding)
```

## Interview check

**Q: How do you load-balance gRPC in Kubernetes?**
> Not with a plain ClusterIP. Use client-side round_robin with a headless Service, a service mesh (Linkerd, Istio) that balances per request, an L7 proxy such as Envoy, or proxyless gRPC with xDS. Add `max_connection_age` on servers and native gRPC health probes.

**Q: What is xDS and what is proxyless gRPC?**
> xDS is Envoy's family of discovery APIs (listeners, routes, clusters, endpoints, secrets). gRPC clients and servers can speak it directly, receiving endpoints, LB policies, routing, retries and mTLS certificates from a control plane without a sidecar, saving a hop and sidecar resources at the cost of language-specific feature coverage.

**Q: What must an Envoy cluster have to proxy gRPC?**
> HTTP/2 to the upstream (`http2_protocol_options` via `HttpProtocolOptions`), an endpoint discovery that sees all pods (STRICT_DNS on a headless Service or EDS), ideally gRPC health checks, a load-aware LB policy, and route timeouts that respect `grpc-timeout`.

**Q: Why is least-request better than round robin for heterogeneous backends?**
> Round robin gives every backend the same share regardless of speed, so a slow node accumulates a queue and raises tail latency. Least request (P2C) picks the less loaded of two random backends, which adapts to speed differences at O(1) cost and without global state.

**Q: How do you expose a gRPC service to the internet from Kubernetes?**
> Through an HTTP/2-capable L7 entry point with TLS: Gateway API `GRPCRoute` on a gateway like Envoy Gateway or Istio, ingress-nginx with `backend-protocol: GRPC`, or a cloud L7 LB that supports gRPC. Add auth, rate limits, message size limits, and typically gRPC-Web or JSON transcoding for browsers.
