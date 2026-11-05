---
title: Signals, PID 1 and graceful shutdown
description: Why PID 1 ignores signals by default, zombie reaping, tini and --init, and a shutdown sequence for Node and Spring Boot that drains requests before the SIGKILL.
minutes: 16
objectives:
  - Explain the two special behaviours of PID 1 (signal defaults and reaping)
  - Use --init or tini, STOPSIGNAL and stop timeouts correctly
  - Implement and simulate graceful shutdown for Node and Spring Boot, including the Kubernetes sequence
---

## Explain it like I'm 10

When a container is asked to stop, it gets a polite signal first and a forced kill later. The main program, process 1, must handle that signal and finish its work. Process 1 has special rules, so it often needs help.

Think of closing time at a library. First the bell rings: "Please finish up" (SIGTERM). People return books and leave. Ten seconds later, the lights go off whether you are done or not (SIGKILL). The head librarian, process 1, must actually listen for the bell; by default, process 1 ignores it unless the program sets up handling.

Tiny example: docker stop sends SIGTERM, then SIGKILL after 10 seconds. A Node app catches SIGTERM, stops accepting new requests, finishes the 3 in progress, then exits. Without tini or --init, child processes that finish can become zombies nobody cleans up.

**Words to know**
- **Signal**: a system message to a process.
- **SIGTERM**: a polite request to stop.
- **SIGKILL**: an immediate kill that cannot be caught.
- **PID 1**: the first process in the container, with special signal rules.
- **Zombie process**: a finished process whose exit was not collected.
- **tini / --init**: a tiny init process that forwards signals and reaps zombies.
- **Graceful shutdown**: finishing in-flight work before exiting.
- **preStop / readiness**: Kubernetes hooks that stop traffic before shutdown.

## PID 1 is special

1. **Default signal actions do not apply.** The kernel does not deliver a signal to PID 1 of a namespace unless that
   process installed a handler. A Node app with no `SIGTERM` handler running as PID 1 **ignores** `docker stop`, which
   waits 10 s and SIGKILLs it (exit 137). The same app not as PID 1 would die immediately with 143.
2. **Reaping.** Orphaned processes are re-parented to PID 1, which must `wait()` for them. An app that spawns
   children (`child_process`, Chromium in Puppeteer) without reaping leaves **zombies** that consume PID slots.

**Fix:** a tiny init that forwards signals and reaps:

```bash
docker run --init api:1.4.2      # Docker injects tini as /sbin/docker-init, PID 1
```

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
```

Kubernetes has no `--init` flag; bake tini (or dumb-init) into the image, or handle signals correctly in the app and
avoid child processes. `STOPSIGNAL SIGINT` changes the signal `docker stop` sends (some servers, like nginx, use
SIGQUIT for graceful stop).

## Graceful shutdown in Node

```js
const server = app.listen(3000);
let shuttingDown = false;
function shutdown(sig) {
  if (shuttingDown) return; shuttingDown = true;
  console.log(`${sig}: draining`);
  server.close(async () => {          // stop accepting, wait for in-flight requests
    await db.end();                     // then close pools, flush logs
    process.exit(0);
  });
  server.closeIdleConnections?.();      // Node 18.2+: drop idle keep-alive sockets
  setTimeout(() => process.exit(1), 25_000).unref();  // hard cap below the grace period
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
```

Spring Boot: `server.shutdown=graceful` (default since **Boot 3.4**) and `spring.lifecycle.timeout-per-shutdown-phase=20s`;
the JVM runs shutdown hooks on SIGTERM, and `exec java` keeps it PID 1.

## The Kubernetes sequence (why readiness and preStop matter)

```text
t=0   Pod marked Terminating -> endpoints controller starts removing it (async, takes a moment to reach kube-proxy/ingress)
t=0   preStop hook runs (e.g. sleep 5)         | traffic may still arrive
t=5   SIGTERM to PID 1 -> app drains
...   terminationGracePeriodSeconds (default 30) counts from t=0, including preStop
t=30  SIGKILL whatever is left
```

## Simulation: shutdown timeline

```js setup
function shutdownTimeline({ pid1HasHandler, init = false, drainMs, graceMs = 10000, preStopMs = 0 }) {
  const ev = [];
  let t = 0;
  if (preStopMs) { ev.push(`t=${t} preStop starts`); t += preStopMs; }
  ev.push(`t=${t} SIGTERM -> PID 1 (${init ? "tini" : "app"})`);
  const handled = init || pid1HasHandler;
  // with init, tini forwards SIGTERM; the app (not PID 1) uses its handler, or default action = terminate
  const appHandles = pid1HasHandler;
  if (!handled) {
    ev.push(`t=${t} ignored: PID 1 has no handler`);
    ev.push(`t=${graceMs} SIGKILL -> exit 137`);
    return ev;
  }
  if (!appHandles) { ev.push(`t=${t} app terminated by default action -> exit 143`); return ev; }
  const done = t + drainMs;
  if (done <= graceMs) ev.push(`t=${done} drained, process.exit(0) -> exit 0`);
  else ev.push(`t=${graceMs} SIGKILL mid-drain -> exit 137`);
  return ev;
}
```

```js run
console.log("A: node as PID 1, no handler");
shutdownTimeline({ pid1HasHandler: false, drainMs: 0 }).forEach((l) => console.log("  " + l));
console.log("B: --init, no handler");
shutdownTimeline({ pid1HasHandler: false, init: true, drainMs: 0 }).forEach((l) => console.log("  " + l));
console.log("C: handler, 3 s drain");
shutdownTimeline({ pid1HasHandler: true, drainMs: 3000 }).forEach((l) => console.log("  " + l));
console.log("D: k8s, preStop 5 s, drain 28 s, grace 30 s");
shutdownTimeline({ pid1HasHandler: true, drainMs: 28000, graceMs: 30000, preStopMs: 5000 }).forEach((l) => console.log("  " + l));
```

Simplified: a shell-form CMD behaves like case A (sh as PID 1 without forwarding); real drains depend on keep-alive
connections and long requests.

## Exercise: pick the grace period

The app needs `drainMs = 18000` and Kubernetes runs a `preStop` sleep of 5000 ms. Find the smallest
`graceMs` that is a multiple of 5000 and gives `exit 0`. Print it.

```js exercise id=grace-period
// TODO: try 5000, 10000, ... using shutdownTimeline
console.log(0);
```

```text expect id=grace-period
25000
```

```js solution id=grace-period
let g = 5000;
while (!shutdownTimeline({ pid1HasHandler: true, drainMs: 18000, graceMs: g, preStopMs: 5000 }).at(-1).endsWith("exit 0")) g += 5000;
console.log(g);
```

## Exercise: zombie count

With no init, PID 1 never reaps. Children exit at the given times; with tini they are reaped immediately. Print
zombie count at the end for both cases as `no-init=<n> tini=<m>`. Only orphans whose parent already exited become
PID 1's responsibility: count children with `orphaned: true`.

```js exercise id=zombies
const children = [{ orphaned: true }, { orphaned: false }, { orphaned: true }, { orphaned: true }];
// TODO
console.log("no-init=0 tini=0");
```

```text expect id=zombies
no-init=3 tini=0
```

```js solution id=zombies
const children = [{ orphaned: true }, { orphaned: false }, { orphaned: true }, { orphaned: true }];
const noInit = children.filter((c) => c.orphaned).length;
console.log(`no-init=${noInit} tini=0`);
```

## Interview check

**Q: Why does my container take exactly 10 seconds to stop?**
> PID 1 did not handle SIGTERM: either the app has no handler and the kernel ignores default actions for PID 1, or a
> shell (shell-form CMD, npm) is PID 1 and does not forward it. After the 10 s timeout Docker sends SIGKILL.

**Q: What do tini and `--init` do?**
> A minimal PID 1 that forwards signals to the child process group and reaps zombies, then exits with the child's code.

**Q: Describe graceful shutdown for a Node API on Kubernetes.**
> Fail readiness or rely on endpoint removal, preStop sleep a few seconds so load balancers stop routing, then on SIGTERM
> stop accepting (`server.close`), finish in-flight requests, close pools, exit 0 well inside
> terminationGracePeriodSeconds, with a hard timeout.

**Q: Why a preStop sleep if the app handles SIGTERM?**
> Endpoint removal is asynchronous; kube-proxy and ingress controllers may route new requests for a few seconds after
> SIGTERM. Without the sleep, those hit a closing server and get connection refused.

**Q: Spring Boot equivalent?**
> `server.shutdown=graceful` (default from Boot 3.4) plus `spring.lifecycle.timeout-per-shutdown-phase`; Java runs as PID 1
> via exec-form ENTRYPOINT, and the JVM's shutdown hook triggers the Spring context close on SIGTERM.
