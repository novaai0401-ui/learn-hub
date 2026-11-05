---
title: depends_on with healthchecks, profiles and env files
description: Start ordering that waits for readiness, one-shot migration services, optional services with profiles, and the precedence of env_file, environment and .env interpolation.
minutes: 15
objectives:
  - Use depends_on conditions service_started, service_healthy and service_completed_successfully
  - Simulate start ordering for a dependency graph with health gates
  - Explain interpolation (.env) vs container environment (env_file, environment) and their precedence
---

## Explain it like I'm 10

Compose can start services in order and even wait until one is truly ready. Profiles let you turn optional services on or off. And there are two different ways settings reach containers, which people often mix up.

Think of a play. The actor should not walk on until the stage lights are actually on, not just plugged in (waiting for healthy). Some scenes only happen in the long version (profiles). Then there is the script's blanks, filled in before printing (.env interpolation), versus notes handed to an actor backstage (environment).

Tiny example: api has depends_on db with condition service_healthy, so it waits for Postgres's healthcheck. A migrate service runs once and exits, and api waits for service_completed_successfully. A mailpit service with profile tools only starts with --profile tools. ${TAG} in the file is filled from .env; env_file passes variables into the container.

**Words to know**
- **depends_on**: start order between services.
- **service_healthy**: wait until a dependency's healthcheck passes.
- **service_completed_successfully**: wait until a one-shot service exits with 0.
- **Profile**: a label to include optional services.
- **Interpolation**: replacing ${VAR} in the compose file itself.
- **.env file**: values used for interpolation.
- **environment / env_file**: variables passed into the container.

## depends_on: order vs readiness

Short form `depends_on: [db]` only waits for the db **container to start**, not for Postgres to accept connections.
Long form waits for conditions:

```yaml
services:
  db:
    image: postgres:17
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d shop"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 10s
  migrate:
    image: ghcr.io/acme/api:sha-3f9a1c2
    command: ["java", "-jar", "app.jar", "--spring.profiles.active=migrate"]
    depends_on:
      db: { condition: service_healthy }
  api:
    image: ghcr.io/acme/api:sha-3f9a1c2
    depends_on:
      db: { condition: service_healthy }
      migrate: { condition: service_completed_successfully }
  web:
    build: ./web
    depends_on:
      api: { condition: service_started, restart: true }   # restart web when api is restarted
  mailpit:
    image: axllent/mailpit
    profiles: [tools]
```

* `service_completed_successfully` is for one-shot jobs (migrations, seeding): exit code 0 required.
* Kubernetes has no depends_on: apps must **retry connections** anyway, and init containers fill the migration role.
  Design the app to tolerate the DB being late; Compose ordering is a convenience.

## Profiles

Services with `profiles` start only when the profile is active: `docker compose --profile tools up` or
`COMPOSE_PROFILES=tools,debug`. Services without profiles always start. Naming a profiled service explicitly
(`docker compose up mailpit`) starts it too.

## Environment: two different mechanisms

1. **Interpolation** of `${VAR}` in the YAML itself, from the shell environment, then the project `.env` file
   (or `--env-file`). Forms: `${VAR:-default}`, `${VAR:?error message}`.
2. **Container environment**: what the process sees, from `environment:` and `env_file:`.

Precedence for a container variable (highest first): `docker compose run -e`, `environment:` (after interpolation),
`env_file:`, then the image's `ENV`. The `.env` file does **not** reach containers unless referenced.

## Simulation: start order with health gates

```js setup
function startOrder(services, healthyAfter, exitsOk) {
  // services: { name: { deps: { dep: condition } } }; healthyAfter: { name: secondsAfterStart }
  // exitsOk: { name: secondsAfterStart when it exits 0 }. Each start takes 1s. Returns events sorted by time.
  const started = {}, ready = {}, events = [];
  const depReadyAt = (d, cond) => {
    if (!(d in started)) return Infinity;
    if (cond === "service_started") return started[d];
    if (cond === "service_healthy") return healthyAfter[d] === undefined ? Infinity : started[d] + healthyAfter[d];
    if (cond === "service_completed_successfully") return exitsOk[d] === undefined ? Infinity : started[d] + exitsOk[d];
  };
  let progress = true;
  while (progress) {
    progress = false;
    for (const [n, s] of Object.entries(services)) {
      if (n in started) continue;
      const deps = Object.entries(s.deps || {});
      const at = deps.reduce((m, [d, c]) => Math.max(m, depReadyAt(d, c)), 0);
      if (at === Infinity) continue;
      started[n] = at + 1; progress = true;
      events.push([started[n], `start ${n}`]);
      if (healthyAfter[n] !== undefined) events.push([started[n] + healthyAfter[n], `${n} healthy`]);
      if (exitsOk[n] !== undefined) events.push([started[n] + exitsOk[n], `${n} exited 0`]);
    }
  }
  for (const n of Object.keys(services)) if (!(n in started)) events.push([Infinity, `${n} blocked`]);
  return events.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).map(([t, e]) => `${t === Infinity ? "never" : "t=" + t} ${e}`);
}
const stack = {
  db: {},
  migrate: { deps: { db: "service_healthy" } },
  api: { deps: { db: "service_healthy", migrate: "service_completed_successfully" } },
  web: { deps: { api: "service_started" } },
};
```

```js run
startOrder(stack, { db: 8, api: 20 }, { migrate: 6 }).forEach((l) => console.log(l));
```

Simplified: Compose starts independent services in parallel and polls health on the healthcheck interval; times here
are idealised.

## Exercise: a failing migration

If `migrate` never exits 0 (omit it from `exitsOk`), which services are blocked? Print the `startOrder` lines.

```js exercise id=compose-blocked
// TODO
```

```text expect id=compose-blocked
t=1 start db
t=9 db healthy
t=10 start migrate
never api blocked
never web blocked
```

```js solution id=compose-blocked
startOrder(stack, { db: 8, api: 20 }, {}).forEach((l) => console.log(l));
```

## Exercise: resolve a container variable

Implement `containerEnv(key, layers)` with precedence `runE > environment > envFile > imageEnv`, where each layer is
an object. Print the resolved value for `LOG_LEVEL`, `PORT` and `TZ` (print `unset` if absent).

```js exercise id=env-precedence
const layers = {
  imageEnv: { PORT: "3000", LOG_LEVEL: "info" },
  envFile: { LOG_LEVEL: "debug", TZ: "UTC" },
  environment: { LOG_LEVEL: "warn" },
  runE: {},
};
function containerEnv(key, l) {
  // TODO
  return "unset";
}
for (const k of ["LOG_LEVEL", "PORT", "TZ", "NODE_ENV"]) console.log(`${k}=${containerEnv(k, layers)}`);
```

```text expect id=env-precedence
LOG_LEVEL=warn
PORT=3000
TZ=UTC
NODE_ENV=unset
```

```js solution id=env-precedence
const layers = {
  imageEnv: { PORT: "3000", LOG_LEVEL: "info" },
  envFile: { LOG_LEVEL: "debug", TZ: "UTC" },
  environment: { LOG_LEVEL: "warn" },
  runE: {},
};
function containerEnv(key, l) {
  for (const layer of [l.runE, l.environment, l.envFile, l.imageEnv]) if (key in layer) return layer[key];
  return "unset";
}
for (const k of ["LOG_LEVEL", "PORT", "TZ", "NODE_ENV"]) console.log(`${k}=${containerEnv(k, layers)}`);
```

## Interview check

**Q: Does `depends_on` wait for the database to be ready?**
> Only with the long form `condition: service_healthy` and a healthcheck on the db. The short form waits for the container
> to start. Apps should still retry connections, because orchestrators like Kubernetes give no ordering.

**Q: How do you run migrations before the API in Compose?**
> A one-shot `migrate` service depending on `db: service_healthy`, and the API depending on
> `migrate: service_completed_successfully`. In Kubernetes, an init container or a Job/Helm hook.

**Q: What are profiles for?**
> Optional services (debug tools, mail catchers, load generators) that start only when the profile is activated, so one
> file serves several workflows.

**Q: `.env` vs `env_file`?**
> `.env` feeds `${VAR}` interpolation in the compose file; it does not reach containers by itself. `env_file:` and
> `environment:` set the container's environment, with `environment:` winning.

**Q: How do you fail fast when a required variable is missing?**
> `${DB_PASSWORD:?DB_PASSWORD must be set}` makes `docker compose up`/`config` error out instead of silently using an empty value.
