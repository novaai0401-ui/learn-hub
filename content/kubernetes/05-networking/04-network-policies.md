---
title: NetworkPolicies
description: The default allow-all model, how selecting a Pod makes it default-deny for that direction, ingress/egress rules, namespace and IP blocks, DNS egress, and a policy evaluator.
minutes: 14
objectives:
  - Explain that policies are additive allow-lists and isolation is per direction
  - Write default-deny, allow-from-namespace and DNS egress policies
  - Know the AND vs OR trap in from/to entries
  - Evaluate whether a connection is allowed, in JS
---

## Explain it like I'm 10

By default, every Pod in a cluster can talk to every other Pod. A NetworkPolicy is a firewall rule that limits this. Once a policy selects a Pod for a direction (incoming or outgoing), only traffic the policies allow can pass.

Think of a school where any pupil can walk into any room. Then the head says: "The science lab is now members only". From that moment, only people on the lab's list may enter, but other rooms stay open. A list entry like "Year 9 pupils who are in the science club" means both must be true, while two separate entries "Year 9" and "science club" means either.

Tiny example: a policy selects "app: db" and allows ingress only from Pods with "app: api" on port 5432. The web Pod can no longer reach the database. If you add egress rules to the api, remember to allow DNS on port 53, or it cannot even look up names.

Words to know:
- **NetworkPolicy**: rules allowing traffic to or from selected Pods.
- **Default allow**: with no policy, all traffic is allowed.
- **Default deny**: once selected, anything not allowed is blocked.
- **Ingress / egress**: incoming / outgoing traffic.
- **podSelector / namespaceSelector / ipBlock**: match by Pod labels / namespace labels / IP ranges.
- **AND vs OR**: selectors in one entry must all match; separate entries are alternatives.
- **CNI plug-in**: the network plug-in that actually enforces policies.

## The model

* By default **all Pods can talk to all Pods**.
* A Pod becomes **isolated for ingress** once any NetworkPolicy with `policyTypes: [Ingress]` selects it, and the same
  for egress. Then only traffic allowed by **some** policy passes. Policies are **union-only allow-lists**: there is
  no deny rule.
* For a connection A to B to work, **A's egress** must allow it (if A is egress-isolated) **and B's ingress** must
  allow it (if B is ingress-isolated). Replies to allowed connections are allowed automatically (stateful).
* It needs a CNI that enforces policy (Calico, Cilium, OVN-Kubernetes). Plain Flannel ignores them.

```yaml
# 1. default deny all ingress and egress in namespace shop
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: shop }
spec:
  podSelector: {}                      # all pods in the namespace
  policyTypes: [Ingress, Egress]
---
# 2. allow DNS egress for everyone (otherwise nothing resolves!)
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-dns, namespace: shop }
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
---
# 3. api accepts traffic only from web pods, on 8080
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: api-from-web, namespace: shop }
spec:
  podSelector: { matchLabels: { app: api } }
  policyTypes: [Ingress]
  ingress:
    - from: [{ podSelector: { matchLabels: { app: web } } }]
      ports: [{ protocol: TCP, port: 8080 }]
```

## The AND/OR trap

```yaml
from:
  - namespaceSelector: { matchLabels: { team: a } }
    podSelector: { matchLabels: { app: web } }      # ONE entry: namespace team=a AND pod app=web
---
from:
  - namespaceSelector: { matchLabels: { team: a } }
  - podSelector: { matchLabels: { app: web } }      # TWO entries: any pod in team=a OR app=web in THIS namespace
```

One dash changes the meaning. Also: a `podSelector` alone in `from` means pods **in the policy's own namespace**.
`ipBlock` is for cluster-external CIDRs. Pod IPs are ephemeral, so do not use `ipBlock` for them.

Newer: SIG Network's network-policy-api project adds cluster-scoped policies with explicit **deny**, **pass** and
priority for platform teams. It started as `AdminNetworkPolicy` and `BaselineAdminNetworkPolicy` (v1alpha1); in
October 2025 the project merged them into one **`ClusterNetworkPolicy`** (v1alpha2) with a `tier` field (`Admin`
evaluated before namespace NetworkPolicies, `Baseline` after). They are still alpha CRDs, and some products
(OpenShift 4.21/4.22 docs) still describe the ANP/BANP pair. Cilium and Calico have their own richer CRDs (L7, FQDN).

## Simulation: is the connection allowed?

**Simplifications:** ports are plain numbers, there is no `ipBlock`, and `matchLabels` only.

```js run
const match = (sel, labels) => Object.entries(sel ?? {}).every(([k, v]) => labels[k] === v);

function peerMatches(peer, policyNs, target) {
  const nsOk = peer.namespaceSelector ? match(peer.namespaceSelector, target.nsLabels) : target.ns === policyNs;
  const podOk = peer.podSelector ? match(peer.podSelector, target.labels) : true;
  return nsOk && podOk;
}
function allowedDir(policies, pod, peer, port, dir) {
  const sel = policies.filter(p => p.ns === pod.ns && match(p.podSelector, pod.labels) && p.policyTypes.includes(dir));
  if (!sel.length) return true;                                // not isolated in this direction
  const key = dir === "Ingress" ? "ingress" : "egress", peersKey = dir === "Ingress" ? "from" : "to";
  return sel.some(p => (p[key] ?? []).some(rule =>
    (!rule[peersKey] || rule[peersKey].some(pe => peerMatches(pe, p.ns, peer))) &&
    (!rule.ports || rule.ports.includes(port))));
}
function allowed(policies, src, dst, port) {
  return allowedDir(policies, src, dst, port, "Egress") && allowedDir(policies, dst, src, port, "Ingress");
}

const nsShop = { name: "shop" };
const web = { ns: "shop", nsLabels: { name: "shop" }, labels: { app: "web" } };
const api = { ns: "shop", nsLabels: { name: "shop" }, labels: { app: "api" } };
const job = { ns: "batch", nsLabels: { name: "batch" }, labels: { app: "web" } };
const policies = [
  { ns: "shop", podSelector: {}, policyTypes: ["Ingress"] },
  { ns: "shop", podSelector: { app: "api" }, policyTypes: ["Ingress"],
    ingress: [{ from: [{ podSelector: { app: "web" } }], ports: [8080] }] },
];
console.log("web -> api:8080", allowed(policies, web, api, 8080));
console.log("web -> api:9090", allowed(policies, web, api, 9090));
console.log("batch/web -> api:8080", allowed(policies, job, api, 8080));
console.log("api -> web:3000", allowed(policies, api, web, 3000));
```

The last one is false because `web` is isolated by the default-deny ingress policy and nothing allows ingress to it.

## Exercise: add egress default-deny

Using the evaluator above (copied in), add a policy that makes `api` egress-isolated, allowing only port 5432 to Pods
labelled `app: db` in namespace `data` (namespace label `name: data`). Then print the four checks.

```js exercise id=netpol-egress
const match = (sel, labels) => Object.entries(sel ?? {}).every(([k, v]) => labels[k] === v);
function peerMatches(peer, policyNs, target) {
  const nsOk = peer.namespaceSelector ? match(peer.namespaceSelector, target.nsLabels) : target.ns === policyNs;
  const podOk = peer.podSelector ? match(peer.podSelector, target.labels) : true;
  return nsOk && podOk;
}
function allowedDir(policies, pod, peer, port, dir) {
  const sel = policies.filter(p => p.ns === pod.ns && match(p.podSelector, pod.labels) && p.policyTypes.includes(dir));
  if (!sel.length) return true;
  const key = dir === "Ingress" ? "ingress" : "egress", peersKey = dir === "Ingress" ? "from" : "to";
  return sel.some(p => (p[key] ?? []).some(rule =>
    (!rule[peersKey] || rule[peersKey].some(pe => peerMatches(pe, p.ns, peer))) &&
    (!rule.ports || rule.ports.includes(port))));
}
const allowed = (ps, s, d, port) => allowedDir(ps, s, d, port, "Egress") && allowedDir(ps, d, s, port, "Ingress");

const api = { ns: "shop", nsLabels: { name: "shop" }, labels: { app: "api" } };
const db = { ns: "data", nsLabels: { name: "data" }, labels: { app: "db" } };
const cache = { ns: "data", nsLabels: { name: "data" }, labels: { app: "redis" } };
const policies = [
  // TODO: egress policy for api
];
console.log(allowed(policies, api, db, 5432), allowed(policies, api, db, 22),
            allowed(policies, api, cache, 5432), allowed(policies, db, api, 8080));
```

```text expect id=netpol-egress
true false false true
```

```js solution id=netpol-egress
const match = (sel, labels) => Object.entries(sel ?? {}).every(([k, v]) => labels[k] === v);
function peerMatches(peer, policyNs, target) {
  const nsOk = peer.namespaceSelector ? match(peer.namespaceSelector, target.nsLabels) : target.ns === policyNs;
  const podOk = peer.podSelector ? match(peer.podSelector, target.labels) : true;
  return nsOk && podOk;
}
function allowedDir(policies, pod, peer, port, dir) {
  const sel = policies.filter(p => p.ns === pod.ns && match(p.podSelector, pod.labels) && p.policyTypes.includes(dir));
  if (!sel.length) return true;
  const key = dir === "Ingress" ? "ingress" : "egress", peersKey = dir === "Ingress" ? "from" : "to";
  return sel.some(p => (p[key] ?? []).some(rule =>
    (!rule[peersKey] || rule[peersKey].some(pe => peerMatches(pe, p.ns, peer))) &&
    (!rule.ports || rule.ports.includes(port))));
}
const allowed = (ps, s, d, port) => allowedDir(ps, s, d, port, "Egress") && allowedDir(ps, d, s, port, "Ingress");

const api = { ns: "shop", nsLabels: { name: "shop" }, labels: { app: "api" } };
const db = { ns: "data", nsLabels: { name: "data" }, labels: { app: "db" } };
const cache = { ns: "data", nsLabels: { name: "data" }, labels: { app: "redis" } };
const policies = [
  { ns: "shop", podSelector: { app: "api" }, policyTypes: ["Egress"],
    egress: [{ to: [{ namespaceSelector: { name: "data" }, podSelector: { app: "db" } }], ports: [5432] }] },
];
console.log(allowed(policies, api, db, 5432), allowed(policies, api, db, 22),
            allowed(policies, api, cache, 5432), allowed(policies, db, api, 8080));
```

`db -> api` is still true: nothing isolates `db` egress or `api` ingress. Egress policies on `api` do not affect
connections *to* it.

## Interview check

**Q: What is the default network behaviour, and how do you get default-deny?**
> Everything is allowed. Apply a policy with `podSelector: {}` and `policyTypes: [Ingress, Egress]` and no rules in each namespace. Then add explicit allows, starting with DNS egress.

**Q: Can a NetworkPolicy deny a specific source?**
> Not with the core API. Policies only add allowed traffic, and isolation comes from being selected. Explicit deny needs AdminNetworkPolicy or CNI-specific CRDs (Calico, Cilium).

**Q: You applied default-deny egress and everything broke, including calls to Services by name. Why?**
> DNS to CoreDNS in `kube-system` is now blocked. Allow UDP and TCP 53 to the kube-dns Pods.

**Q: Explain the difference between one `from` entry with both selectors and two entries.**
> One entry ANDs them: pods matching podSelector inside namespaces matching namespaceSelector. Two entries OR them: any pod in those namespaces, or matching pods in the policy's own namespace.

**Q: Policies are applied but nothing is blocked. Why?**
> The CNI does not enforce NetworkPolicy (plain Flannel, for example), or the policy's `podSelector` does not match the Pods. Check the labels, and test with a debug Pod.
