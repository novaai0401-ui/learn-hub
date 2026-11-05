---
title: ENV vs ARG, WORKDIR, USER and EXPOSE
description: Build-time vs run-time variables and their scope across stages, plus the instructions that set the working directory, identity and documented ports.
minutes: 14
objectives:
  - Explain ARG scope (global before FROM, per stage after) and ENV persistence
  - Know why neither ARG nor ENV is safe for secrets
  - Use WORKDIR, USER and EXPOSE correctly and know what EXPOSE does not do
---

## Explain it like I'm 10

These instructions set up the environment inside an image. ARG is a value only during build. ENV is a value that stays in the running container. WORKDIR sets the current folder, USER sets who runs the app, and EXPOSE notes which port it listens on.

Think of preparing a classroom. ARG is a note used while setting up the room, then thrown away. ENV is a poster left on the wall for everyone. WORKDIR is which desk you sit at. USER is saying "a pupil runs this, not the head teacher". EXPOSE is a sign on the door saying "music room: door 3", which does not actually open anything.

Tiny example: ARG NODE_VERSION=22 before FROM picks the base. ENV PORT=3000 is readable by the app. Each build stage starts with a clean set of ARGs, so you must declare them again. EXPOSE 3000 is documentation; you still need -p to publish.

**Words to know**
- **ARG**: a build-time variable.
- **ENV**: an environment variable stored in the image.
- **Build stage**: one FROM section of a multi-stage Dockerfile.
- **Scope**: where a variable is visible.
- **WORKDIR**: sets the working directory, creating it if needed.
- **USER**: sets the user that runs later steps and the container.
- **EXPOSE**: documents a port; it does not publish it.

## ARG vs ENV

| | `ARG` | `ENV` |
|---|---|---|
| Available during build | yes, from its declaration onward | yes |
| Present in running container | **no** | **yes** (in image config) |
| Set from outside | `docker build --build-arg X=1` | `docker run -e X=1` overrides |
| Visible in `docker history` / provenance | yes (values used in RUN) | yes (`docker inspect`) |

```dockerfile
ARG NODE_VERSION=22            # global ARG: usable only in FROM lines
FROM node:${NODE_VERSION}-slim AS build
ARG NODE_VERSION               # re-declare (no value) to use it inside this stage
ARG NEXT_PUBLIC_API_URL        # build-time: Next.js inlines NEXT_PUBLIC_* into the JS bundle
ENV NODE_ENV=production        # persists into this stage's image and its containers
RUN echo "building with $NODE_VERSION"
```

Scope rules interviewers test:

* An `ARG` before the first `FROM` is in scope only for `FROM` lines until re-declared inside a stage.
* `ARG` and `ENV` are **per stage**; a new `FROM` starts clean (except it inherits the base image's ENV).
* If both exist with the same name, `ENV` wins for RUN.
* Changing an ARG value invalidates the cache from the **first instruction that uses it** (module 04).
* Predefined ARGs: `HTTP_PROXY` family (excluded from history), and BuildKit's `TARGETPLATFORM`, `TARGETARCH`, `BUILDPLATFORM`.

**Secrets:** `--build-arg NPM_TOKEN=...` ends up in image metadata and history. Use `RUN --mount=type=secret` (module 04).
`NEXT_PUBLIC_*` values are compiled into the client bundle, so one image per environment, or runtime config injection.

## WORKDIR

Sets the directory for subsequent RUN, CMD, ENTRYPOINT, COPY and ADD; creates it if missing (as root, regardless of
USER). Relative WORKDIRs stack: `WORKDIR /a` then `WORKDIR b` gives `/a/b`. Prefer it to `RUN cd /x && ...`, which only
lasts for that RUN.

## USER

```dockerfile
RUN groupadd -r app -g 10001 && useradd -r -u 10001 -g app app
USER 10001:10001          # numeric so Kubernetes runAsNonRoot can verify it
```

Affects subsequent RUN and the container's process. Use a **numeric** UID: Kubernetes `runAsNonRoot: true` cannot
verify a name like `node`. Official Node images ship a `node` user (UID 1000).

## EXPOSE

`EXPOSE 3000` is **documentation plus metadata**. It publishes nothing. `-p 8080:3000` publishes; `-P` publishes
every EXPOSEd port to random host ports. Kubernetes ignores EXPOSE entirely (`containerPort` is also informational).

## Simulation: variable scope across stages

```js run
// Simplified model of ARG/ENV scope: global ARGs only feed FROM; each stage starts with base ENV only.
function evaluate(instrs, buildArgs) {
  const globals = {}; let stage = null; const out = [];
  for (const [op, a, b] of instrs) {
    if (op === "ARG" && !stage) globals[a] = buildArgs[a] ?? b;
    else if (op === "FROM") { stage = { name: b, args: {}, env: {} }; out.push(`FROM ${a.replace(/\$\{(\w+)\}/g, (_, k) => globals[k] ?? "")}`); }
    else if (op === "ARG") stage.args[a] = buildArgs[a] ?? b ?? globals[a];
    else if (op === "ENV") stage.env[a] = b;
    else if (op === "RUN") {
      const v = (k) => stage.env[k] ?? stage.args[k] ?? "";
      out.push(`[${stage.name}] RUN ${a.replace(/\$(\w+)/g, (_, k) => v(k))}`);
    }
  }
  return out;
}
const df = [
  ["ARG", "NODE_VERSION", "22"],
  ["FROM", "node:${NODE_VERSION}-slim", "build"],
  ["RUN", "echo v=$NODE_VERSION"],
  ["ARG", "NODE_VERSION"],
  ["RUN", "echo v=$NODE_VERSION"],
  ["ENV", "MODE", "prod"],
  ["FROM", "node:${NODE_VERSION}-slim", "runtime"],
  ["RUN", "echo mode=$MODE"],
];
evaluate(df, { NODE_VERSION: "20" }).forEach((l) => console.log(l));
```

## Exercise: build-time or run-time?

For each variable decide whether it must be an `ARG` (needed only while building), an `ENV` (needed by the running
process), or `SECRET` (a credential; neither). Print `name=KIND` lines.

```js exercise id=arg-or-env
const vars = [
  { name: "NODE_ENV", buildOnly: false, credential: false },
  { name: "NPM_TOKEN", buildOnly: true, credential: true },
  { name: "TARGETARCH", buildOnly: true, credential: false },
  { name: "DATABASE_URL", buildOnly: false, credential: true },
  { name: "PORT", buildOnly: false, credential: false },
];
// TODO
```

```text expect id=arg-or-env
NODE_ENV=ENV
NPM_TOKEN=SECRET
TARGETARCH=ARG
DATABASE_URL=SECRET
PORT=ENV
```

```js solution id=arg-or-env
const vars = [
  { name: "NODE_ENV", buildOnly: false, credential: false },
  { name: "NPM_TOKEN", buildOnly: true, credential: true },
  { name: "TARGETARCH", buildOnly: true, credential: false },
  { name: "DATABASE_URL", buildOnly: false, credential: true },
  { name: "PORT", buildOnly: false, credential: false },
];
for (const v of vars) console.log(`${v.name}=${v.credential ? "SECRET" : v.buildOnly ? "ARG" : "ENV"}`);
```

`DATABASE_URL` with a password is injected at run time from a secret store (Kubernetes Secret, Vault), never baked in.

## Interview check

**Q: ENV vs ARG?**
> ARG exists only during the build of its stage and is set with `--build-arg`; ENV is stored in the image config and
> visible to the running container, overridable with `-e`. Neither is secret: both appear in history or inspect.

**Q: Why is my ARG empty inside the stage?**
> It was declared before `FROM`, which makes it global and usable only in FROM lines. Re-declare `ARG NAME` inside the stage.

**Q: Does EXPOSE open a port?**
> No. It records metadata used by `-P` and tooling. Publishing needs `-p host:container`; inside a user-defined network
> other containers reach any listening port regardless of EXPOSE.

**Q: Why use a numeric USER?**
> Kubernetes `runAsNonRoot` checks the image's UID; with a username it cannot prove non-root without reading
> `/etc/passwd`, so the pod fails to start with "image has non-numeric user".

**Q: How do you handle `NEXT_PUBLIC_API_URL` differing per environment with one image?**
> NEXT_PUBLIC values are inlined at build time, so either build per environment (breaks build-once) or serve runtime
> config: an endpoint or an `env.js` rendered by the entrypoint and read on the client, and use server-side env vars
> for server code.
