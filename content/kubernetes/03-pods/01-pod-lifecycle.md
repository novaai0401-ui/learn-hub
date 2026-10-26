---
title: Pod lifecycle and restart policy
description: Pod phases vs container states, restartPolicy, CrashLoopBackOff exponential back-off, termination sequence and exit codes.
minutes: 13
objectives:
  - Distinguish Pod phase, Pod conditions and container states
  - Explain restartPolicy and the CrashLoopBackOff back-off schedule
  - Describe the termination sequence (SIGTERM, grace period, SIGKILL)
  - Read exit codes 0, 1, 137, 143
---

## Why Pods and not containers

A **Pod** is the smallest schedulable unit: one or more containers that share a network namespace, IP and volumes,
and are always co-scheduled on the same node. Pods are **ephemeral and replaceable**. They are never "moved", only
deleted and recreated with a new IP and name. That is why you almost never create bare Pods. A controller owns them.

```yaml
apiVersion: v1
kind: Pod
metadata: { name: web, labels: { app: web } }
spec:
  restartPolicy: Always          # Always (default) | OnFailure | Never
  containers:
    - name: web
      image: registry.example.com/web:1.4.2
      ports: [{ containerPort: 3000 }]
```

## Phases, conditions, states

| Level | Values |
|---|---|
| **Pod phase** | `Pending` (accepted, not all containers running: scheduling, image pull), `Running`, `Succeeded`, `Failed`, `Unknown` (node lost contact) |
| **Pod conditions** | `PodScheduled`, `PodReadyToStartContainers` (1.29+ beta), `Initialized`, `ContainersReady`, `Ready` |
| **Container state** | `Waiting` (with reason: `ContainerCreating`, `ImagePullBackOff`, `CrashLoopBackOff`), `Running`, `Terminated` (with reason and exit code) |

`kubectl get pods` STATUS shows a *summary*. `CrashLoopBackOff` is not a phase. It is the reason a container is
`Waiting`, and the Pod phase is still `Running`.

## Restart policy and back-off

kubelet restarts containers **in place**, on the same node in the same Pod, according to `restartPolicy`. Restarts
are delayed by an exponential back-off: **10s, 20s, 40s ... capped at 5 minutes**, reset after the container has run
successfully for 10 minutes. Two newer kubelet knobs exist: `KubeletCrashLoopBackOffMax` (alpha 1.32, beta 1.35)
lets a node admin lower the 5-minute cap through `crashLoopBackOff.maxContainerRestartPeriod` in the kubelet config,
and `ReduceDefaultCrashLoopBackoffDecay` (alpha, off by default) shortens the whole curve. Unless your platform team
changed the kubelet config, the defaults above are what you will see.

```js run
function backoffSchedule(restarts) {
  const out = [];
  let delay = 10;
  for (let i = 1; i <= restarts; i++) { out.push(`restart ${i}: wait ${delay}s`); delay = Math.min(delay * 2, 300); }
  return out;
}
backoffSchedule(7).forEach(l => console.log(l));
```

## Termination sequence

When a Pod is deleted (rollout, scale-down, eviction, drain):

```text
1. Pod marked Terminating (deletionTimestamp set); EndpointSlice controller removes it from Services (async!)
2. preStop hook runs (if defined)                        } both count against
3. SIGTERM sent to PID 1 of each container               } terminationGracePeriodSeconds (default 30)
4. after the grace period: SIGKILL
```

The endpoint removal and the SIGTERM happen **in parallel**, so a Pod can still receive traffic after SIGTERM. Module
11 shows the `preStop: sleep` fix.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Clean exit (with `restartPolicy: Always` it is still restarted, so a web server that exits 0 crash-loops) |
| 1 | App error |
| 126/127 | Command not executable / not found (bad `command`/entrypoint) |
| 137 | 128+9 = SIGKILL. **OOMKilled** (reason says so) or killed after the grace period |
| 143 | 128+15 = SIGTERM, the normal graceful stop |

## Exercise: should kubelet restart?

Implement `shouldRestart(policy, exitCode)` per the real rules: `Always` always restarts, `OnFailure` restarts only
on non-zero, and `Never` never restarts. Then compute the resulting Pod phase for a single-container Pod that will not
be restarted (`Succeeded` if 0, else `Failed`).

```js exercise id=restart-policy
function shouldRestart(policy, exitCode) { /* TODO */ return false; }
function finalPhase(exitCode) { /* TODO */ return "?"; }
for (const policy of ["Always", "OnFailure", "Never"])
  for (const code of [0, 137])
    console.log(policy, code, shouldRestart(policy, code) ? "restart" : finalPhase(code));
```

```text expect id=restart-policy
Always 0 restart
Always 137 restart
OnFailure 0 Succeeded
OnFailure 137 restart
Never 0 Succeeded
Never 137 Failed
```

```js solution id=restart-policy
function shouldRestart(policy, exitCode) {
  return policy === "Always" || (policy === "OnFailure" && exitCode !== 0);
}
function finalPhase(exitCode) { return exitCode === 0 ? "Succeeded" : "Failed"; }
for (const policy of ["Always", "OnFailure", "Never"])
  for (const code of [0, 137])
    console.log(policy, code, shouldRestart(policy, code) ? "restart" : finalPhase(code));
```

## Interview check

**Q: Is CrashLoopBackOff a Pod phase?**
> No. It is a container `Waiting` reason. The Pod phase is usually still `Running`. It means the container keeps exiting and kubelet is waiting out the back-off before the next restart.

**Q: What is the back-off schedule?**
> 10s, doubling each time, capped at 5 minutes. It resets after 10 minutes of successful running.

**Q: Exit code 137: what are the two common causes?**
> The kernel OOM killer, where `lastState.terminated.reason: OOMKilled` because the memory limit was hit, or a SIGKILL after the grace period because the app ignored SIGTERM.

**Q: Does a Pod move to another node when the node fails?**
> No. Pods are never moved. After the node is unreachable, its Pods are evicted (by default after about 5 minutes, through the `not-ready`/`unreachable` taints with `tolerationSeconds: 300`), and the owning controller creates new Pods that get scheduled elsewhere.

**Q: Why does my Job Pod say `restartPolicy: Always` is invalid?**
> Jobs only allow `OnFailure` or `Never`, because a completed Job Pod must be able to finish. Deployments only allow `Always`.
