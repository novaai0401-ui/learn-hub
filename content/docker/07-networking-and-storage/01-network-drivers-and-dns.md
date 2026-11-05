---
title: Network drivers and DNS between containers
description: Default vs user-defined bridge, host, none, overlay and macvlan, how veth pairs and NAT work, and Docker's embedded DNS at 127.0.0.11.
minutes: 15
objectives:
  - Explain how a bridge network connects containers with veth pairs and NAT
  - Know why containers on the default bridge cannot resolve each other by name
  - Choose host, none, overlay or macvlan for the right reasons
---

## Explain it like I'm 10

Containers need to talk to each other and the outside world. Docker networks connect them, and different drivers wire them in different ways. On user-made networks, containers can find each other by name.

Think of a school with corridors. A bridge network is a corridor where classrooms (containers) connect; each room has a door (a virtual cable) onto it. On your own corridor, there is a receptionist who knows every room by name. On the old default corridor, there is no receptionist, so you need room numbers.

Tiny example: on a user-defined network, the api container reaches the database at db:5432, because Docker's DNS at 127.0.0.11 answers "db". Traffic leaving to the internet is translated to the host's address (NAT). Host networking shares the host's network directly; none gives no network at all.

**Words to know**
- **Network driver**: the type of network: bridge, host, none, overlay or macvlan.
- **Bridge**: a virtual switch connecting containers on one host.
- **User-defined bridge**: a bridge you create, with name-based DNS.
- **veth pair**: a virtual cable joining a container to the bridge.
- **NAT**: rewriting addresses so containers can reach outside networks.
- **Embedded DNS (127.0.0.11)**: Docker's name server inside containers.
- **Overlay / macvlan**: networks across hosts, or giving containers their own LAN address.

## Bridge networking

```text
 host
 ├─ eth0 (192.168.1.10) ── iptables/nftables MASQUERADE for egress, DNAT for -p
 └─ docker0 / br-xxxx (172.18.0.1)   <- Linux bridge
       ├─ vethA <──> eth0 in container web (172.18.0.2)
       └─ vethB <──> eth0 in container api (172.18.0.3)
```

Each container gets its own network namespace with an `eth0` that is one end of a **veth pair**; the other end
plugs into a Linux bridge. Egress is NATed; ingress needs port publishing (next lesson).

## Default bridge vs user-defined bridge

| | default `bridge` | user-defined (`docker network create app`) |
|---|---|---|
| DNS by container name | **no** (only legacy `--link`) | **yes**, embedded DNS at `127.0.0.11` |
| Isolation | every container lands here by default | only containers you attach |
| Attach/detach live | no | `docker network connect/disconnect` |
| Network aliases | no | `--network-alias db` (round-robin across containers sharing an alias) |

Compose creates a user-defined network per project, which is why `postgres://db:5432` works there.

```bash
docker network create app
docker run -d --name db --network app -e POSTGRES_PASSWORD=dev postgres:17
docker run --rm --network app alpine:3.20 getent hosts db
```

Sample output:

```text
172.19.0.2      db
```

The embedded DNS resolves container names, service names and aliases on that network, and forwards everything else
to the host's resolvers.

## Other drivers

| Driver | What it does | Use |
|---|---|---|
| `host` | No network namespace: shares the host stack, `-p` is ignored | Max performance, many ports; Linux only (Docker Desktop added a beta in 4.34) |
| `none` | Only loopback | Batch jobs that must not touch the network |
| `overlay` | VXLAN across hosts | Docker Swarm services (Kubernetes uses CNI plugins instead) |
| `macvlan` / `ipvlan` | Container gets an address on the physical LAN | Legacy apps expecting L2 presence |
| `container:<id>` | Join another container's namespace | Sidecars, debugging (`nicolaka/netshoot`) |

`localhost` inside a container is the container itself. To reach a service on the host from a container use
`host.docker.internal` (Docker Desktop; on Linux add `--add-host=host.docker.internal:host-gateway`).

## Simulation: name resolution

```js setup
function makeDocker() {
  const nets = { bridge: { userDefined: false, members: {} } };
  return {
    create(name) { nets[name] = { userDefined: true, members: {} }; },
    run(name, ip, networks, aliases = []) { for (const n of networks) nets[n].members[name] = { ip, aliases }; },
    resolve(from, target) {
      for (const [nname, n] of Object.entries(nets)) {
        if (!n.members[from]) continue;
        if (!n.userDefined) continue;               // default bridge: no embedded DNS for names
        const ips = Object.entries(n.members).filter(([c, m]) => c === target || m.aliases.includes(target)).map(([, m]) => m.ip);
        if (ips.length) return `${target} -> ${ips.join(",")} (via ${nname})`;
      }
      return `${target}: NXDOMAIN (forwarded to host DNS)`;
    },
  };
}
```

```js run
const d = makeDocker();
d.run("legacy-a", "172.17.0.2", ["bridge"]);
d.run("legacy-b", "172.17.0.3", ["bridge"]);
d.create("app");
d.run("api-1", "172.18.0.2", ["app"], ["api"]);
d.run("api-2", "172.18.0.3", ["app"], ["api"]);
d.run("web", "172.18.0.4", ["app"]);
console.log(d.resolve("legacy-a", "legacy-b"));
console.log(d.resolve("web", "api"));
console.log(d.resolve("web", "legacy-a"));
```

Simplified: real DNS returns A records (round-robin order), honours `--dns-search`, and resolves across all networks
the caller is attached to.

## Exercise: connect a container to two networks

Attach `gateway` (IP `172.18.0.9`) to `app`, then create a network `data` with `pg` (`172.20.0.2`), and attach the
gateway there too (same container, give it IP `172.20.0.9`). Print `gateway` resolving `pg` and `web` resolving `pg`.

```js exercise id=two-nets
const d = makeDocker();
d.create("app");
d.run("web", "172.18.0.4", ["app"]);
// TODO
```

```text expect id=two-nets
pg -> 172.20.0.2 (via data)
pg: NXDOMAIN (forwarded to host DNS)
```

```js solution id=two-nets
const d = makeDocker();
d.create("app");
d.run("web", "172.18.0.4", ["app"]);
d.run("gateway", "172.18.0.9", ["app"]);
d.create("data");
d.run("pg", "172.20.0.2", ["data"]);
d.run("gateway", "172.20.0.9", ["data"]);
console.log(d.resolve("gateway", "pg"));
console.log(d.resolve("web", "pg"));
```

That is the network-segmentation pattern: the web tier cannot even resolve the database.

## Interview check

**Q: Why can't my two containers reach each other by name?**
> They are on the default bridge, which has no embedded DNS for names. Put them on a user-defined network (Compose does
> this automatically) and use the container or service name.

**Q: How does container networking work on a single host?**
> Each container has its own net namespace and a veth pair whose host end is attached to a Linux bridge; the host routes
> and NATs egress and uses DNAT rules (plus docker-proxy) for published ports.

**Q: When would you use host networking?**
> When NAT overhead or the number of ports matters (high-throughput proxies, many UDP ports) and you accept losing
> isolation and port remapping. Linux only in practice.

**Q: What is 127.0.0.11?**
> Docker's embedded DNS server inside each container on a user-defined network: resolves container names, service names
> and aliases, and forwards other queries to the host's configured resolvers.

**Q: How do you reach a database running on the host from a container?**
> `host.docker.internal` on Docker Desktop, or `--add-host=host.docker.internal:host-gateway` on Linux. `localhost`
> inside the container is the container itself.
