---
title: Compose services, networks and volumes
description: The Compose Specification and docker compose v2, a full-stack file for Next.js, a Spring Boot API and Postgres, and the commands you use daily.
minutes: 14
objectives:
  - Write a compose.yaml with build, image, ports, environment, volumes and networks
  - Know the Compose v2 CLI and that the top-level version key is obsolete
  - Explain project names, default networks and service DNS
---

## Explain it like I'm 10

Docker Compose lets you describe several containers that work together, like a website, an API and a database, in one file, and start them with one command.

Think of a recipe card for a school play. It lists every actor (service), which stage door they use (ports), which room they share (network), and where props are stored (volumes). You say "start the play", and everyone takes their place.

Tiny example: compose.yaml has web (Next.js on port 3000), api (Spring Boot on 8080) and db (Postgres with a pgdata volume). docker compose up -d starts all three, and services on a shared network reach each other by name, so web calls http://api:8080. docker compose logs api shows the API's output. docker compose down stops and removes the containers and networks but keeps the volume.

**Words to know**
- **Docker Compose**: a tool for running multi-container apps from a file.
- **Compose Specification**: the standard format for compose files.
- **compose.yaml**: the file describing services, networks and volumes.
- **Service**: one container definition, possibly with several copies.
- **docker compose up / down**: start, or stop and remove, the stack.
- **Default network**: Compose puts services on a shared network where names resolve.
- **v2**: the current docker compose command built into Docker.

## Compose today

* **Compose v2** is a Docker CLI plugin: `docker compose` (space). The Python `docker-compose` v1 reached end of life in 2023.
* Files follow the **Compose Specification**; the top-level `version:` key is obsolete and ignored (v2 warns about it).
* Default file names: `compose.yaml` (preferred), `compose.yml`, `docker-compose.yaml`, `docker-compose.yml`.
* The **project name** (directory name, `-p`, or top-level `name:`) prefixes containers, networks and volumes.
* Compose creates a network `<project>_default`; every service resolves the others **by service name**.

```yaml
name: shop
services:
  web:
    build:
      context: ./web
      target: runtime
    ports: ["3000:3000"]
    environment:
      API_URL: http://api:8080          # service name as hostname
    depends_on: [api]
  api:
    image: ghcr.io/acme/api:sha-3f9a1c2
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
      SPRING_DATASOURCE_PASSWORD: ${DB_PASSWORD:?set DB_PASSWORD}
    deploy:
      resources:
        limits: { memory: 768m, cpus: "1.0" }
    networks: [front, back]
  db:
    image: postgres:17
    environment:
      POSTGRES_DB: shop
      POSTGRES_PASSWORD: ${DB_PASSWORD:?set DB_PASSWORD}
    volumes: ["pgdata:/var/lib/postgresql/data"]
    ports: ["127.0.0.1:5432:5432"]
    networks: [back]
networks:
  front: {}
  back: {}
volumes:
  pgdata: {}
```

Here `web` is only on `default`. Because `api` lists explicit networks (`front`, `back`) it is **not** on `default`,
so `web` cannot reach it. That is a deliberate bug for the exercise below; the fix is to put
`web` on `front`.

## Commands

```bash
docker compose up -d --build          # build if needed, create, start
docker compose ps
docker compose logs -f api
docker compose exec db psql -U postgres shop
docker compose run --rm api java -version   # one-off container
docker compose down                   # stop + remove containers and networks (volumes kept)
docker compose down -v                # ...and named volumes declared in the file
docker compose config                 # fully resolved file: interpolation, merges, profiles
docker compose watch                  # sync/rebuild on file changes (develop.watch section)
```

Multiple files merge left to right: `docker compose -f compose.yaml -f compose.ci.yaml up`. `compose.override.yaml`
is merged automatically when present.

## Simulation: who can reach whom?

```js setup
function reachability(services) {
  const nets = (s) => (s.networks && s.networks.length ? s.networks : ["default"]);
  const out = [];
  const names = Object.keys(services);
  for (const a of names) for (const b of names) {
    if (a === b) continue;
    const shared = nets(services[a]).filter((n) => nets(services[b]).includes(n));
    out.push(`${a} -> ${b}: ${shared.length ? "yes via " + shared.join(",") : "no"}`);
  }
  return out;
}
```

```js run
reachability({ web: {}, api: { networks: ["front", "back"] }, db: { networks: ["back"] } }).forEach((l) => console.log(l));
```

## Exercise: fix the networks

Change only `web`'s networks so that web reaches api, api reaches db, and web does **not** reach db. Print the
three relevant lines (web->api, api->db, web->db) in that order.

```js exercise id=compose-nets
const services = { web: {}, api: { networks: ["front", "back"] }, db: { networks: ["back"] } };
// TODO: fix services.web, then print the three lines
```

```text expect id=compose-nets
web -> api: yes via front
api -> db: yes via back
web -> db: no
```

```js solution id=compose-nets
const services = { web: { networks: ["front"] }, api: { networks: ["front", "back"] }, db: { networks: ["back"] } };
const lines = reachability(services);
for (const k of ["web -> api", "api -> db", "web -> db"]) console.log(lines.find((l) => l.startsWith(k + ":")));
```

## Interview check

**Q: How do Compose services find each other?**
> Compose puts services on a project network (user-defined bridge), and Docker's embedded DNS resolves each service name
> (and its replicas) to container IPs. Use `http://api:8080`, never `localhost`.

**Q: `docker-compose` vs `docker compose`?**
> v1 was a Python tool, end-of-life since 2023. v2 is the Go CLI plugin implementing the Compose Specification, invoked as
> `docker compose`. The `version:` field is obsolete.

**Q: Does `docker compose down` delete my database?**
> No; it removes containers and networks. `down -v` also removes named volumes declared in the file, which deletes the data.

**Q: How do you vary Compose between dev and CI?**
> Override files merged with multiple `-f` flags (or `compose.override.yaml`), profiles, and env-file interpolation.
> `docker compose config` shows the merged result.

**Q: Is Compose suitable for production?**
> For a single host with modest needs it can be. It has no multi-host scheduling, rolling updates or self-healing beyond
> restart policies, so teams on Kubernetes/OpenShift use Compose for local dev and integration tests only.
