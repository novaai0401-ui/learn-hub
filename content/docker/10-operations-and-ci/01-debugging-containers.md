---
title: Debugging - logs, exec, inspect and events
description: A systematic workflow for crashed, hanging and misbehaving containers using logs, inspect templates, exec, events, stats, docker debug and netshoot.
minutes: 15
objectives:
  - Use logs, inspect, exec, events and stats to triage a container
  - Debug images without a shell (distroless) with docker debug or a sidecar namespace
  - Configure log drivers and rotation so logs do not fill the disk
---

## Explain it like I'm 10

When a container crashes, hangs or misbehaves, you need a calm order of checks. Docker gives you tools to read logs, inspect settings, run commands inside, and watch events and resource use.

Think of a car that will not start. You check the dashboard lights first (logs), then the car's manual settings (inspect), then open the bonnet (exec), and check what happened recently (events). For a car with no bonnet to open, you bring a mechanic's toolkit trailer (a debug container).

Tiny example: a container exits at once. docker logs says "cannot connect to db". docker inspect shows exit code 1 and the DB_HOST setting is localhost, which inside a container means itself, not the database. In a distroless container with no shell, docker debug or a netshoot container joined to its network lets you test connections.

**Words to know**
- **Triage**: deciding what to check first.
- **docker logs**: shows a container's output.
- **docker inspect**: shows full container details, with templates to pick fields.
- **docker exec**: runs a command inside a running container.
- **docker events / stats**: a live feed of actions, and live resource use.
- **docker debug**: attaches a toolbox shell to any container.
- **netshoot**: an image packed with networking tools for debugging.

## The triage order

```bash
docker ps -a --filter name=api                          # state, exit code, restarts
docker logs --tail 100 --timestamps api                  # stdout/stderr of PID 1
docker inspect -f '{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}}' api
docker inspect -f '{{json .State.Health}}' api | jq      # healthcheck log
docker inspect -f '{{json .Config.Cmd}} {{json .Config.Entrypoint}} {{.Config.User}}' api
docker inspect -f '{{range .Mounts}}{{.Type}} {{.Source}} -> {{.Destination}}{{"\n"}}{{end}}' api
docker events --since 30m --filter container=api        # die, oom, kill, health_status, restart
docker stats --no-stream api
docker exec -it api sh                                   # if the image has a shell
docker cp api:/app/logs/error.log .
```

Sample output:

```text
exited exit=137 oom=true restarts=4
2026-10-26T09:14:02.118Z container oom 3f2a... (image=api:1.4.2, name=api)
2026-10-26T09:14:02.231Z container die 3f2a... (exitCode=137, image=api:1.4.2, name=api)
```

* `docker logs` shows only what PID 1 writes to stdout/stderr. Apps writing to files inside the container need to
  log to stdout (twelve-factor), or `ln -sf /dev/stdout /var/log/nginx/access.log` as the official nginx image does.
* **Log rotation**: the default `json-file` driver does not rotate. Set in `/etc/docker/daemon.json`:
  `{"log-driver":"local"}` or `{"log-opts":{"max-size":"10m","max-file":"3"}}`.

## No shell? (distroless, scratch)

```bash
docker debug api                                     # Docker Desktop / Pro: injects a toolbox shell
docker run --rm -it --pid container:api --network container:api nicolaka/netshoot
#   now: ps aux, ss -ltnp, curl localhost:3000, tcpdump -i eth0, dig db
kubectl debug -it pod/api-7c9 --image=busybox:1.36 --target=api    # ephemeral container in Kubernetes
```

Sharing the PID namespace lets you see (and `strace`, with SYS_PTRACE) the target's processes; `/proc/<pid>/root`
exposes its filesystem.

## Common symptoms

| Symptom | First checks |
|---|---|
| Exits immediately, code 0 | The main process finished: daemonised (`nginx` without `daemon off`), or CMD was a one-shot |
| 127 / `exec format error` | Shell-form in distroless, missing binary, or wrong architecture (arm64 image on amd64) |
| 137, `OOMKilled=true` | Memory limit vs heap sizing (module 06) |
| Hangs on stop for 10 s | PID 1 signal handling |
| Works locally, connection refused in Compose | `localhost` instead of service name; app bound to 127.0.0.1 |
| Permission denied on write | UID mismatch, read-only rootfs, OpenShift arbitrary UID |

## Simulation: triage from inspect

```js setup
function triage(s) {
  if (s.ExitCode === 137 && s.OOMKilled) return "OOM: raise limit or cap heap (NODE_OPTIONS / MaxRAMPercentage)";
  if (s.ExitCode === 137) return "SIGKILL after stop timeout: PID 1 not handling SIGTERM";
  if (s.ExitCode === 127) return "command not found: check exec form, binary path, image arch";
  if (s.ExitCode === 0 && s.Status === "exited") return "main process exited normally: is it daemonising or one-shot?";
  if (s.Health === "unhealthy") return "running but unhealthy: read .State.Health.Log";
  if (s.ExitCode === 1) return "application error: read docker logs";
  return "no obvious cause: check events and logs";
}
```

```js run
const cases = [
  { Status: "exited", ExitCode: 137, OOMKilled: true },
  { Status: "exited", ExitCode: 137, OOMKilled: false },
  { Status: "exited", ExitCode: 0 },
  { Status: "running", ExitCode: 0, Health: "unhealthy" },
];
for (const c of cases) console.log(triage(c));
```

## Exercise: parse docker events

Given event lines, print the count of each action for container `api` in the format `action=count`, in first-seen order.

```js exercise id=events-count
const events = [
  "container start api", "container health_status: unhealthy api", "container oom api", "container die api",
  "container start api", "container oom api", "container die api", "container start worker", "container start api",
];
// TODO: action is everything between "container " and the final " <name>"
```

```text expect id=events-count
start=3
health_status: unhealthy=1
oom=2
die=2
```

```js solution id=events-count
const events = [
  "container start api", "container health_status: unhealthy api", "container oom api", "container die api",
  "container start api", "container oom api", "container die api", "container start worker", "container start api",
];
const counts = new Map();
for (const e of events) {
  const name = e.slice(e.lastIndexOf(" ") + 1);
  if (name !== "api") continue;
  const action = e.slice("container ".length, e.lastIndexOf(" "));
  counts.set(action, (counts.get(action) || 0) + 1);
}
for (const [a, n] of counts) console.log(`${a}=${n}`);
```

## Interview check

**Q: A container keeps restarting. Walk me through it.**
> `docker ps -a` for exit code and restart count, `docker logs --previous`-style tail of the last run, `inspect` for
> `OOMKilled`, health log, effective Cmd/Entrypoint/User, mounts and env, `docker events` for oom/die/kill sequence, then
> reproduce with `docker run --rm -it --entrypoint sh` to test the command by hand.

**Q: How do you debug a distroless container?**
> `docker debug`, or run a toolbox like netshoot sharing its PID and network namespaces (`--pid container:x --network
> container:x`), or `kubectl debug` ephemeral containers with `--target`.

**Q: Why does `docker logs` show nothing although the app logs?**
> The app writes to files, or the process writing is not PID 1's stdout/stderr (for example a daemonised child). Log to
> stdout/stderr or symlink log files to /dev/stdout.

**Q: A host ran out of disk; containers were fine. Cause?**
> Usually unrotated json-file logs, dangling images and build cache, or volumes. Configure log rotation or the `local`
> driver and `docker system df` / `docker system prune` / `docker builder prune` policies.

**Q: What do `docker events` give you that logs do not?**
> Engine-level lifecycle: create, start, health_status, oom, kill, die with exit codes, network connect, image pull,
> in time order, which explains restarts the app never logged.
