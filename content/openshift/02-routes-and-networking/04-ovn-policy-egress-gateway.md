---
title: OVN-Kubernetes, network policy tiers, egress and Gateway API
description: The default network plugin, how AdminNetworkPolicy, NetworkPolicy and BaselineAdminNetworkPolicy combine, EgressIP and EgressFirewall, and Gateway API on OpenShift 4.19+.
minutes: 16
objectives:
  - Explain OVN-Kubernetes as the only supported network plugin and what replaced OpenShift SDN
  - Predict a traffic verdict across the ANP, NetworkPolicy and BANP tiers
  - Choose between EgressIP and EgressFirewall for egress control
  - Set up Gateway API on OpenShift and say how it relates to Routes
---

## Explain it like I'm 10

OpenShift's networking is provided by a plug-in called OVN-Kubernetes. This lesson covers who decides which traffic is allowed (three layers of policy), how to control traffic leaving the cluster, and the newer Gateway API for incoming traffic.

Think of a school with three layers of rules. The headteacher's rules come first and cannot be overruled ("nobody enters the boiler room"). Then each class's own rules. Then the school's default rules for anything not covered. For leaving the school, there is one gate with a fixed sign-out name (EgressIP) and a list of places pupils may visit (EgressFirewall).

Tiny example: an AdminNetworkPolicy denies all traffic to the database namespace except from "payments". A team's NetworkPolicy tries to allow its app in, but the admin rule wins. Pods in "payments" leave the cluster with IP 10.0.0.50, so the external bank's firewall can allow just that address.

Words to know:
- **OVN-Kubernetes**: OpenShift's default network plug-in.
- **AdminNetworkPolicy (ANP)**: cluster-admin rules evaluated first.
- **NetworkPolicy**: namespace-level rules written by teams.
- **BaselineAdminNetworkPolicy (BANP)**: cluster defaults evaluated last.
- **EgressIP**: a fixed source IP for traffic leaving from chosen pods.
- **EgressFirewall**: allowed or denied external destinations.
- **Gateway API**: the newer Kubernetes standard for routing incoming traffic.

## The network plugin

**OVN-Kubernetes** is the default network plugin since 4.12 and the only one since **OpenShift SDN was removed in
4.17** (clusters had to migrate first). It builds an overlay with Geneve tunnels, programs Open vSwitch flows on
every node, and implements Services, NetworkPolicy and egress features as OVN logical rules (ACLs).

Things interviewers expect you to know:

| Topic | What to say |
|---|---|
| Pod network | Default cluster network `10.128.0.0/14`, a `/23` per node; Service network `172.30.0.0/16` |
| Debugging | `oc debug node/<n>` then `ovs-vsctl show`, `ovn-nbctl`/`ovn-sbctl` from the `ovnkube-node` pods, `oc adm must-gather -- /usr/bin/gather_network_logs` |
| MTU | Overlay overhead is 100 bytes for Geneve; a wrong MTU shows as large packets hanging while small ones work |
| Multus | Secondary networks per pod with `NetworkAttachmentDefinition` (SR-IOV, macvlan, bridge) |

## Three policy tiers

OVN-Kubernetes evaluates three tiers, in this order:

```text
Tier 1  AdminNetworkPolicy (ANP)      cluster-scoped, set by cluster admins, priority 0-99 (lower number wins)
          action Allow  -> allowed, stop (namespace NetworkPolicy cannot block it)
          action Deny   -> denied, stop (namespace NetworkPolicy cannot allow it)
          action Pass   -> skip the rest of the ANP tier, go to tier 2
Tier 2  NetworkPolicy                  namespaced, owned by the project team
          if any policy selects the pod for that direction: allowed only if some policy allows it; stop
          if no policy selects the pod: go to tier 3
Tier 3  BaselineAdminNetworkPolicy     cluster singleton named "default"; Allow or Deny defaults teams may override
          no match -> allowed (Kubernetes default)
```

ANP and BANP (`policy.networking.k8s.io/v1alpha1`) were Technology Preview in 4.14 and 4.15 and are **generally
available from 4.16** (4.16 release notes, "AdminNetworkPolicy is generally available"). Use ANP for guardrails no tenant may break (always allow
monitoring scrapes, always deny the metadata service), and BANP for the default-deny that a tenant can relax with
their own NetworkPolicy.

```yaml
apiVersion: policy.networking.k8s.io/v1alpha1
kind: AdminNetworkPolicy
metadata:
  name: allow-monitoring
spec:
  priority: 10
  subject:
    namespaces:
      matchLabels: { tenant: "true" }
  ingress:
    - name: from-monitoring
      action: Allow
      from:
        - namespaces:
            matchLabels: { kubernetes.io/metadata.name: openshift-monitoring }
```

Router traffic: with OVN-Kubernetes, router pods on host network are selected by the namespace label
`policy-group.network.openshift.io/ingress: ""`, so a tenant's "allow from router" NetworkPolicy uses that label.

## Simulation: three-tier verdict

```js run
// Simplified OVN-Kubernetes ingress evaluation for one destination pod.
function verdict(flow, { anps = [], netpols = [], banp = [] }) {
  const sorted = [...anps].sort((a, b) => a.priority - b.priority);
  for (const anp of sorted) {
    if (!anp.subject(flow.dst)) continue;
    const rule = anp.rules.find(r => r.from(flow.src));
    if (!rule) continue;
    if (rule.action === "Allow") return `allow (ANP ${anp.name})`;
    if (rule.action === "Deny") return `deny (ANP ${anp.name})`;
    break; // Pass: leave the ANP tier
  }
  const selecting = netpols.filter(p => p.podSelector(flow.dst));
  if (selecting.length) {
    return selecting.some(p => p.from(flow.src)) ? "allow (NetworkPolicy)" : "deny (NetworkPolicy isolation)";
  }
  const b = banp.find(r => r.subject(flow.dst) && r.from(flow.src));
  if (b) return `${b.action.toLowerCase()} (BANP)`;
  return "allow (default)";
}

const ns = n => p => p.ns === n;
const tenant = p => p.ns.startsWith("team-");
const policies = {
  anps: [
    { name: "allow-monitoring", priority: 10, subject: tenant, rules: [{ action: "Allow", from: ns("openshift-monitoring") }] },
    { name: "deny-sandbox", priority: 20, subject: tenant, rules: [{ action: "Deny", from: ns("sandbox") }] },
  ],
  netpols: [
    { podSelector: p => p.ns === "team-a" && p.app === "web", from: s => s.ns === "openshift-ingress" },
  ],
  banp: [{ subject: tenant, from: () => true, action: "Deny" }],
};
const flows = [
  { src: { ns: "openshift-monitoring" }, dst: { ns: "team-a", app: "web" } },
  { src: { ns: "openshift-ingress" }, dst: { ns: "team-a", app: "web" } },
  { src: { ns: "team-b" }, dst: { ns: "team-a", app: "web" } },
  { src: { ns: "team-b" }, dst: { ns: "team-a", app: "db" } },
  { src: { ns: "sandbox" }, dst: { ns: "team-a", app: "web" } },
  { src: { ns: "team-b" }, dst: { ns: "tools", app: "wiki" } },
];
for (const f of flows) console.log(`${f.src.ns} -> ${f.dst.ns}/${f.dst.app}: ${verdict(f, policies)}`);
```

Read line 1: the team's NetworkPolicy only allows the router, yet monitoring still gets in, because the ANP tier
decides first. Line 4: `db` has no NetworkPolicy, so the BANP default-deny applies; the team could relax it with a
NetworkPolicy, which it could never do for line 5's ANP Deny.

## Exercise: Pass versus Allow

Change the `allow-monitoring` ANP action from `Allow` to `Pass` and print the verdict for the first flow
(`openshift-monitoring -> team-a/web`) in the same format as the simulation.

```js exercise id=anp-pass
// TODO: paste verdict() and the policies from above, change the action to "Pass", then print flow 1.
console.log("");
```

```text expect id=anp-pass
openshift-monitoring -> team-a/web: deny (NetworkPolicy isolation)
```

```js solution id=anp-pass
function verdict(flow, { anps = [], netpols = [], banp = [] }) {
  for (const anp of [...anps].sort((a, b) => a.priority - b.priority)) {
    if (!anp.subject(flow.dst)) continue;
    const rule = anp.rules.find(r => r.from(flow.src));
    if (!rule) continue;
    if (rule.action === "Allow") return `allow (ANP ${anp.name})`;
    if (rule.action === "Deny") return `deny (ANP ${anp.name})`;
    break;
  }
  const selecting = netpols.filter(p => p.podSelector(flow.dst));
  if (selecting.length) return selecting.some(p => p.from(flow.src)) ? "allow (NetworkPolicy)" : "deny (NetworkPolicy isolation)";
  const b = banp.find(r => r.subject(flow.dst) && r.from(flow.src));
  return b ? `${b.action.toLowerCase()} (BANP)` : "allow (default)";
}
const tenant = p => p.ns.startsWith("team-");
const policies = {
  anps: [{ name: "allow-monitoring", priority: 10, subject: tenant, rules: [{ action: "Pass", from: p => p.ns === "openshift-monitoring" }] }],
  netpols: [{ podSelector: p => p.ns === "team-a" && p.app === "web", from: s => s.ns === "openshift-ingress" }],
  banp: [{ subject: tenant, from: () => true, action: "Deny" }],
};
const f = { src: { ns: "openshift-monitoring" }, dst: { ns: "team-a", app: "web" } };
console.log(`${f.src.ns} -> ${f.dst.ns}/${f.dst.app}: ${verdict(f, policies)}`);
```

## Egress: EgressIP vs EgressFirewall

| | EgressIP | EgressFirewall |
|---|---|---|
| Problem | An external firewall or database allow-lists by **source IP**; pod traffic normally leaves with the node IP | Stop pods reaching destinations outside the cluster |
| Object | `EgressIP` (`k8s.ovn.org/v1`, cluster-scoped) with `namespaceSelector`/`podSelector` | `EgressFirewall` (`k8s.ovn.org/v1`), **one per namespace, named `default`** |
| Setup | Label nodes `k8s.ovn.org/egress-assignable: ""`; the IP must be in the node subnet (cloud: within provider limits) | Ordered `egress` rules: `Allow`/`Deny` by `cidrSelector` or `dnsName`; first match wins |
| Failure | The IP moves to another assignable node if its node fails | Traffic not matched by any rule is allowed, so end with a `Deny 0.0.0.0/0` |

```yaml
apiVersion: k8s.ovn.org/v1
kind: EgressFirewall
metadata:
  name: default
  namespace: team-a
spec:
  egress:
    - type: Allow
      to: { dnsName: api.partner.example.com }
    - type: Allow
      to: { cidrSelector: 10.20.0.0/16 }
    - type: Deny
      to: { cidrSelector: 0.0.0.0/0 }
```

```js run
// EgressFirewall: first matching rule wins; unmatched traffic is allowed.
const ip = s => s.split(".").reduce((a, o) => a * 256 + Number(o), 0);
const inCidr = (addr, cidr) => { const [base, bits] = cidr.split("/"); const size = 2 ** (32 - Number(bits)); return Math.floor(ip(addr) / size) === Math.floor(ip(base) / size); };
const rules = [
  { type: "Allow", cidr: "10.20.0.0/16" },
  { type: "Deny", cidr: "0.0.0.0/0" },
];
const decide = dst => (rules.find(r => inCidr(dst, r.cidr)) ?? { type: "Allow (no rule)" }).type;
for (const d of ["10.20.3.4", "8.8.8.8", "10.21.0.1"]) console.log(d, decide(d));
```

## Gateway API on OpenShift

Gateway API is **GA in OpenShift 4.19** and is managed by the **Ingress Operator**. You create a `GatewayClass` whose
`controllerName` is `openshift.io/gateway-controller/v1` (the only value it accepts); the operator then installs a
lightweight OpenShift Service Mesh 3 control plane (`istiod-openshift-gateway` in `openshift-ingress`) and runs an
Envoy deployment per `Gateway`. Apps attach `HTTPRoute`/`GRPCRoute` objects.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: openshift-default
spec:
  controllerName: openshift.io/gateway-controller/v1
```

Pitfalls: Service Mesh 2.x and the 3.x control plane this installs cannot coexist on one cluster; the Gateway API CRDs
are owned by the platform from 4.19, so pre-installed incompatible CRDs can block the 4.18 to 4.19 upgrade. Routes
are not deprecated: the HAProxy router still serves Routes and Ingress, Gateway API is an additional, portable,
role-oriented API (infra owns `Gateway`, app teams own `HTTPRoute`).

## Interview check

**Q: In what order does OVN-Kubernetes evaluate AdminNetworkPolicy, NetworkPolicy and BaselineAdminNetworkPolicy?**

> ANP first, by priority (lower number first); Allow or Deny is final, Pass hands off to NetworkPolicy. If any
> NetworkPolicy selects the pod, it decides (allow only if a policy matches). Only when no NetworkPolicy selects the pod
> does the BANP apply; with no match at all, traffic is allowed.

**Q: You want a default-deny that teams can relax, and a monitoring allow that teams cannot break. How?**

> Default-deny in the BaselineAdminNetworkPolicy, because any NetworkPolicy a team writes takes precedence over it. The
> monitoring rule as an ANP with action Allow, which no namespace policy can override.

**Q: A partner's firewall allow-lists one source IP for your app. What do you use?**

> An EgressIP selecting the app's namespace (or pods), with nodes labelled `k8s.ovn.org/egress-assignable`. Traffic
> to the outside then leaves with that IP, and it fails over between assignable nodes.

**Q: Which network plugin does OpenShift 4.21 use, and what happened to OpenShift SDN?**

> OVN-Kubernetes. OpenShift SDN was deprecated and removed in 4.17, so clusters had to migrate (offline or live
> migration) before upgrading to 4.17.

**Q: Does Gateway API replace Routes?**

> No. It is GA from 4.19 and managed by the Ingress Operator using an Istio/Envoy implementation from Service Mesh 3,
> good for portable, role-split configuration. Routes remain supported and are still the simplest way to get
> edge/passthrough/re-encrypt on the default router.
