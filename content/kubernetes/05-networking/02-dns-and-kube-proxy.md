---
title: Cluster DNS and kube-proxy
description: CoreDNS record forms, search domains and ndots:5, how kube-proxy implements a ClusterIP with iptables/IPVS/nftables, and why gRPC/HTTP2 load balancing surprises people.
minutes: 13
objectives:
  - Resolve Service and Pod names in every form, across namespaces
  - Explain ndots:5 and why external lookups can be slow
  - Explain how a ClusterIP is not a real interface but NAT rules
  - Explain connection-level load balancing and its consequence for long-lived connections
---

## Explain it like I'm 10

Inside a cluster, apps find Services by name through DNS, which CoreDNS provides. kube-proxy then makes the Service's address actually reach a Pod, usually by writing network rules on every node.

Think of a school directory. You look up "music room" and get room number 12 (DNS). But room 12 is actually a sign on a door that leads to whichever music teacher is free; the corridor monitor (kube-proxy) redirects you there.

Tiny example: a Pod looks up "shop". Because of search domains and the ndots:5 setting, it first tries shop.default.svc.cluster.local and gets 10.96.0.15. kube-proxy's rules rewrite that address to one of the Pod IPs. But a gRPC client opens one long-lived connection and sends everything over it, so all its requests stick to one Pod: load balancing happens per connection, not per request.

Words to know:
- **CoreDNS**: the cluster's DNS server.
- **Service DNS name**: name.namespace.svc.cluster.local.
- **Search domains / ndots**: suffixes tried automatically / how many dots before a name is treated as complete.
- **kube-proxy**: programs Service rules on each node.
- **iptables / IPVS / nftables**: Linux mechanisms kube-proxy can use.
- **NAT**: rewriting a packet's destination address.
- **HTTP/2 / gRPC**: protocols that reuse one connection for many requests.

## DNS records

CoreDNS (a Deployment in `kube-system`, behind the `kube-dns` Service) serves:

| Name | Resolves to |
|---|---|
| `api.shop.svc.cluster.local` | ClusterIP of Service `api` in namespace `shop` |
| `api` (from inside `shop`) | same, via search domains |
| `api.shop` (from another namespace) | same |
| `pg-0.pg.db.svc.cluster.local` | the Pod IP of StatefulSet member `pg-0` (headless Service) |
| headless `pg.db.svc.cluster.local` | A records for **all ready** Pod IPs |
| `_http._tcp.api.shop.svc.cluster.local` | SRV record with port |

A Pod's `/etc/resolv.conf`:

```text
nameserver 10.96.0.10
search shop.svc.cluster.local svc.cluster.local cluster.local
options ndots:5
```

**ndots:5** means any name with fewer than 5 dots is tried against each search domain **first**. So
`api.github.com` becomes 4 or more queries (times A and AAAA) before the real one. Fixes: use a trailing dot
(`api.github.com.`), lower `ndots` via `dnsConfig`, or run NodeLocal DNSCache.

```js run
function lookups(name, search, ndots) {
  if (name.endsWith(".")) return [name];
  const dots = name.split(".").length - 1;
  const expanded = search.map(s => `${name}.${s}`);
  return dots >= ndots ? [name, ...expanded] : [...expanded, name];
}
const search = ["shop.svc.cluster.local", "svc.cluster.local", "cluster.local"];
lookups("api.github.com", search, 5).forEach((q, i) => console.log(`${i + 1}. ${q}`));
console.log("---");
lookups("api.github.com.", search, 5).forEach((q, i) => console.log(`${i + 1}. ${q}`));
```

## kube-proxy: a ClusterIP is a NAT rule

No process listens on a ClusterIP. kube-proxy watches Services and EndpointSlices and programs every node:

```text
iptables mode (default):
  KUBE-SERVICES: -d 10.96.12.34/32 -p tcp --dport 80 -> KUBE-SVC-API
  KUBE-SVC-API:  random 1/3 -> KUBE-SEP-1 (DNAT 10.244.1.17:8080)
                 random 1/2 -> KUBE-SEP-2 (DNAT 10.244.2.9:8080)
                 otherwise  -> KUBE-SEP-3 (DNAT 10.244.3.4:8080)
```

| Mode | Notes |
|---|---|
| iptables | Default. Random backend per **new connection**. Rule updates are O(n) on huge clusters |
| ipvs | Kernel L4 load balancer with hash tables and algorithms (rr, lc...). Being de-emphasised in favour of nftables |
| nftables | GA in 1.33. Faster updates, the intended successor to iptables mode |
| eBPF (Cilium) | Replaces kube-proxy entirely |

That is why `ping <ClusterIP>` usually fails (only the TCP/UDP ports are mapped) while `curl` works.

## Connection-level load balancing

kube-proxy balances **connections, not requests**. HTTP/1.1 keep-alive, HTTP/2 and **gRPC** keep one connection, so a
client can pin to one Pod while new Pods sit idle after scale-up. Fixes: client-side balancing over a headless Service,
an L7 proxy or mesh (Envoy, Linkerd), or bounding connection lifetime (`max-connection-age` on the gRPC server).

## Exercise: the iptables probabilities

kube-proxy chains rules with probability `1/(n-i)` for rule `i` (0-based) so that the overall distribution is uniform.
Print each rule's probability (4 decimal places) for `n = 4`, then the **effective** probability of each backend,
proving it is uniform.

```js exercise id=iptables-probability
function ruleProbs(n) { /* TODO */ return []; }
function effective(probs) { /* TODO: P(reach rule i) * p_i */ return []; }
const p = ruleProbs(4);
console.log(p.map(x => x.toFixed(4)).join(" "));
console.log(effective(p).map(x => x.toFixed(4)).join(" "));
```

```text expect id=iptables-probability
0.2500 0.3333 0.5000 1.0000
0.2500 0.2500 0.2500 0.2500
```

```js solution id=iptables-probability
function ruleProbs(n) { return [...Array(n).keys()].map(i => 1 / (n - i)); }
function effective(probs) {
  let remaining = 1;
  return probs.map(p => { const e = remaining * p; remaining -= e; return e; });
}
const p = ruleProbs(4);
console.log(p.map(x => x.toFixed(4)).join(" "));
console.log(effective(p).map(x => x.toFixed(4)).join(" "));
```

## Interview check

**Q: How does a Pod in namespace `web` call Service `api` in namespace `shop`?**
> As `api.shop`, or fully `api.shop.svc.cluster.local`. A bare `api` only resolves inside `shop`, through the search domains.

**Q: What is ndots:5 and why do people tune it?**
> Names with fewer than 5 dots are expanded through the search domains first, so external lookups produce several NXDOMAIN queries (each A and AAAA) before succeeding. That adds latency and DNS load. Use FQDNs with a trailing dot, lower ndots, or use NodeLocal DNSCache.

**Q: Why can't I ping a ClusterIP?**
> It is a virtual IP implemented as DNAT rules for specific protocol and port pairs. No interface owns it and ICMP is not translated.

**Q: After scaling a gRPC service from 2 to 10 Pods, the new Pods get no traffic. Why?**
> kube-proxy balances per connection, and gRPC multiplexes all requests over long-lived HTTP/2 connections that were already open to the old Pods. Use client-side load balancing through a headless Service, an L7 mesh or proxy, or `MAX_CONNECTION_AGE`.

**Q: Which kube-proxy modes exist today?**
> iptables (default), ipvs, and nftables (GA in 1.33, the intended successor). Cilium can replace kube-proxy with eBPF.
