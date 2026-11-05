---
title: Override files, include, watch and Compose in CI
description: How multiple Compose files merge key by key, when to use include or extends, the develop.watch loop, and running a Compose stack as a CI test environment.
minutes: 15
objectives:
  - Predict the merged result of compose.yaml plus an override file, per key type
  - Choose between -f overrides, extends and include
  - Configure develop.watch actions and run a stack in CI with --wait and a clean teardown
---

## Explain it like I'm 10

Compose files can be combined: a base file plus an override for development or CI. develop.watch syncs code changes into running containers as you edit. And a Compose stack makes a handy test environment in CI.

Think of a class seating plan. The base plan is the same each week; a Friday note swaps a few seats. Combining them, the Friday note wins where they differ. watch is a helper who copies every change you make in your notebook onto the board straight away.

Tiny example: compose.yaml sets LOG_LEVEL info and port 8080; compose.override.yaml sets LOG_LEVEL debug and adds port 5005. Merged, LOG_LEVEL is debug, but both ports are published, because port lists are added together. With develop.watch sync, editing src/app.js updates the container in a second; changing package.json triggers a rebuild. In CI, docker compose up --wait starts the stack and tests run against it.

**Words to know**
- **Override file**: a second compose file that changes the first.
- **Merge rules**: later files win for single values; some lists are combined.
- **include / extends**: reuse other compose files, or another service's settings.
- **develop.watch**: file watching that syncs or rebuilds on change.
- **sync / rebuild**: copy changed files in, or rebuild the image.
- **CI test environment**: a temporary stack for automated tests.
- Where the picture stops working: lists like ports are combined, not replaced, unless you use !reset or !override.

## Three ways to compose files

| Mechanism | Where it is declared | Use it for |
|---|---|---|
| `-f a.yaml -f b.yaml` / `compose.override.yaml` | CLI or the auto-loaded override file | Environment layers: dev ports and bind mounts, CI settings |
| `extends:` | Inside one service | Reusing a service definition from the same or another file |
| `include:` (top-level) | In the main file | Pulling in another team's whole sub-application, with its own relative paths and `.env` |

`docker compose up` with no `-f` loads `compose.yaml` **and** `compose.override.yaml` if it exists. Once you pass any
`-f`, the auto override is **not** loaded; list it explicitly if you want it. Paths in every override file are
resolved relative to the **first** file's directory (the project directory). `include` is different: each included
file keeps its own directory for relative paths, and a resource name collision between the files is an error instead
of a silent merge.

Always check the result with `docker compose -f compose.yaml -f compose.ci.yaml config`.

## Merge rules (later file wins)

| Key type | Examples | Rule |
|---|---|---|
| Single value | `image`, `command`, `entrypoint`, `user`, `restart` | Replaced |
| Mapping | `environment`, `labels`, `healthcheck`, `deploy` | Merged by key; later value wins per key |
| Port-like sequence | `ports`, `expose`, `dns`, `dns_search`, `tmpfs` | Concatenated (both sets kept) |
| Mount sequence | `volumes`, `devices` | Merged by **container path**; later wins for the same target |

`command` and `entrypoint` replace whole lists, they are not appended. To remove something a base file set, the
Compose Specification has YAML tags: `ports: !reset []` clears the inherited value, and `!override` replaces a
sequence or mapping instead of merging it. This is the usual fix for "the dev override published 5432 and prod
must not".

```yaml
# compose.yaml
services:
  api:
    image: ghcr.io/acme/api:sha-3f9a1c2
    environment: { SPRING_PROFILES_ACTIVE: prod, LOG_LEVEL: info }
    ports: ["8080:8080"]
    volumes: ["logs:/var/log/app"]
# compose.override.yaml (dev)
services:
  api:
    build: ./api
    environment: { LOG_LEVEL: debug }
    ports: ["5005:5005"]            # JDWP debugger
    volumes: ["./logs:/var/log/app"]  # same target: replaces the named volume
```

## develop.watch

`docker compose watch` (or `up --watch`) reads a `develop.watch` list per service:

```yaml
services:
  web:
    build: ./web
    develop:
      watch:
        - action: sync           # copy changed files into the running container (HMR picks it up)
          path: ./web/src
          target: /app/src
          ignore: [node_modules/]
        - action: rebuild        # rebuild the image and recreate the container
          path: ./web/package.json
        - action: sync+restart   # copy then restart the container (config files)
          path: ./web/next.config.js
          target: /app/next.config.js
```

Unlike a bind mount, `sync` works with the image's own `node_modules`, avoids host/container file-ownership problems,
and behaves the same on macOS and Windows file systems. The service needs `build:`; watch does nothing for a plain
`image:`.

## Compose as a CI test environment

```bash
export COMPOSE_PROJECT_NAME=ci-${CI_JOB_ID}         # isolate parallel jobs on one host
docker compose -f compose.yaml -f compose.ci.yaml up -d --wait --wait-timeout 120
docker compose -f compose.yaml -f compose.ci.yaml run --rm tests
status=$?
docker compose logs --no-color > compose.log          # artefact for failed runs
docker compose down -v --remove-orphans
exit $status
```

* `--wait` blocks until services are running **and healthy** (if they define a healthcheck) and fails otherwise,
  so no `sleep 30` in pipelines.
* A unique project name per job prevents container, network and volume name clashes.
* `down -v` removes the job's named volumes; without it disks fill on shared runners.
* Testcontainers is the alternative when tests own the lifecycle from code (Spring Boot has `@ServiceConnection`).

## Simulation: merge two Compose files

```js run
const SINGLE = ["image", "command", "entrypoint", "user", "restart", "build"];
const MAPPING = ["environment", "labels", "healthcheck", "deploy"];
const CONCAT = ["ports", "expose", "dns", "dns_search", "tmpfs"];
const MOUNTS = ["volumes", "devices"];
const target = (m) => m.split(":")[1];

function mergeService(base, over) {
  const out = JSON.parse(JSON.stringify(base));
  for (const [k, v] of Object.entries(over)) {
    if (v && v.reset) { delete out[k]; continue; }                 // !reset
    if (v && v.override) { out[k] = v.value; continue; }           // !override
    if (SINGLE.includes(k) || !(k in out)) out[k] = v;
    else if (MAPPING.includes(k)) out[k] = { ...out[k], ...v };
    else if (CONCAT.includes(k)) out[k] = [...new Set([...out[k], ...v])];
    else if (MOUNTS.includes(k)) {
      const byTarget = new Map(out[k].map((m) => [target(m), m]));
      for (const m of v) byTarget.set(target(m), m);
      out[k] = [...byTarget.values()];
    } else out[k] = v;
  }
  return out;
}

const base = {
  image: "ghcr.io/acme/api:sha-3f9a1c2",
  environment: { SPRING_PROFILES_ACTIVE: "prod", LOG_LEVEL: "info" },
  ports: ["8080:8080"],
  volumes: ["logs:/var/log/app"],
};
const dev = {
  build: "./api",
  environment: { LOG_LEVEL: "debug" },
  ports: ["5005:5005"],
  volumes: ["./logs:/var/log/app"],
};
console.log(mergeService(base, dev));
```

## Exercise: the CI override

Merge `ci` into `base` with the rules above (reuse the simulation code) and print the merged `environment`, `ports`
and `command`, one per line as `key=<JSON>`. `ci` uses `!reset` on `ports` (modelled as `{ reset: true }`), so the
key disappears; print `ports=undefined` in that case.

```js exercise id=compose-ci-merge
const SINGLE = ["image", "command", "entrypoint", "user", "restart", "build"];
const MAPPING = ["environment", "labels", "healthcheck", "deploy"];
const CONCAT = ["ports", "expose", "dns", "dns_search", "tmpfs"];
function mergeService(base, over) {
  // TODO: implement the merge rules (reset, single, mapping, concat)
  return base;
}
const base = {
  command: ["java", "-jar", "app.jar"],
  environment: { SPRING_PROFILES_ACTIVE: "prod", DB_HOST: "db" },
  ports: ["8080:8080", "127.0.0.1:5005:5005"],
};
const ci = {
  command: ["java", "-jar", "app.jar", "--spring.profiles.active=ci"],
  environment: { SPRING_PROFILES_ACTIVE: "ci" },
  ports: { reset: true },
};
const m = mergeService(base, ci);
for (const k of ["environment", "ports", "command"]) console.log(`${k}=${JSON.stringify(m[k])}`);
```

```text expect id=compose-ci-merge
environment={"SPRING_PROFILES_ACTIVE":"ci","DB_HOST":"db"}
ports=undefined
command=["java","-jar","app.jar","--spring.profiles.active=ci"]
```

```js solution id=compose-ci-merge
const SINGLE = ["image", "command", "entrypoint", "user", "restart", "build"];
const MAPPING = ["environment", "labels", "healthcheck", "deploy"];
const CONCAT = ["ports", "expose", "dns", "dns_search", "tmpfs"];
function mergeService(base, over) {
  const out = JSON.parse(JSON.stringify(base));
  for (const [k, v] of Object.entries(over)) {
    if (v && v.reset) { delete out[k]; continue; }
    if (SINGLE.includes(k) || !(k in out)) out[k] = v;
    else if (MAPPING.includes(k)) out[k] = { ...out[k], ...v };
    else if (CONCAT.includes(k)) out[k] = [...new Set([...out[k], ...v])];
    else out[k] = v;
  }
  return out;
}
const base = {
  command: ["java", "-jar", "app.jar"],
  environment: { SPRING_PROFILES_ACTIVE: "prod", DB_HOST: "db" },
  ports: ["8080:8080", "127.0.0.1:5005:5005"],
};
const ci = {
  command: ["java", "-jar", "app.jar", "--spring.profiles.active=ci"],
  environment: { SPRING_PROFILES_ACTIVE: "ci" },
  ports: { reset: true },
};
const m = mergeService(base, ci);
for (const k of ["environment", "ports", "command"]) console.log(`${k}=${JSON.stringify(m[k])}`);
```

## Exercise: which watch action?

Write `watchAction(file)` for a Next.js service: anything under `src/` or `public/` -> `sync`; `package.json` or
`package-lock.json` -> `rebuild`; `next.config.js` -> `sync+restart`; anything else -> `ignore`.

```js exercise id=watch-action
function watchAction(file) {
  // TODO
  return "ignore";
}
for (const f of ["src/app/page.tsx", "package-lock.json", "next.config.js", "README.md", "public/logo.svg"])
  console.log(`${f} -> ${watchAction(f)}`);
```

```text expect id=watch-action
src/app/page.tsx -> sync
package-lock.json -> rebuild
next.config.js -> sync+restart
README.md -> ignore
public/logo.svg -> sync
```

```js solution id=watch-action
function watchAction(file) {
  if (file.startsWith("src/") || file.startsWith("public/")) return "sync";
  if (file === "package.json" || file === "package-lock.json") return "rebuild";
  if (file === "next.config.js") return "sync+restart";
  return "ignore";
}
for (const f of ["src/app/page.tsx", "package-lock.json", "next.config.js", "README.md", "public/logo.svg"])
  console.log(`${f} -> ${watchAction(f)}`);
```

## Interview check

**Q: compose.yaml publishes 8080 and the override adds 5005. What ports does the merged service publish?**
> Both. `ports` is concatenated across files, not replaced. To drop the base list use `ports: !reset []`, or
> `!override` to replace it with exactly the override's list. `docker compose config` shows the result.

**Q: You ran `docker compose -f compose.yaml -f compose.ci.yaml up` and the dev bind mounts disappeared. Why?**
> `compose.override.yaml` is loaded automatically only when no `-f` is given. With explicit files only those files are
> merged, which is usually what CI wants.

**Q: include vs extends vs multiple -f files?**
> `-f` layers environments over one project and merges silently. `extends` reuses one service's definition.
> `include` imports another sub-application as a unit, keeps its relative paths and `.env`, and fails on name
> conflicts instead of merging them, which suits files owned by different teams.

**Q: Why use `develop.watch` instead of bind-mounting the source?**
> Sync copies files into the container built from the image, so `node_modules` and native modules stay the
> container's, there are no UID/ownership issues and no slow cross-OS file sharing. `rebuild` handles dependency
> changes, which a bind mount cannot.

**Q: How do you run a Compose stack reliably in CI?**
> Unique `COMPOSE_PROJECT_NAME` per job, healthchecks plus `up -d --wait` instead of sleeps, run tests with
> `compose run --rm`, collect logs, and always `down -v --remove-orphans` so parallel jobs and disks stay clean.
