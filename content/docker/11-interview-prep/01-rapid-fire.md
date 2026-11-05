---
title: Rapid-fire questions
description: Short, precise answers to the Docker questions asked most often, with a self-quiz runner.
minutes: 15
objectives:
  - Answer the 25 most common Docker questions in one or two sentences each
  - Spot the follow-up an interviewer will push on
---

## Explain it like I'm 10

This lesson gives short, precise answers to the Docker questions asked most often in interviews, and a self-quiz to test yourself.

Think of flashcards before a spelling test. One side has the question, the other a short correct answer. You go through them quickly, mark the ones you got wrong, and practise those again.

Tiny example: "Image versus container?" An image is the read-only package; a container is a running instance of it. "CMD versus ENTRYPOINT?" ENTRYPOINT is the program; CMD is its default arguments. "What does exit code 137 mean?" The process was killed with SIGKILL, often out of memory. "Does EXPOSE publish a port?" No.

**Words to know**
- **Rapid fire**: many quick questions in a row.
- **Self-quiz**: testing yourself and scoring your answers.
- **Image / container**: the package, and a running copy of it.
- **Layer**: one set of file changes in an image.
- **Namespace / cgroup**: the features that isolate and limit containers.
- **Exit code**: the number a process ends with.
- **Multi-stage build**: building in stages to keep the final image small.

## How to use this

Answer aloud first, then read. Each answer is the one-breath version; the module in brackets has the depth.

| # | Question | Crisp answer |
|---|---|---|
| 1 | Container vs VM? | Shared host kernel with namespaces/cgroups vs a guest kernel on a hypervisor. Lighter and faster, weaker isolation. [01] |
| 2 | Image vs container? | Immutable layers + config vs a running instance with its own writable layer. [01] |
| 3 | What is a layer? | A tar diff produced by RUN/COPY/ADD, content-addressed, shared between images. [02] |
| 4 | Tag vs digest? | Mutable pointer vs sha256 of the manifest. Deploy by digest. [02] |
| 5 | CMD vs ENTRYPOINT? | Default args vs fixed executable; run args replace CMD; `--entrypoint` replaces ENTRYPOINT and clears CMD. [03] |
| 6 | Exec vs shell form? | JSON argv run directly vs `/bin/sh -c`; shell form makes sh PID 1 and breaks signals. [03] |
| 7 | COPY vs ADD? | ADD also extracts local tars and fetches URLs; prefer COPY. [03] |
| 8 | ARG vs ENV? | Build-time only vs persisted into the image config; neither is secret. [03] |
| 9 | Does EXPOSE publish? | No, metadata; `-p` publishes. [03] |
| 10 | How does caching work? | Per step: parent + instruction string (RUN) or file checksums (COPY); first miss invalidates the rest. [04] |
| 11 | Why `.dockerignore`? | Smaller context, stable cache, no secrets or host node_modules in layers. [04] |
| 12 | Multi-stage build? | Build in fat stages, copy artefacts into a slim final stage. [05] |
| 13 | Alpine caveats? | musl: glibc native modules break, DNS and malloc differences. [05] |
| 14 | Distroless? | Runtime only, no shell; fewer CVEs; debug with ephemeral containers. [05] |
| 15 | Exit code 137? | SIGKILL: OOM (check OOMKilled) or stop timeout. [06] |
| 16 | Why 10 s to stop? | PID 1 ignored SIGTERM; add a handler, exec form, or `--init`. [06] |
| 17 | What is tini? | Minimal init: forwards signals, reaps zombies. [06] |
| 18 | Restart policies? | no, on-failure[:N], always, unless-stopped; react to exits, not health. [06] |
| 19 | Default vs user-defined bridge? | Only user-defined has name-based DNS (127.0.0.11). [07] |
| 20 | Volume vs bind mount? | Docker-managed, pre-populated vs exact host path that hides image content. [07] |
| 21 | depends_on waits for readiness? | Only with `condition: service_healthy` and a healthcheck. [08] |
| 22 | Why non-root? | No user namespace by default: root in container is root on host. [09] |
| 23 | OpenShift UIDs? | Random UID from project range, GID 0; make writable paths `chgrp 0` + `chmod g=u`. [09] |
| 24 | Secrets in builds? | `RUN --mount=type=secret`; never ARG/ENV/COPY. [04, 09] |
| 25 | Docker in CI on Kubernetes? | Avoid socket mounts and privileged DinD; Buildah, rootless BuildKit, Jib; registry cache. [10] |

## Self-quiz

```js run
// Deterministic "shuffle" with a seeded LCG so the order is stable between runs.
function lcg(seed) { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }
const qs = ["CMD vs ENTRYPOINT", "Exit 137", "Tag vs digest", "Volume vs bind", "OpenShift UIDs", "Cache rules"];
const rnd = lcg(42);
const order = qs.map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]).map(([, q]) => q);
order.forEach((q, i) => console.log(`${i + 1}. ${q}`));
```

## Exercise: grade yourself

Each answer is scored 0-2. Print the total, the percentage rounded down, and the weakest topics (score 0) joined by
`,` in the format `total=<t>/<max> pct=<p> weak=<list>`.

```js exercise id=grade
const scores = { "CMD vs ENTRYPOINT": 2, "Exit 137": 2, "Tag vs digest": 1, "Volume vs bind": 2, "OpenShift UIDs": 0, "Cache rules": 1, "Secrets": 0 };
// TODO
```

```text expect id=grade
total=8/14 pct=57 weak=OpenShift UIDs,Secrets
```

```js solution id=grade
const scores = { "CMD vs ENTRYPOINT": 2, "Exit 137": 2, "Tag vs digest": 1, "Volume vs bind": 2, "OpenShift UIDs": 0, "Cache rules": 1, "Secrets": 0 };
const vals = Object.values(scores);
const total = vals.reduce((s, v) => s + v, 0), max = vals.length * 2;
const weak = Object.entries(scores).filter(([, v]) => v === 0).map(([k]) => k);
console.log(`total=${total}/${max} pct=${Math.floor((total / max) * 100)} weak=${weak.join(",")}`);
```

## Interview check

**Q: What is the difference between `docker stop` and `docker kill`?**
> stop sends SIGTERM (or STOPSIGNAL), waits the timeout (10 s default) and then SIGKILLs; kill sends SIGKILL (or a chosen
> signal) immediately with no grace period.

**Q: What does `docker system prune -a --volumes` remove?**
> Stopped containers, unused networks, all images not used by a container, build cache and unused volumes. The volumes
> part deletes data; never run it casually on a server.

**Q: How do you see why an image is big?**
> `docker history` for layer sizes, `dive` to browse layer contents and wasted space, then fix ordering, multi-stage and
> same-RUN cleanup.

**Q: What is the Docker daemon socket and why care?**
> `/var/run/docker.sock`, the root-owned API endpoint. Access to it equals root on the host.

**Q: Docker Desktop vs Docker Engine?**
> Engine is the Linux daemon. Desktop runs the Engine inside a lightweight Linux VM on macOS/Windows, adding file sharing,
> networking glue and a GUI; it requires a paid subscription for larger companies.
