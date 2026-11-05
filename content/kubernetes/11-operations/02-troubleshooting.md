---
title: Troubleshooting with kubectl
description: A systematic triage flow and the exact signals for CrashLoopBackOff, ImagePullBackOff, Pending, OOMKilled, readiness failures, stuck rollouts and Service connectivity, using describe, logs, events, exec, debug and port-forward.
minutes: 18
objectives:
  - Follow a repeatable triage order from status to events to logs to the inside of the container
  - Diagnose the common failure states from their exact symptoms
  - Use kubectl debug, exec and port-forward safely
  - Encode the triage as a JS decision function
---

## Explain it like I'm 10

Troubleshooting is finding out why something in the cluster is not working. This lesson gives a step-by-step order to check things and explains the common error states and what each one means.

Think of a doctor's checklist. Look at the patient (get), read their chart (describe), listen to what they say (logs), check what happened recently (events), and only then do tests up close (exec, debug). Each common illness has typical signs.

Tiny example: a Pod shows CrashLoopBackOff. "kubectl logs --previous" shows "cannot connect to DB_HOST". The ConfigMap has a typo. Another Pod is Pending; describe shows "Insufficient memory". Another shows ImagePullBackOff; the image tag does not exist. A Service does not answer; "kubectl get endpoints" is empty because the labels do not match.

Words to know:
- **kubectl describe / logs / events**: details / container output / recent happenings.
- **exec / debug / port-forward**: run a command inside / attach a debug container / tunnel a port to your laptop.
- **CrashLoopBackOff**: crashing repeatedly.
- **ImagePullBackOff**: cannot download the image.
- **Pending**: not yet scheduled to a node.
- **OOMKilled**: killed for using too much memory.
- **Stuck rollout**: a Deployment not making progress.

## The toolkit

```bash
kubectl get pods -n shop -o wide                        # STATUS, RESTARTS, NODE, IP
kubectl describe pod <pod> -n shop                      # state, lastState (reason, exit code), events
kubectl get events -n shop --sort-by=.lastTimestamp     # or: kubectl events -n shop --for pod/<pod>
kubectl logs <pod> -c <container> --previous            # the crashed instance
kubectl exec -it <pod> -c web -- sh                     # if the image has a shell
kubectl debug -it <pod> --image=busybox:1.36 --target=web   # ephemeral container (GA 1.25) sharing the process namespace
kubectl debug node/<node> -it --image=busybox:1.36      # a shell on the node (host fs at /host)
kubectl port-forward svc/api 8080:80 -n shop            # test bypassing Ingress
kubectl get pod <pod> -o jsonpath='{.status.containerStatuses[*].lastState}'
kubectl top pod -n shop --containers
```

## Triage order

```text
1. kubectl get        -> which state? (Pending / ContainerCreating / CrashLoopBackOff / Running 0/1 / ImagePullBackOff)
2. kubectl describe   -> Events + Last State (reason, exit code)
3. kubectl logs --previous
4. inside: exec / debug / port-forward
5. one level up: ReplicaSet events (quota/admission), Deployment conditions, node conditions
```

## The states

**Pending** (not scheduled): the `FailedScheduling` event says why: insufficient CPU or memory *requests*, an
untolerated taint, affinity or nodeSelector mismatch, an unbound PVC or volume zone conflict, or the namespace quota.
If CA is installed, look for `NotTriggerScaleUp`.

**ContainerCreating for a long time:** volume attach or mount failures (`FailedMount`, `FailedAttachVolume`: an RWO
disk still attached elsewhere), a missing ConfigMap or Secret referenced as a volume, CNI failures
(`FailedCreatePodSandBox`).

**ImagePullBackOff / ErrImagePull:** wrong name or tag, a private registry with a missing or wrong
`imagePullSecrets`, registry rate limits (Docker Hub), architecture mismatch (an arm64-only image on amd64:
`no match for platform`), or network or proxy to the registry. The back-off grows to 5 minutes, like crash back-off.

**CrashLoopBackOff:** the container starts and exits. Check `lastState.terminated`:

| Exit / reason | Likely cause |
|---|---|
| 1 + stack trace in `--previous` logs | App error: bad config, missing env, can't reach DB at startup |
| 137 + `OOMKilled` | Memory limit too low or a leak (JVM non-heap, Node heap) |
| 137 without OOMKilled | Liveness probe killed it (see events `Liveness probe failed`) or ignored SIGTERM |
| 127 / 126 | Bad `command`/`args`, missing binary, `exec format error` = wrong architecture |
| 0 | The process finished. A web server whose main returns, or a script in a Deployment |
| `CreateContainerConfigError` (not a crash) | Referenced Secret, ConfigMap or key does not exist |

**Running but 0/1 Ready:** the readiness probe fails (wrong port or path, app bound to `127.0.0.1`, a dependency
check failing, timeout too short). The Pod is excluded from endpoints. A Deployment rollout stalls here.

**Service unreachable:** `kubectl get endpointslices -l kubernetes.io/service-name=api` empty means a selector or
readiness problem. Then DNS (`nslookup api.shop` from a debug Pod), then a NetworkPolicy, then `targetPort`.
Test from inside: `kubectl run tmp --rm -it --image=curlimages/curl:8.10.1 -- curl -sv http://api.shop/healthz`.

**Evicted:** the node was under pressure (`The node was low on resource: memory` or ephemeral-storage). Often
BestEffort or Burstable Pods above their requests, or logs or emptyDir filling the disk.

**Stuck Terminating:** a finalizer, or the node is gone. `kubectl delete pod --grace-period=0 --force` is a last
resort for StatefulSets, because it risks two instances.

## Simulation: triage function

```js run
function triage(p) {
  if (p.phase === "Pending" && !p.node) return `unscheduled: read FailedScheduling -> ${p.events.find(e => e.reason === "FailedScheduling")?.message}`;
  const c = p.container;
  if (c.waiting === "ImagePullBackOff" || c.waiting === "ErrImagePull") return "image pull: check name/tag, imagePullSecrets, registry reachability, platform";
  if (c.waiting === "CreateContainerConfigError") return "missing ConfigMap/Secret or key referenced by env";
  if (c.waiting === "CrashLoopBackOff") {
    const t = c.lastTerminated;
    if (t.reason === "OOMKilled") return "OOMKilled: raise memory limit or fix heap sizing (MaxRAMPercentage / max-old-space-size)";
    if (t.exitCode === 137) return "SIGKILL without OOM: liveness failures or ignored SIGTERM; check events";
    if (t.exitCode === 127 || t.exitCode === 126) return "bad command/entrypoint or wrong architecture";
    return "app crash: kubectl logs --previous";
  }
  if (c.running && !c.ready) return "readiness failing: check probe path/port, bind address, dependencies";
  return "looks healthy: check Service endpoints, DNS, NetworkPolicy";
}
const cases = [
  { phase: "Pending", node: null, events: [{ reason: "FailedScheduling", message: "0/5 nodes are available: 5 Insufficient memory." }], container: {} },
  { phase: "Running", node: "n1", container: { waiting: "CrashLoopBackOff", lastTerminated: { exitCode: 137, reason: "OOMKilled" } } },
  { phase: "Running", node: "n1", container: { waiting: "CrashLoopBackOff", lastTerminated: { exitCode: 1, reason: "Error" } } },
  { phase: "Pending", node: "n2", container: { waiting: "ImagePullBackOff" } },
  { phase: "Running", node: "n1", container: { running: true, ready: false } },
];
cases.forEach((c, i) => console.log(`${i + 1}. ${triage(c)}`));
```

## Exercise: read the describe output

Parse a (simplified) `kubectl describe pod` text: extract `Last State` reason and exit code, the restart count, and
the last event's reason. Print a one-line diagnosis: `"<reason> exit=<code> restarts=<n> lastEvent=<reason>"`.

```js exercise id=describe-parse
const describe = `
Name:         api-6f9c7b8d5-k2x8p
Namespace:    shop
Containers:
  api:
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Ready:          False
    Restart Count:  6
Events:
  Type     Reason     Age                 From     Message
  ----     ------     ----                ----     -------
  Normal   Pulled     3m (x7 over 12m)    kubelet  Container image "api:2.3.0" already present on machine
  Warning  BackOff    1m (x25 over 11m)   kubelet  Back-off restarting failed container api in pod api-6f9c7b8d5-k2x8p
`;
function diagnose(text) {
  // TODO: use regexes on the text
  return "";
}
console.log(diagnose(describe));
```

```text expect id=describe-parse
OOMKilled exit=137 restarts=6 lastEvent=BackOff
```

```js solution id=describe-parse
const describe = `
Name:         api-6f9c7b8d5-k2x8p
Namespace:    shop
Containers:
  api:
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Ready:          False
    Restart Count:  6
Events:
  Type     Reason     Age                 From     Message
  ----     ------     ----                ----     -------
  Normal   Pulled     3m (x7 over 12m)    kubelet  Container image "api:2.3.0" already present on machine
  Warning  BackOff    1m (x25 over 11m)   kubelet  Back-off restarting failed container api in pod api-6f9c7b8d5-k2x8p
`;
function diagnose(text) {
  const last = text.match(/Last State:\s+Terminated\s+Reason:\s+(\S+)\s+Exit Code:\s+(\d+)/);
  const restarts = text.match(/Restart Count:\s+(\d+)/)[1];
  const events = text.split("Events:")[1].trim().split("\n").slice(2);
  const lastEvent = events.at(-1).trim().split(/\s+/)[1];
  return `${last[1]} exit=${last[2]} restarts=${restarts} lastEvent=${lastEvent}`;
}
console.log(diagnose(describe));
```

## Interview check

**Q: Walk me through debugging a CrashLoopBackOff.**
> `kubectl describe pod` gives me Last State: the reason and exit code, and the events. Then `kubectl logs --previous` for the crashed instance. 137 with OOMKilled means memory. 137 without it means a liveness kill or ignored SIGTERM. 1 means an app error in the logs. 127 means a bad command. `CreateContainerConfigError` means a missing Secret or ConfigMap. Then I fix config or limits, and check whether a recent rollout introduced it (`rollout history`, `undo`).

**Q: ImagePullBackOff: list causes in order of likelihood.**
> A typo or nonexistent tag. A private registry without or with a wrong `imagePullSecrets` (or ServiceAccount pull secret). Rate limiting (Docker Hub). Wrong platform or architecture. Network, proxy or DNS to the registry from nodes. `describe` shows the registry's exact error.

**Q: A Pod is Pending with "Insufficient cpu" but nodes are mostly idle. Why?**
> Scheduling uses requests, not usage. The sum of existing requests plus this one exceeds allocatable. Lower over-inflated requests (VPA recommendations), add nodes, or check whether a LimitRange default is unexpectedly large.

**Q: How do you debug a distroless container with no shell?**
> `kubectl debug -it pod --image=busybox --target=app` adds an ephemeral container that shares the target's process namespace, so I can see its processes and `/proc/<pid>/root` filesystem. Or `kubectl debug pod --copy-to=dbg --share-processes` for a modified copy.

**Q: Users get 502s from the Ingress, but Pods are Running. Steps?**
> Check the Pods are Ready and in EndpointSlices. `port-forward` to the Service and to a Pod, to bypass the Ingress. Check `targetPort` and the app's bind address. Check the Gateway or Ingress controller logs for upstream errors. Then look at timing: 502s only during deploys point to missing preStop or graceful shutdown (next lesson).
