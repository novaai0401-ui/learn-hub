---
title: Pod Security Standards, admission and securityContext
description: Privileged, baseline and restricted levels, the Pod Security Admission namespace labels (PSP removed in 1.25), securityContext fields that matter, OpenShift SCCs, and a restricted-profile checker.
minutes: 15
objectives:
  - Name the three Pod Security Standards and what restricted requires
  - Enforce them with Pod Security Admission labels in enforce, audit and warn modes
  - Write a hardened securityContext for a Node or Java container
  - Know when to reach for Kyverno, Gatekeeper or ValidatingAdmissionPolicy
---

## Explain it like I'm 10

Pod security decides what a container is allowed to do on its node. Kubernetes defines three levels of strictness, and the namespace labels choose which level is enforced. Each Pod's securityContext sets the exact settings.

Think of three types of playground rules. Privileged: anything goes, for the caretaker only. Baseline: no climbing on the roof. Restricted: also no running and must wear a helmet. Each play area has a sign saying which rules apply, and a guard checks every child at the gate.

Tiny example: namespace label "pod-security.kubernetes.io/enforce: restricted". A Pod that runs as root, or does not drop all capabilities, or allows privilege escalation, is rejected. Passing settings: runAsNonRoot true, allowPrivilegeEscalation false, capabilities drop ALL, seccompProfile RuntimeDefault. OpenShift uses SCCs for a similar job.

Words to know:
- **Pod Security Standards**: the Privileged, Baseline and Restricted levels.
- **Pod Security Admission (PSA)**: the built-in checker, configured with namespace labels.
- **enforce / audit / warn**: reject / log / show a warning.
- **securityContext**: per-Pod or per-container security settings.
- **runAsNonRoot**: refuse to run as user 0.
- **Capabilities**: fine-grained root powers that can be dropped.
- **seccomp**: a filter limiting which system calls a container can make.
- **PSP**: PodSecurityPolicy, the older mechanism removed in 1.25.

## Pod Security Standards

| Level | Intent | Examples of what it forbids |
|---|---|---|
| **privileged** | Unrestricted | nothing |
| **baseline** | Block known privilege escalations | `privileged: true`, hostNetwork/hostPID/hostIPC, hostPath, hostPorts, adding dangerous capabilities |
| **restricted** | Current hardening best practice | Everything in baseline, plus: must set `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, drop `ALL` capabilities (only `NET_BIND_SERVICE` may be added), `seccompProfile` `RuntimeDefault` or `Localhost`, and restricted volume types |

**PodSecurityPolicy was removed in 1.25.** Its replacement is the built-in **Pod Security Admission** (GA 1.25),
configured per namespace with labels:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: shop
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/enforce-version: v1.33
    pod-security.kubernetes.io/warn: restricted
    pod-security.kubernetes.io/audit: restricted
```

`enforce` rejects Pods. `warn` returns warnings to kubectl. `audit` writes audit log annotations. It checks Pods,
including those created by controllers. For a Deployment, the violation shows as warnings on apply, and the
**ReplicaSet** fails to create Pods.

## securityContext

```yaml
spec:
  securityContext:                  # pod level
    runAsNonRoot: true
    runAsUser: 10001
    fsGroup: 10001                  # group ownership of mounted volumes
    seccompProfile: { type: RuntimeDefault }
  automountServiceAccountToken: false
  containers:
    - name: web
      image: registry.example.com/web:1.4.2
      securityContext:              # container level overrides pod level
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities: { drop: ["ALL"] }
      volumeMounts:
        - { name: tmp, mountPath: /tmp }
        - { name: next-cache, mountPath: /app/.next/cache }   # Next.js writes here
  volumes:
    - { name: tmp, emptyDir: {} }
    - { name: next-cache, emptyDir: {} }
```

* `runAsNonRoot` makes kubelet refuse to start an image whose user is root (UID 0), or whose user is non-numeric when
  no `runAsUser` is set. Build images with `USER 10001`.
* `readOnlyRootFilesystem` needs writable `emptyDir` mounts for `/tmp`, caches and Spring Boot's Tomcat work dir.
* **OpenShift** enforces **SecurityContextConstraints**: the default `restricted-v2` SCC assigns a **random UID** from
  the namespace's range and GID 0. Images must not assume a fixed UID: make writable directories group-writable by
  GID 0 (`chgrp -R 0 /app && chmod -R g=u /app`). SCC selection and arbitrary UIDs are covered in depth in the
  OpenShift track: [SCC admission](/learn/openshift/05-security/01-scc-admission).

## Beyond PSA

PSA is coarse: three levels per namespace. For custom rules ("images must come from our registry", "every Deployment
needs resource requests", "no `latest` tag"), use:

* **ValidatingAdmissionPolicy** (GA 1.30): CEL expressions in-process, no webhook to run.
* **Kyverno** or **OPA Gatekeeper**: policy engines via webhooks, with mutation, generation and reporting.
* Supply chain: image signing (cosign or Sigstore) with verification at admission.

## Simulation: restricted-profile check

**Simplification:** a subset of the restricted checks.

```js run
function restrictedViolations(pod) {
  const v = [];
  const psc = pod.securityContext ?? {};
  if (pod.hostNetwork) v.push("hostNetwork=true");
  for (const c of pod.containers) {
    const sc = c.securityContext ?? {};
    if (sc.privileged) v.push(`${c.name}: privileged`);
    if (sc.allowPrivilegeEscalation !== false) v.push(`${c.name}: allowPrivilegeEscalation != false`);
    if (!(sc.capabilities?.drop ?? []).includes("ALL")) v.push(`${c.name}: must drop ALL capabilities`);
    const add = (sc.capabilities?.add ?? []).filter(x => x !== "NET_BIND_SERVICE");
    if (add.length) v.push(`${c.name}: adds ${add.join(",")}`);
    if ((sc.runAsNonRoot ?? psc.runAsNonRoot) !== true) v.push(`${c.name}: runAsNonRoot != true`);
    const sec = sc.seccompProfile?.type ?? psc.seccompProfile?.type;
    if (!["RuntimeDefault", "Localhost"].includes(sec)) v.push(`${c.name}: seccompProfile not set`);
  }
  return v.length ? v : ["compliant"];
}
console.log(restrictedViolations({
  containers: [{ name: "web", securityContext: { capabilities: { add: ["NET_ADMIN"] } } }],
}));
```

## Exercise: fix the Pod

Edit `pod` so the checker (copied below) prints `["compliant"]`. Keep the container's name and image. Use pod-level
fields where you can.

```js exercise id=psa-fix
function restrictedViolations(pod) {
  const v = []; const psc = pod.securityContext ?? {};
  if (pod.hostNetwork) v.push("hostNetwork=true");
  for (const c of pod.containers) {
    const sc = c.securityContext ?? {};
    if (sc.privileged) v.push(`${c.name}: privileged`);
    if (sc.allowPrivilegeEscalation !== false) v.push(`${c.name}: allowPrivilegeEscalation != false`);
    if (!(sc.capabilities?.drop ?? []).includes("ALL")) v.push(`${c.name}: must drop ALL capabilities`);
    const add = (sc.capabilities?.add ?? []).filter(x => x !== "NET_BIND_SERVICE");
    if (add.length) v.push(`${c.name}: adds ${add.join(",")}`);
    if ((sc.runAsNonRoot ?? psc.runAsNonRoot) !== true) v.push(`${c.name}: runAsNonRoot != true`);
    const sec = sc.seccompProfile?.type ?? psc.seccompProfile?.type;
    if (!["RuntimeDefault", "Localhost"].includes(sec)) v.push(`${c.name}: seccompProfile not set`);
  }
  return v.length ? v : ["compliant"];
}
const pod = {
  hostNetwork: true,
  containers: [{ name: "api", image: "api:2.3.0", securityContext: { privileged: true } }],
};
console.log(restrictedViolations(pod));
```

```text expect id=psa-fix
[
  "compliant"
]
```

```js solution id=psa-fix
function restrictedViolations(pod) {
  const v = []; const psc = pod.securityContext ?? {};
  if (pod.hostNetwork) v.push("hostNetwork=true");
  for (const c of pod.containers) {
    const sc = c.securityContext ?? {};
    if (sc.privileged) v.push(`${c.name}: privileged`);
    if (sc.allowPrivilegeEscalation !== false) v.push(`${c.name}: allowPrivilegeEscalation != false`);
    if (!(sc.capabilities?.drop ?? []).includes("ALL")) v.push(`${c.name}: must drop ALL capabilities`);
    const add = (sc.capabilities?.add ?? []).filter(x => x !== "NET_BIND_SERVICE");
    if (add.length) v.push(`${c.name}: adds ${add.join(",")}`);
    if ((sc.runAsNonRoot ?? psc.runAsNonRoot) !== true) v.push(`${c.name}: runAsNonRoot != true`);
    const sec = sc.seccompProfile?.type ?? psc.seccompProfile?.type;
    if (!["RuntimeDefault", "Localhost"].includes(sec)) v.push(`${c.name}: seccompProfile not set`);
  }
  return v.length ? v : ["compliant"];
}
const pod = {
  securityContext: { runAsNonRoot: true, runAsUser: 10001, seccompProfile: { type: "RuntimeDefault" } },
  containers: [{ name: "api", image: "api:2.3.0", securityContext: {
    allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] } } }],
};
console.log(restrictedViolations(pod));
```

## Interview check

**Q: What replaced PodSecurityPolicy?**
> Pod Security Admission, built in and GA in 1.25, the release where PSP was removed. It enforces the privileged, baseline and restricted standards per namespace through labels, in enforce, audit and warn modes. Use Kyverno, Gatekeeper or ValidatingAdmissionPolicy for custom rules.

**Q: What does the restricted profile require of a container?**
> Non-root, no privilege escalation, drop ALL capabilities (only `NET_BIND_SERVICE` may be added back), a RuntimeDefault or Localhost seccomp profile, no host namespaces or hostPath, and only safe volume types.

**Q: My image runs fine in Docker but fails on OpenShift with permission denied. Why?**
> OpenShift's restricted SCC runs it as a random non-root UID with GID 0. Files owned by a specific user, or by root with 755, are not writable. Make app directories owned by group 0 and group-writable, and do not hardcode a UID.

**Q: Why `readOnlyRootFilesystem`, and what breaks?**
> It stops attackers and buggy code from modifying binaries or dropping tools. Apps that write to `/tmp`, caches (`.next/cache`) or Tomcat work dirs break, so mount `emptyDir` volumes there.

**Q: How would you enforce "images only from our registry"?**
> A ValidatingAdmissionPolicy with a CEL rule on `spec.containers[*].image`, or a Kyverno or Gatekeeper policy, ideally with signature verification (cosign) so the image is not just from the registry but built by your pipeline.
