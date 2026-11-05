---
title: Troubleshooting playbook for OpenShift-specific failures
description: A symptom-to-cause table for SCC denials, route 503s, ImagePullBackOff, quota rejections, build failures and stuck operators, with the commands to confirm each.
minutes: 15
objectives:
  - Map common OpenShift symptoms to their most likely causes
  - Use oc describe, events, oc debug, must-gather and scc-subject-review
  - Triage from the outside in (route -> service -> pod -> node -> platform)
---

## Explain it like I'm 10

This lesson is a quick reference for the most common OpenShift problems: what you see, what usually causes it, and which commands prove it.

Think of a car's warning light guide in the glovebox. Each light has a picture, a likely cause and what to check: oil light, check the oil level; battery light, check the alternator. You do not guess; you follow the guide.

Tiny example: symptom "pod stuck in CreateContainerConfigError" points to a missing Secret or ConfigMap; confirm with "oc describe pod". Symptom "route shows 503" points to no endpoints; confirm with "oc get endpoints". Symptom "forbidden: unable to validate against any SCC" points to the pod asking for root; confirm with "oc get pod -o yaml" and check the securityContext.

Words to know:
- **Symptom**: what you observe, such as a status or error page.
- **ImagePullBackOff**: repeated failure to download an image.
- **CrashLoopBackOff**: a container that keeps crashing and restarting.
- **SCC denial**: a pod rejected by security constraints.
- **Quota rejection**: a pod refused because the project is full.
- **oc describe / oc logs / oc debug / oc adm must-gather**: inspect an object / read logs / open a debug shell / collect diagnostics.

## Symptom table

| Symptom | Where you see it | Most likely OpenShift-specific cause | Confirm with |
|---|---|---|---|
| Deployment 0 pods, no pod objects | ReplicaSet events | **SCC denial** (`unable to validate against any security context constraint`) or **quota** | `oc describe rs`, `oc get events` |
| CrashLoopBackOff, `Permission denied` | pod logs | **Arbitrary UID** cannot write root-owned dirs or bind < 1024 | `oc logs`, `oc debug deploy/x` then `id; ls -ln` |
| `ImagePullBackOff`, `authentication required` | pod events | Cross-project pull from **internal registry** without `system:image-puller` | `oc describe pod`, `oc policy who-can get imagestreams/layers -n src` |
| `ImagePullBackOff`, `manifest unknown` | pod events | Tag missing, wrong namespace, short name without lookupPolicy | `oc get is,istag -n src` |
| "Application is not available" 503 | browser | Route has no ready endpoints: selector, targetPort, readiness | `oc get endpointslices`, `oc describe route` |
| Route timeout | browser | NetworkPolicy blocks router, 30 s router timeout | NetworkPolicies, route annotations |
| Route not admitted | `oc get route` status | Host claimed by another namespace, bad cert | `oc get route -o yaml` |
| Build fails at push | build logs | Builder SA cannot push, registry storage not configured | `oc logs build/x-3`, `oc get co image-registry` |
| Build pod pending | events | Quota (build pods count), no node for its resources | `oc describe pod x-build` |
| Operator install stuck | Subscription/CSV | InstallPlan waiting for Manual approval, OperatorGroup conflict | `oc get sub,ip,csv` |
| Upgrade stuck at N% | ClusterVersion | Degraded ClusterOperator, MCP blocked by PDB drain | `oc get co`, `oc get mcp`, MCD logs |
| Node NotReady after config change | node | Bad MachineConfig | `oc describe mcp`, `oc debug node/x` |

## The debugging toolkit

```bash
oc get events -n team-a --sort-by=.lastTimestamp | tail -20
oc describe pod web-abc
oc logs web-abc --previous                   # logs of the crashed container
oc debug deploy/web                          # same pod spec, shell instead of the command (same SCC/UID!)
oc debug deploy/web --as-root                # needs anyuid/privileged rights; proves "works as root" theory
oc rsh deploy/web
oc adm policy scc-subject-review -f deploy.yaml      # which SCC would admit this for the current user
oc adm policy scc-review -z default -f deploy.yaml   # ... for a service account
oc get pod web-abc -o jsonpath='{.metadata.annotations.openshift\.io/scc}'
oc adm top pods -n team-a
oc adm must-gather                           # bundle for Red Hat support; also: oc adm inspect ns/team-a
oc adm node-logs worker-1 -u kubelet
```

`oc debug deploy/web` is the fastest way to prove a UID problem: it runs with the same SCC, so `id` shows the random
UID and `touch /app/x` reproduces the failure.

## Simulation: a triage engine

```js run
const rules = [
  { test: e => /unable to validate against any security context constraint/.test(e), cause: "SCC denial", fix: "remove runAsUser:0/privileged/hostPath from spec, or fix the image; grant a narrow SCC to a dedicated SA only if unavoidable" },
  { test: e => /exceeded quota/.test(e), cause: "ResourceQuota", fix: "lower requests, raise quota, or reduce maxSurge" },
  { test: e => /must specify (limits|requests)/.test(e), cause: "Quota requires requests/limits", fix: "add resources or a LimitRange default" },
  { test: e => /ImagePullBackOff|ErrImagePull/.test(e) && /authentication required|unauthorized/.test(e), cause: "registry auth", fix: "grant system:image-puller or add a pull secret" },
  { test: e => /manifest unknown|not found/.test(e) && /image/i.test(e), cause: "image/tag missing", fix: "check ImageStream tags and namespace" },
  { test: e => /Permission denied|EACCES/.test(e), cause: "arbitrary UID file permissions", fix: "chgrp -R 0 && chmod -R g=u in the Dockerfile; port >= 1024" },
  { test: e => /Application is not available/.test(e), cause: "route has no ready endpoints", fix: "check selector, targetPort, readiness" },
];
function triage(evt) {
  const r = rules.find(r => r.test(evt));
  return r ? `${r.cause}: ${r.fix}` : "unknown: describe the object and read events";
}
[
  'Error creating: pods "web-1" is forbidden: unable to validate against any security context constraint: [...]',
  "Failed to pull image ...: authentication required; Error: ImagePullBackOff",
  "Error: EACCES: permission denied, mkdir '/app/.next/cache'",
  'pods "web-2" is forbidden: exceeded quota: compute, requested: requests.cpu=500m',
  "Back-off restarting failed container",
].forEach(e => console.log(triage(e)));
```

Rule order matters: specific patterns first. Real incidents often have two causes at once; fix the first one the
events show, then re-check.

## Exercise: outside-in order

Sort these checks into the outside-in triage order for a user-facing outage (DNS first, platform last) and print them
joined by ` > `. Order: `dns`, `route`, `service`, `endpoints`, `pod`, `node`, `clusteroperator`.

```js exercise id=triage-order
const checks = ["pod", "clusteroperator", "route", "endpoints", "dns", "node", "service"];
const order = ["dns", "route", "service", "endpoints", "pod", "node", "clusteroperator"];
// TODO: sort checks by their index in order and print joined by " > "
```

```text expect id=triage-order
dns > route > service > endpoints > pod > node > clusteroperator
```

```js solution id=triage-order
const checks = ["pod", "clusteroperator", "route", "endpoints", "dns", "node", "service"];
const order = ["dns", "route", "service", "endpoints", "pod", "node", "clusteroperator"];
console.log([...checks].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(" > "));
```

## Interview check

**Q: A Deployment has 0 pods and no pods are created. First command?**

> `oc describe rs` (or `oc get events`) for the newest ReplicaSet: pod creation errors like SCC denials or quota
> rejections are reported there, not on the Deployment.

**Q: How do you prove an app fails because of the random UID?**

> `oc debug deploy/x` gives a shell with the same SCC and UID; run `id`, `ls -ln` and try the write. If it works with
> `--as-root` but not without, it is an image permission problem: fix the Dockerfile.

**Q: What is must-gather and when do you use it?**

> `oc adm must-gather` collects cluster operator resources, logs and node data into a tarball, used for Red Hat support
> cases or post-incident analysis; operators ship their own must-gather images (for example for Logging or ODF).

**Q: The cluster upgrade is stuck. Where do you look?**

> `oc get clusterversion` message, then `oc get co` for Degraded/Progressing operators, then `oc get mcp` and the
> machine-config-daemon logs for nodes that cannot drain, typically due to PodDisruptionBudgets.

**Q: How would you investigate ImagePullBackOff from the internal registry?**

> Read the event message: `authentication required` means RBAC (grant system:image-puller to the pulling namespace's
> SAs); `manifest unknown` means a missing tag; also check the image reference uses the internal service hostname and
> the registry operator is healthy.
