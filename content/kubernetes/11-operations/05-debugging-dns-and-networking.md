---
title: Debugging DNS and networking with kubectl debug
description: Ephemeral containers, debug profiles, copies and node shells; a layer-by-layer method for DNS and connectivity failures; reading kube-proxy rules and conntrack; MTU and intermittent DNS timeouts.
minutes: 16
objectives:
  - Choose between an ephemeral container, a Pod copy and a node debug shell
  - Debug DNS from inside the failing Pod's network namespace
  - Localise a connectivity failure layer by layer, from Pod IP to Service to name
  - Recognise MTU and conntrack problems from their symptoms
---

## Explain it like I'm 10

Network problems are some of the hardest to debug. This lesson shows how to get a shell exactly where the problem is, and a layer-by-layer method to check DNS, Services, network rules and the underlying connection.

Think of a letter that never arrives. You check each step in order: was the address written right (DNS), did the post office route it to the right town (Service and kube-proxy), was a gate locked on the way (NetworkPolicy), and did the envelope fit through the letterbox (MTU)?

Tiny example: "kubectl debug -it pod/web --image=busybox --target=web" adds an ephemeral container sharing the Pod's processes and network. "nslookup api" fails, so check CoreDNS Pods and their logs. If DNS works but connecting times out, check endpoints and NetworkPolicies. If small requests work but large ones hang, suspect MTU. Occasional 5-second DNS delays can come from conntrack races.

Words to know:
- **Ephemeral container**: a temporary debug container added to a running Pod.
- **Debug profile**: preset permissions for debugging, like netadmin.
- **Node shell**: a debug Pod with access to the node.
- **Layer-by-layer**: checking DNS, then Service, then policy, then packets.
- **conntrack**: the Linux table tracking network connections.
- **MTU**: the largest packet size a network path allows.

## Three ways to get a shell where the problem is

```bash
# 1. ephemeral container in the RUNNING Pod: same network namespace, optionally the same process namespace
kubectl debug -it api-7c9d-x2 --image=nicolaka/netshoot --target=api --profile=netadmin
# 2. a COPY of the Pod with changes (a shell image, a different command), for CrashLoopBackOff
kubectl debug api-7c9d-x2 -it --copy-to=api-debug --container=api --image=busybox:1.36 -- sh
# 3. a Pod on the NODE with the host's namespaces and its filesystem at /host
kubectl debug node/node-12 -it --image=nicolaka/netshoot --profile=sysadmin
```

* Ephemeral containers (GA 1.25) cannot be removed or restarted once added, have no ports, probes or resources, and
  must pass Pod Security admission. A `restricted` namespace rejects the `netadmin` profile, which adds `NET_ADMIN`
  and `NET_RAW` for `tcpdump`. Plan a break-glass path for that.
* `--profile` (`legacy`, `general`, `baseline`, `restricted`, `netadmin`, `sysadmin`) sets the security context of the
  debug container. Pick the least privilege that works.
* The ephemeral container shares the Pod's **network namespace**, so `localhost`, the Pod IP, `/etc/resolv.conf` and
  NetworkPolicies are exactly what the app sees. That is why you debug there and not from your laptop.

## DNS, step by step

```bash
cat /etc/resolv.conf                       # nameserver = kube-dns ClusterIP? search domains? ndots:5?
dig +search +short api.shop                # uses the search list like the app does
dig @10.96.0.10 api.shop.svc.cluster.local # ask CoreDNS directly by Service IP
dig @<a CoreDNS Pod IP> api.shop.svc.cluster.local   # bypass the kube-dns Service and kube-proxy
kubectl -n kube-system logs -l k8s-app=kube-dns --tail=50     # enable the `log` plugin in the Corefile temporarily
kubectl -n kube-system get endpointslices -l kubernetes.io/service-name=kube-dns
```

| Result | Meaning |
|---|---|
| Direct CoreDNS Pod IP works, the Service IP does not | kube-proxy rules or NetworkPolicy egress to kube-system |
| `NXDOMAIN` for the Service FQDN | Wrong name or namespace, or the Service does not exist |
| Resolves, but slowly or with intermittent 5 s timeouts | conntrack races on UDP, CoreDNS overloaded or throttled, ndots:5 multiplying queries |
| External names fail, cluster names work | CoreDNS `forward` upstream broken, or egress blocked |

The famous intermittent **5-second delay**: glibc sends A and AAAA queries in parallel over the same UDP socket, and a
conntrack race on the node drops one of them, so the client waits out its 5-second timeout. Fixes: NodeLocal
DNSCache (it also cuts CoreDNS load), `options single-request-reopen` via `dnsConfig` for glibc, or fewer queries by
using FQDNs and a lower `ndots`.

## Connectivity, layer by layer

Work from the bottom up, from the source Pod's network namespace:

```bash
curl -sv http://10.244.3.17:8080/healthz     # 1. Pod IP directly: CNI routing, NetworkPolicy, app listening?
curl -sv http://10.96.12.34:80/healthz       # 2. ClusterIP: kube-proxy rules, EndpointSlices, targetPort
curl -sv http://api.shop/healthz             # 3. name: DNS
ss -ltnp                                     # in the TARGET Pod: is it listening on 0.0.0.0:8080 or only 127.0.0.1?
tcpdump -ni any port 8080                    # in the target Pod: do SYNs arrive? do replies leave?
```

On the node (`kubectl debug node/...`, then `chroot /host` if you need host tools):

```bash
iptables-save | grep -c KUBE-SVC             # iptables mode: Service chains exist?
nft list table ip kube-proxy | head          # nftables mode
conntrack -S                                 # insert_failed / drop counters climbing = conntrack trouble
conntrack -L -d 10.96.12.34                  # live NAT entries for a ClusterIP
```

**MTU:** an overlay (VXLAN, Geneve) adds 50 or more bytes of headers. If the Pod MTU is not lowered to match, small
requests work and large responses hang: TLS handshakes with big certificate chains stall, `curl` of a small health
endpoint works, and a file download freezes. Test with `ping -M do -s 1400 <pod-ip>` and step the size down.

## Simulation: the layer test

```js run
function locate(t) {
  if (!t.podIp) return t.targetListening ? "Pod IP fails while the app listens: CNI routing or NetworkPolicy" : "app not listening on the Pod IP (bound to 127.0.0.1? wrong port?)";
  if (!t.clusterIp) return t.endpoints ? "Pod IP works, ClusterIP fails: kube-proxy rules or wrong targetPort" : "Service has no ready endpoints: selector or readiness";
  if (!t.name) return "IP works, name fails: DNS (resolv.conf, CoreDNS, egress to kube-system on 53)";
  return "network path fine: look at the app, TLS or the edge";
}
const tests = [
  { podIp: false, targetListening: false },
  { podIp: true, clusterIp: false, endpoints: false },
  { podIp: true, clusterIp: true, name: false },
  { podIp: true, clusterIp: true, name: true },
];
tests.forEach((t, i) => console.log(`${i + 1}. ${locate(t)}`));
```

## Exercise: path MTU

Given the Pod network MTU and the physical path MTU, an overlay `overhead` in bytes, and packet sizes sent with the
don't-fragment bit, return for each size `ok` or `drop`. A packet fits when `size + overhead <= pathMtu` **and**
`size <= podMtu`. Then return the largest safe Pod MTU (`pathMtu - overhead`) and whether the configured one is safe.

```js exercise id=mtu-check
function check(podMtu, pathMtu, overhead, sizes) {
  // TODO: return { results: ["1200:ok", ...], safeMtu, configuredSafe }
  return {};
}
const r = check(1500, 1500, 50, [1200, 1450, 1460, 1500]);
console.log(r.results.join(" "));
console.log(`safe pod MTU=${r.safeMtu} configured safe=${r.configuredSafe}`);
const r2 = check(1450, 1500, 50, [1200, 1450, 1460]);
console.log(r2.results.join(" "));
console.log(`safe pod MTU=${r2.safeMtu} configured safe=${r2.configuredSafe}`);
```

```text expect id=mtu-check
1200:ok 1450:ok 1460:drop 1500:drop
safe pod MTU=1450 configured safe=false
1200:ok 1450:ok 1460:drop
safe pod MTU=1450 configured safe=true
```

```js solution id=mtu-check
function check(podMtu, pathMtu, overhead, sizes) {
  const results = sizes.map(s => `${s}:${s + overhead <= pathMtu && s <= podMtu ? "ok" : "drop"}`);
  const safeMtu = pathMtu - overhead;
  return { results, safeMtu, configuredSafe: podMtu <= safeMtu };
}
const r = check(1500, 1500, 50, [1200, 1450, 1460, 1500]);
console.log(r.results.join(" "));
console.log(`safe pod MTU=${r.safeMtu} configured safe=${r.configuredSafe}`);
const r2 = check(1450, 1500, 50, [1200, 1450, 1460]);
console.log(r2.results.join(" "));
console.log(`safe pod MTU=${r2.safeMtu} configured safe=${r2.configuredSafe}`);
```

In the first case the Pod believes it can send 1500-byte packets, so anything between 1451 and 1500 bytes is silently
dropped on the wire, which is the "large responses hang" symptom. In the second case the 1460-byte packet is rejected
locally by the Pod's own MTU, so the stack fragments or lowers its segment size instead and nothing hangs.

## Exercise: read the DNS evidence

Given the results of four lookups from the failing Pod, return the cause, checking in this order:
1. `viaPodIp` fails too: `"CoreDNS itself (pods, config or upstream)"`.
2. `viaPodIp` works but `viaService` fails: `"path to kube-dns Service (kube-proxy or NetworkPolicy)"`.
3. `fqdn` works but `short` fails: `"search domains / namespace (use name.namespace)"`.
4. All work but `slowMs > 4000`: `"conntrack race or overload: NodeLocal DNSCache, single-request-reopen"`.
5. Otherwise `"DNS is fine"`.

```js exercise id=dns-evidence
function dnsCause(r) {
  // TODO
  return "DNS is fine";
}
console.log(dnsCause({ viaPodIp: false, viaService: false, fqdn: false, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: false, fqdn: false, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: true, slowMs: 5003 }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: true, slowMs: 3 }));
```

```text expect id=dns-evidence
CoreDNS itself (pods, config or upstream)
path to kube-dns Service (kube-proxy or NetworkPolicy)
search domains / namespace (use name.namespace)
conntrack race or overload: NodeLocal DNSCache, single-request-reopen
DNS is fine
```

```js solution id=dns-evidence
function dnsCause(r) {
  if (!r.viaPodIp) return "CoreDNS itself (pods, config or upstream)";
  if (!r.viaService) return "path to kube-dns Service (kube-proxy or NetworkPolicy)";
  if (r.fqdn && !r.short) return "search domains / namespace (use name.namespace)";
  if ((r.slowMs ?? 0) > 4000) return "conntrack race or overload: NodeLocal DNSCache, single-request-reopen";
  return "DNS is fine";
}
console.log(dnsCause({ viaPodIp: false, viaService: false, fqdn: false, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: false, fqdn: false, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: false }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: true, slowMs: 5003 }));
console.log(dnsCause({ viaPodIp: true, viaService: true, fqdn: true, short: true, slowMs: 3 }));
```

## Interview check

**Q: How do you debug networking for a distroless Pod?**
> Add an ephemeral container with a network toolbox image (`kubectl debug -it pod --image=nicolaka/netshoot --target=app`), which shares the Pod's network namespace, so DNS config, routes and NetworkPolicies are exactly the app's. Use the `netadmin` profile if you need tcpdump, which a `restricted` namespace may reject.

**Q: A Pod cannot resolve a Service name. Walk me through it.**
> Check `/etc/resolv.conf` in the Pod. Query the kube-dns Service IP, then a CoreDNS Pod IP directly: if only the direct query works, suspect kube-proxy or a NetworkPolicy blocking port 53 to kube-system. If both fail, look at CoreDNS Pods, logs and upstream config. If the FQDN works but the short name does not, it is a namespace or search-domain issue.

**Q: DNS lookups sometimes take exactly 5 seconds. Why?**
> A conntrack race on the node drops one of glibc's parallel A and AAAA UDP queries, and the resolver waits out its 5-second timeout before retrying. Fix with NodeLocal DNSCache, `single-request-reopen` in `dnsConfig`, or fewer lookups through FQDNs and lower ndots, and check `conntrack -S` for insert failures.

**Q: Small requests work, large downloads hang between Pods on different nodes. What do you suspect?**
> MTU. The overlay adds header bytes, and if the Pod interface MTU was not reduced, full-size packets with don't-fragment set are dropped silently. Verify with `ping -M do -s` at decreasing sizes and fix the CNI's MTU setting.

**Q: Pod IP works but the ClusterIP does not. Where do you look?**
> EndpointSlices for the Service (ready endpoints, correct port), `targetPort` against the container port, then the node's kube-proxy rules (`iptables-save` or `nft list table ip kube-proxy`) and kube-proxy logs, and conntrack entries for the ClusterIP.
