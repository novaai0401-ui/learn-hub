---
title: Container lifecycle and restart policies
description: The created/running/paused/exited states, what each docker command does to them, restart policies and their back-off, and exit-code meanings.
minutes: 13
objectives:
  - Map docker create, start, stop, kill, pause, rm onto lifecycle states
  - Choose between no, on-failure, always and unless-stopped
  - Decode common exit codes (0, 1, 125, 126, 127, 137, 143)
---

## Explain it like I'm 10

A container moves through states: created, running, paused, stopped. Docker commands move it between them. A restart policy tells Docker what to do when a container stops, and the exit code tells you why.

Think of a wind-up toy. Created means it is out of the box but not wound. Running means it is walking. Paused means you are holding it still. Exited means it wound down. A restart policy is a rule like "if it falls over, wind it up again", with a longer wait each time it keeps falling.

Tiny example: docker run starts a container. If the app crashes with exit code 1 and the policy is on-failure, Docker restarts it with growing delays. Exit code 137 means it was killed by signal 9, often for using too much memory. docker stop leaves an unless-stopped container stopped.

**Words to know**
- **Lifecycle**: the states a container goes through.
- **created / running / paused / exited**: the main states.
- **Restart policy**: no, on-failure, always or unless-stopped.
- **Back-off**: waiting longer between repeated restarts.
- **Exit code**: a number a process returns when it ends; 0 means success.
- **137 / 143**: killed by SIGKILL, or stopped by SIGTERM (128 plus the signal number).

## States

```text
          docker create            docker start
 (image) ---------------> created ------------> running <----> paused  (pause/unpause: cgroup freezer)
                                                  |
                       process exits / stop / kill|
                                                  v
                                               exited --- docker start ---> running
                                                  |
                                              docker rm  (--rm removes automatically on exit)
```

`docker run` = create + start (+ attach). `restarting` and `dead` also appear in `docker ps -a`.

| Command | Effect |
|---|---|
| `docker stop -t 30 c` | SIGTERM (or the image's `STOPSIGNAL`), wait 30 s (default 10), then SIGKILL |
| `docker kill c` | SIGKILL immediately (or `-s SIGHUP` for another signal) |
| `docker restart c` | stop + start; same container, same writable layer |
| `docker rm -f c` | kill + remove |

## Restart policies

| Policy | Restarts when | After daemon restart | After manual `docker stop` |
|---|---|---|---|
| `no` (default) | never | not started | stays stopped |
| `on-failure[:N]` | exit code != 0, up to N times | started if it was running | stays stopped |
| `always` | any exit | **started** | stays stopped until daemon restarts, then **starts** |
| `unless-stopped` | any exit | started unless it had been manually stopped | stays stopped |

* Back-off: the delay doubles from 100 ms each restart (a restart loop is throttled), and resets once the container
  has run for 10 s.
* Restart policies react to **process exit only**, not to `unhealthy`.
* On Kubernetes the equivalent is `restartPolicy` with CrashLoopBackOff (exponential to 5 min).

## Exit codes

| Code | Meaning |
|---|---|
| 0 | clean exit |
| 1 | application error |
| 125 | Docker itself failed (bad flag, daemon error) |
| 126 | command found but not executable (permissions, wrong arch script) |
| 127 | command not found (typo, missing binary, shell-form in distroless) |
| 128+n | killed by signal n: **137** = SIGKILL (OOM or stop timeout), **143** = SIGTERM, 130 = SIGINT |

`docker inspect -f '{{.State.ExitCode}} {{.State.OOMKilled}}' c` separates an OOM kill from a stop-timeout kill.

## Simulation: restart policy engine

```js setup
function restartDecision(policy, { exitCode, manuallyStopped = false, restarts = 0 }) {
  const [name, max] = policy.split(":");
  if (manuallyStopped) return "stay stopped";
  if (name === "no") return "stay stopped";
  if (name === "on-failure") {
    if (exitCode === 0) return "stay stopped";
    if (max !== undefined && restarts >= Number(max)) return "give up";
    return "restart";
  }
  return "restart"; // always, unless-stopped
}
function backoffMs(n) { return 100 * 2 ** n; }
```

```js run
for (const p of ["no", "on-failure:3", "always", "unless-stopped"]) {
  console.log(p.padEnd(15), restartDecision(p, { exitCode: 0 }), "|", restartDecision(p, { exitCode: 1, restarts: 3 }));
}
console.log("delays:", [0, 1, 2, 3, 4].map(backoffMs));
```

Simplified: ignores daemon-restart behaviour (table above) and the 10 s reset of the back-off.

## Exercise: decode exit codes

Write `explain(code, oomKilled)` returning one of: `ok`, `app error`, `docker error`, `not executable`,
`not found`, `oom killed`, `sigkill`, `sigterm`, `signal <n>`. Print for each case.

```js exercise id=exit-codes
function explain(code, oomKilled = false) {
  // TODO
  return "";
}
[[0], [1], [125], [126], [127], [137, true], [137], [143], [130]].forEach(([c, o]) => console.log(c, explain(c, o)));
```

```text expect id=exit-codes
0 ok
1 app error
125 docker error
126 not executable
127 not found
137 oom killed
137 sigkill
143 sigterm
130 signal 2
```

```js solution id=exit-codes
function explain(code, oomKilled = false) {
  if (code === 0) return "ok";
  if (code === 125) return "docker error";
  if (code === 126) return "not executable";
  if (code === 127) return "not found";
  if (code > 128) {
    const sig = code - 128;
    if (sig === 9) return oomKilled ? "oom killed" : "sigkill";
    if (sig === 15) return "sigterm";
    return `signal ${sig}`;
  }
  return "app error";
}
[[0], [1], [125], [126], [127], [137, true], [137], [143], [130]].forEach(([c, o]) => console.log(c, explain(c, o)));
```

## Interview check

**Q: Exit code 137, what happened?**
> The process got SIGKILL (128+9). Either the kernel OOM killer (check `State.OOMKilled` / `OOMKilled` in Kubernetes
> `lastState`) or `docker stop` timed out because the app ignored SIGTERM.

**Q: `always` vs `unless-stopped`?**
> Both restart on any exit. After a daemon or host restart, `always` starts the container even if you had stopped it
> manually; `unless-stopped` respects the manual stop.

**Q: Does a restart policy restart an unhealthy container?**
> No. It triggers only when the main process exits. Health-based replacement needs Swarm, Kubernetes probes or a watchdog.

**Q: Exit code 127 right after deploying a distroless image?**
> Command not found: usually a shell-form CMD/ENTRYPOINT (`/bin/sh` does not exist) or a script whose shebang
> interpreter is missing. Use exec form with the runtime binary.

**Q: What does `docker restart` preserve?**
> The same container: writable layer, ID, volumes and config. Only `rm` plus a new `run` gives a fresh filesystem.
