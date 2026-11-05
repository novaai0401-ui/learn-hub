---
title: Security Context Constraints and SCC admission
description: What SCCs control, restricted-v2, how the admission plugin orders and picks an SCC, Pod Security Admission sync, and SCC denials.
minutes: 16
objectives:
  - List what an SCC controls and the defaults of restricted-v2
  - Predict which SCC admits a pod using priority and restrictiveness ordering
  - Grant an SCC to a service account the right way
  - Read and fix "unable to validate against any security context constraint"
---

## Explain it like I'm 10

A Security Context Constraint (SCC) is OpenShift's rule book for what a pod is allowed to do on a machine, such as run as the root user or touch the host's files. When a pod is created, OpenShift picks an SCC the pod is allowed to use and checks the pod against it.

Think of wristbands at a swimming pool. The green band lets you use the shallow pool only. The red band, for lifeguards, lets you use the diving board. When you arrive, staff check which bands you are allowed and give you the most limited band that still fits what you asked for.

Tiny example: a normal pod gets "restricted-v2": no root, a random user id, no host access. A pod that asks to run as root is denied with "unable to validate against any security context constraint", unless its service account has been granted a more powerful SCC like "anyuid".

Words to know:
- **SCC**: Security Context Constraint, an OpenShift pod security policy.
- **restricted-v2**: the default, most limited SCC.
- **anyuid / privileged**: SCCs allowing any user id / nearly full host access.
- **Service account**: the identity a pod runs as.
- **Priority / ordering**: how admission chooses among allowed SCCs.
- **Pod Security Admission (PSA)**: the standard Kubernetes check, kept in sync with SCCs.

## What an SCC is

A **SecurityContextConstraints** object (`security.openshift.io/v1`, cluster-scoped) is OpenShift's pod security
policy. It decides whether a pod may run privileged, which UIDs/GIDs, capabilities, volume types, host namespaces and
SELinux contexts it gets, and it can **mutate** the pod by filling defaults (for example the UID).

Built-in SCCs (OpenShift 4.11+):

| SCC | Key settings | Priority |
|---|---|---|
| **restricted-v2** | runAsUser `MustRunAsRange` (project range), fsGroup/supplementalGroups `MustRunAs` range, SELinux `MustRunAs` (project MCS label), **drop ALL** capabilities (only `NET_BIND_SERVICE` may be added), `allowPrivilegeEscalation: false`, seccomp `runtime/default`, no host access. Default for all authenticated users | none |
| restricted | Older version (pre-4.11 default), no seccomp requirement, drops fewer caps. No longer granted by default on new clusters | none |
| nonroot-v2 | Any **non-zero** UID (`MustRunAsNonRoot`), otherwise like restricted-v2 | none |
| anyuid | `RunAsAny` UID including 0, still no privilege | **10** |
| hostnetwork-v2, hostmount-anyuid, hostaccess | Host network / host paths | none |
| privileged | Everything allowed | none |

## How admission picks an SCC

1. Collect SCCs the **pod's service account** (or the requesting user) can `use` (via RBAC on
   `securitycontextconstraints` with verb `use`, or the legacy `users`/`groups` fields).
2. Sort: **priority** high to low (unset = 0), then **most restrictive first**, then **name**.
3. Try each in order: apply its defaults to the pod and validate. **The first SCC that validates admits the pod**.
4. The pod gets the annotation `openshift.io/scc: <name>`. If none validates, the pod is rejected.

Consequence: granting `anyuid` (priority 10) to a service account means **every** pod of that SA lands on anyuid,
even ones restricted-v2 would accept, so a pod that sets no UID runs as the image's `USER` (maybe root).
Since **OpenShift 4.14** a pod template can pin its SCC with the `openshift.io/required-scc` annotation:
admission then evaluates only that SCC, skipping priority ordering (the SA or user must still be allowed to use it, and
the pod must validate against it, or admission fails).

```text
Error creating: pods "web-5f-" is forbidden: unable to validate against any security context constraint:
[provider "anyuid": Forbidden: not usable by user or serviceaccount,
 spec.containers[0].securityContext.runAsUser: Invalid value: 0: must be in the ranges: [1000680000, 1000689999],
 provider "privileged": Forbidden: not usable by user or serviceaccount, ...]
```

Read it as: each provider tried, and why it rejected. The fix is almost always **change the image or pod spec**, not
"grant anyuid". When an SCC really is needed (a vendor image that must run as a fixed UID), grant it narrowly:

```bash
oc create sa vendor-app
oc adm policy add-scc-to-user anyuid -z vendor-app      # creates a RoleBinding to system:openshift:scc:anyuid
oc set serviceaccount deployment/vendor vendor-app
oc get pod -l app=vendor -o jsonpath='{.items[0].metadata.annotations.openshift\.io/scc}'
```

Never grant SCCs to `default` SA or to `system:authenticated`, and never edit the built-in SCCs (upgrades reset
them); create a custom SCC instead.

**Pod Security Admission (PSA).** Upstream PSA is also enabled. OpenShift's **label synchronizer** sets each
namespace's `pod-security.kubernetes.io/*` labels to match the SCCs its service accounts can use, so PSA warnings
agree with SCCs. `openshift-*` namespaces are excluded. Syncing can be disabled per namespace with
`security.openshift.io/scc.podSecurityLabelSync: "false"`.

## Simulation: the SCC admission evaluator

```js run
const SCCS = [
  { name: "restricted-v2", priority: 0, privileged: false, runAsUser: "MustRunAsRange", allowedCaps: ["NET_BIND_SERVICE"], hostNetwork: false, volumes: ["configMap","secret","emptyDir","persistentVolumeClaim","projected","downwardAPI","ephemeral","csi"] },
  { name: "nonroot-v2",    priority: 0, privileged: false, runAsUser: "MustRunAsNonRoot", allowedCaps: ["NET_BIND_SERVICE"], hostNetwork: false, volumes: ["configMap","secret","emptyDir","persistentVolumeClaim","projected","downwardAPI","ephemeral","csi"] },
  { name: "anyuid",        priority: 10, privileged: false, runAsUser: "RunAsAny", allowedCaps: [], dropAllRequired: false, hostNetwork: false, volumes: ["configMap","secret","emptyDir","persistentVolumeClaim","projected","downwardAPI","ephemeral","csi"] },
  { name: "hostnetwork-v2",priority: 0, privileged: false, runAsUser: "MustRunAsRange", allowedCaps: ["NET_BIND_SERVICE"], hostNetwork: true, volumes: ["configMap","secret","emptyDir","persistentVolumeClaim","projected","downwardAPI","ephemeral","csi"] },
  { name: "privileged",    priority: 0, privileged: true, runAsUser: "RunAsAny", allowedCaps: ["*"], hostNetwork: true, volumes: ["*"] },
];
// Lower score = more restrictive (simplified version of the real scoring by privilege, UID strategy, volumes).
const score = s => (s.privileged ? 100 : 0) + ({ MustRunAsRange: 0, MustRunAsNonRoot: 2, RunAsAny: 4 })[s.runAsUser] + (s.hostNetwork ? 10 : 0) + (s.volumes.includes("*") ? 20 : 0);
const RANGE = [1000680000, 1000689999];

function validate(scc, pod) {
  const why = [];
  if (pod.privileged && !scc.privileged) why.push("privileged not allowed");
  if (pod.hostNetwork && !scc.hostNetwork) why.push("hostNetwork not allowed");
  let uid = pod.runAsUser;
  if (scc.runAsUser === "MustRunAsRange") {
    if (uid === undefined) uid = RANGE[0];                // SCC defaults the UID
    else if (uid < RANGE[0] || uid > RANGE[1]) why.push(`runAsUser ${uid} not in range`);
  }
  if (scc.runAsUser === "MustRunAsNonRoot" && (uid === 0 || (uid === undefined && pod.imageUser === 0))) why.push("must run as non-root");
  for (const cap of pod.addCaps ?? []) if (!scc.allowedCaps.includes("*") && !scc.allowedCaps.includes(cap)) why.push(`capability ${cap} not allowed`);
  for (const v of pod.volumes ?? []) if (!scc.volumes.includes("*") && !scc.volumes.includes(v)) why.push(`volume ${v} not allowed`);
  return { ok: why.length === 0, why, uid: uid ?? pod.imageUser };
}

function admit(pod, usable) {
  const candidates = SCCS.filter(s => usable.includes(s.name))
    .sort((a, b) => (b.priority - a.priority) || (score(a) - score(b)) || a.name.localeCompare(b.name));
  const errors = [];
  for (const s of candidates) {
    const r = validate(s, pod);
    if (r.ok) return `${pod.name}: admitted by ${s.name} (uid ${r.uid})`;
    errors.push(`${s.name}: ${r.why.join("; ")}`);
  }
  return `${pod.name}: FORBIDDEN [${errors.join(" | ")}]`;
}
const def = ["restricted-v2"];
console.log(admit({ name: "nginx-official", runAsUser: 0, imageUser: 0 }, def));
console.log(admit({ name: "ubi-app", imageUser: 1001 }, def));
console.log(admit({ name: "ubi-app", imageUser: 1001 }, [...def, "anyuid"]));
console.log(admit({ name: "needs-ptrace", imageUser: 1001, addCaps: ["SYS_PTRACE"] }, [...def, "privileged"]));
console.log(admit({ name: "hostpath", imageUser: 1001, volumes: ["hostPath"] }, [...def, "nonroot-v2"]));
```

Note the third line: with anyuid usable, a pod restricted-v2 would accept lands on anyuid and runs as the image's UID
1001 instead of a project UID. Simplifications: real validation covers SELinux, fsGroup, seccomp, sysctls and more,
and the restrictiveness score is computed differently, but priority-then-restrictiveness ordering is real.

## Exercise: which SCC wins?

With `usable = ["restricted-v2", "nonroot-v2", "privileged"]`, print the result line of `admit` for a pod
`{ name: "fixed-uid", runAsUser: 1001, imageUser: 1001 }`. Copy the simulation code and call it.

```js exercise id=scc-pick
// TODO: paste SCCS, score, RANGE, validate, admit from above and call:
// admit({ name: "fixed-uid", runAsUser: 1001, imageUser: 1001 }, ["restricted-v2", "nonroot-v2", "privileged"])
console.log("");
```

```text expect id=scc-pick
fixed-uid: admitted by nonroot-v2 (uid 1001)
```

```js solution id=scc-pick
const V = ["configMap","secret","emptyDir","persistentVolumeClaim","projected","downwardAPI","ephemeral","csi"];
const SCCS = [
  { name: "restricted-v2", priority: 0, privileged: false, runAsUser: "MustRunAsRange", allowedCaps: ["NET_BIND_SERVICE"], hostNetwork: false, volumes: V },
  { name: "nonroot-v2", priority: 0, privileged: false, runAsUser: "MustRunAsNonRoot", allowedCaps: ["NET_BIND_SERVICE"], hostNetwork: false, volumes: V },
  { name: "privileged", priority: 0, privileged: true, runAsUser: "RunAsAny", allowedCaps: ["*"], hostNetwork: true, volumes: ["*"] },
];
const score = s => (s.privileged ? 100 : 0) + ({ MustRunAsRange: 0, MustRunAsNonRoot: 2, RunAsAny: 4 })[s.runAsUser] + (s.hostNetwork ? 10 : 0) + (s.volumes.includes("*") ? 20 : 0);
const RANGE = [1000680000, 1000689999];
function validate(scc, pod) {
  const why = [];
  if (pod.privileged && !scc.privileged) why.push("privileged not allowed");
  let uid = pod.runAsUser;
  if (scc.runAsUser === "MustRunAsRange") {
    if (uid === undefined) uid = RANGE[0];
    else if (uid < RANGE[0] || uid > RANGE[1]) why.push(`runAsUser ${uid} not in range`);
  }
  if (scc.runAsUser === "MustRunAsNonRoot" && uid === 0) why.push("must run as non-root");
  return { ok: why.length === 0, why, uid: uid ?? pod.imageUser };
}
function admit(pod, usable) {
  const c = SCCS.filter(s => usable.includes(s.name)).sort((a, b) => (b.priority - a.priority) || (score(a) - score(b)) || a.name.localeCompare(b.name));
  for (const s of c) { const r = validate(s, pod); if (r.ok) return `${pod.name}: admitted by ${s.name} (uid ${r.uid})`; }
  return `${pod.name}: FORBIDDEN`;
}
console.log(admit({ name: "fixed-uid", runAsUser: 1001, imageUser: 1001 }, ["restricted-v2", "nonroot-v2", "privileged"]));
```

## Interview check

**Q: What is an SCC and how does OpenShift choose one for a pod?**

> A cluster-scoped policy controlling privilege, UIDs/GIDs, capabilities, volumes, host access, SELinux and seccomp.
> Admission takes the SCCs the pod's SA or the user may `use`, sorts by priority, then most restrictive, then name, and
> the first that validates (after applying its defaults) admits the pod and is recorded in `openshift.io/scc`.

**Q: What does restricted-v2 enforce?**

> UID from the project's range, SELinux MCS label from the project, drop all capabilities (only NET_BIND_SERVICE
> addable), no privilege escalation, seccomp runtime/default, no host namespaces or hostPath. It is the default for
> authenticated users since 4.11.

**Q: A developer says "just give it anyuid". Your answer?**

> Fix the image to run as an arbitrary non-root UID with group-0 permissions. If a vendor image truly needs a fixed UID,
> grant anyuid (or nonroot-v2, better) to a dedicated service account only, never `default` or a broad group, and know
> that priority 10 makes every pod of that SA use it.

**Q: How do you see which SCC admitted a pod?**

> The `openshift.io/scc` annotation on the pod. `oc adm policy scc-subject-review -f pod.yaml` tells you which SCC would
> admit a spec for a given user/SA.

**Q: How do SCCs relate to Pod Security Admission?**

> Both run. OpenShift syncs namespace PSA labels to the most privileged SCC the namespace's SAs can use, so PSA warnings
> and enforcement agree with SCCs; SCCs remain the primary control and also mutate pods.
