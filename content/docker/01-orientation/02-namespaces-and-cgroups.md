---
title: Namespaces and cgroups
description: The two kernel features that turn a process into a container, what each namespace hides, and what cgroups v2 enforces.
minutes: 14
objectives:
  - List the Linux namespaces and what each isolates
  - Explain cgroups v2 controllers for memory, CPU and pids
  - Predict what a containerised process sees for PIDs and hostnames
---

## Explain it like I'm 10

Two Linux features make a normal program into a container. Namespaces control what it can see. Control groups, called cgroups, control how much it can use.

Think of a child in a play tent in the living room. The tent walls stop them seeing the rest of the room (namespaces): inside, they think the tent is the whole house. A parent rule says "only 3 biscuits and 20 minutes of tablet" (cgroups): they can do what they like inside, but only within those limits.

Tiny example: inside a container, the app sees itself as process 1 and only its own files, even though the host is running hundreds of processes. With a CPU limit of half a core, the app gets 50 ms of CPU time in every 100 ms window. If it wants more, it is paused until the next window: that is throttling.

**Words to know**
- **Namespace**: a kernel feature giving a process its own view of something, like process ids, network or files.
- **PID namespace**: the process sees its own numbering, starting at 1.
- **Mount / network namespace**: its own file tree, and its own network interfaces.
- **cgroup**: a kernel feature limiting and measuring resources.
- **cgroups v2**: the newer, unified version of cgroups.
- **CFS quota**: CPU time allowed per period.
- **Throttling**: pausing a process that used up its CPU quota.

## Namespaces: what the process can see

| Namespace | Isolates | Effect in a container |
|---|---|---|
| `pid` | Process IDs | Your entrypoint is **PID 1**; host processes are invisible |
| `net` | Interfaces, routes, iptables, ports | Own `eth0`, own `localhost`, own port space |
| `mnt` | Mount table | Root is the image's overlay filesystem |
| `uts` | Hostname, domain name | `hostname` returns the container ID or `--hostname` |
| `ipc` | SysV IPC, POSIX message queues | Shared memory not visible across containers |
| `user` | UID/GID mappings | UID 0 inside can map to an unprivileged UID outside (rootless, `userns-remap`) |
| `cgroup` | View of the cgroup tree | Container sees its own cgroup as the root |
| `time` (5.6+) | Monotonic/boot clocks | Rarely used by Docker |

Docker does **not** enable a user namespace by default: root in the container is UID 0 on the host, restricted
only by capabilities, seccomp and AppArmor/SELinux. That is the core argument for running as non-root (module 09).

Namespaces can be **shared**: `--network container:web` joins another container's net namespace (this is exactly
how a Kubernetes Pod works: containers share the net namespace of a "pause" container). `--pid host` shows host processes.

```bash
docker run --rm alpine:3.20 sh -c 'echo pid=$$; hostname; ls /proc | grep -E "^[0-9]+$"'
```

Sample output:

```text
pid=1
4c1e0b9d2a77
1
7
```

## cgroups: what the process can use

cgroups (control groups) account and limit resources for a group of processes. Modern distros and Docker 20.10+
support **cgroups v2** (unified hierarchy); `docker info` shows `Cgroup Version: 2`.

| Flag | cgroup v2 file | Behaviour at the limit |
|---|---|---|
| `--memory=512m` | `memory.max` | Kernel reclaims, then the OOM killer kills a process in the group (exit 137) |
| `--cpus=1.5` | `cpu.max` = `150000 100000` | Throttled: 150 ms of CPU per 100 ms period, never killed |
| `--cpu-shares` | `cpu.weight` | Relative weight, only matters under contention |
| `--pids-limit=200` | `pids.max` | `fork` fails with EAGAIN (stops fork bombs) |

Memory is **incompressible** (you get killed), CPU is **compressible** (you get slow). Remember that pairing.

```bash
docker run --rm --memory=256m --cpus=0.5 alpine:3.20 cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpu.max
```

Sample output:

```text
268435456
50000 100000
```

## Simulation: CFS quota throttling

`cpu.max` gives a quota per period. A request-handling burst that needs more CPU than the quota within one
period is paused until the next period starts. This model shows why a `--cpus=0.5` container shows latency spikes
even when average CPU looks low.

```js run
// Simplified CFS bandwidth model: single runnable thread, quota refilled each period.
function runWithQuota(workMs, quotaMs, periodMs) {
  let t = 0, done = 0, throttledPeriods = 0;
  while (done < workMs) {
    const run = Math.min(quotaMs, workMs - done);
    done += run;
    if (done < workMs) { throttledPeriods++; t += periodMs; } else { t += run; }
  }
  return { wallMs: t, throttledPeriods };
}
console.log("--cpus=2   ", runWithQuota(120, 200, 100));  // multi-thread quota; single thread uses <=100 per period
console.log("--cpus=0.5 ", runWithQuota(120, 50, 100));
console.log("--cpus=0.25", runWithQuota(120, 25, 100));
```

A 120 ms burst becomes a 420 ms response at `--cpus=0.25`. On Kubernetes this is the "CPU limits cause throttling"
debate; many teams set CPU requests but no CPU limit for latency-sensitive Node services.

## Exercise: OOM or not?

A container has `memory.max` of 512 MB. Given a list of allocation snapshots (MB, total resident in the cgroup),
print the index of the first snapshot that exceeds the limit and would trigger the OOM killer, or `-1`.
Simplification: no swap and no reclaimable page cache.

```js exercise id=oom-first
const limitMb = 512;
const snapshots = [120, 300, 480, 505, 530, 400];
// TODO: first index where usage > limitMb
console.log(-1);
```

```text expect id=oom-first
4
```

```js solution id=oom-first
const limitMb = 512;
const snapshots = [120, 300, 480, 505, 530, 400];
console.log(snapshots.findIndex((m) => m > limitMb));
```

## Exercise: cpu.max string

Write `cpuMax(cpus)` returning the cgroup v2 `cpu.max` content Docker writes for `--cpus`, with the default
100000 microsecond period. Print it for 1.5 and 0.25.

```js exercise id=cpu-max
function cpuMax(cpus) {
  // TODO: "<quota> <period>"
  return "";
}
console.log(cpuMax(1.5));
console.log(cpuMax(0.25));
```

```text expect id=cpu-max
150000 100000
25000 100000
```

```js solution id=cpu-max
function cpuMax(cpus) {
  const period = 100000;
  return `${Math.round(cpus * period)} ${period}`;
}
console.log(cpuMax(1.5));
console.log(cpuMax(0.25));
```

## Interview check

**Q: Which kernel features make a container, and what does each do?**
> Namespaces restrict what a process can see (pid, net, mnt, uts, ipc, user, cgroup); cgroups restrict what it can
> use (memory, CPU, pids, I/O). Capabilities, seccomp and LSMs (AppArmor/SELinux) further restrict what it can do.

**Q: Is root in a container root on the host?**
> By default yes, UID 0 maps to host UID 0, just with a reduced capability set and a seccomp filter. Only user
> namespaces (rootless Docker/Podman or `userns-remap`) map it to an unprivileged host UID. A container escape as
> root is a host root compromise.

**Q: What happens when a container exceeds its memory limit vs its CPU limit?**
> Memory: the kernel OOM killer kills a process in the cgroup; if it is PID 1 the container exits with 137 and
> `State.OOMKilled` is true. CPU: the cgroup is throttled for the rest of each period; slower, never killed.

**Q: How do containers in a Kubernetes Pod talk over localhost?**
> They share one network namespace (held by the pause/infra container), equivalent to `docker run --network container:X`.
> Same IP, same port space, so two containers in a Pod cannot both bind 8080.

**Q: Why does `--cpus=0.5` hurt p99 latency even at 20% average CPU?**
> CFS quota is enforced per 100 ms period. A burst that uses its 50 ms early is paused for the rest of the period,
> adding up to tens of milliseconds per period to that request. Averages hide it; `cpu.stat` `nr_throttled` shows it.
