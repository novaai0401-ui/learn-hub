---
title: Port publishing and conflicts
description: The -p syntax, binding to 0.0.0.0 vs 127.0.0.1, why published ports bypass ufw, and a checker for port-mapping conflicts.
minutes: 13
objectives:
  - Read and write every -p form including IP, protocol and ranges
  - Explain the firewall implications of publishing on 0.0.0.0
  - Detect host-port conflicts across containers, IPs and protocols
---

## Explain it like I'm 10

A container's ports are private by default. Publishing a port connects a port on the host to a port in the container so outside users can reach it. Where you bind it decides who can reach it.

Think of a house with many internal rooms. Publishing a port is fitting a doorbell on the front door that rings in a chosen room. Binding to 0.0.0.0 puts the doorbell on the street, so anyone can ring. Binding to 127.0.0.1 puts it inside the house, so only family can ring.

Tiny example: -p 8080:3000 sends host port 8080 to container port 3000. -p 127.0.0.1:5432:5432 lets only the host itself reach Postgres. Two containers cannot both publish host port 8080 on the same address. Docker adds its own firewall rules, so a published port can be reachable even if a ufw firewall rule says no.

**Words to know**
- **Port**: a numbered door for network traffic on a machine.
- **Publish (-p)**: map a host port to a container port.
- **host:container**: the order of the -p mapping.
- **0.0.0.0**: all network interfaces, reachable from outside.
- **127.0.0.1**: localhost, reachable only from the same machine.
- **Port conflict**: two mappings trying to use the same host port and address.
- **ufw / iptables**: Linux firewall tools; Docker's rules can bypass ufw.

## Syntax

```bash
-p 8080:3000              # host 0.0.0.0:8080 (and [::]:8080) -> container 3000/tcp
-p 127.0.0.1:5432:5432    # loopback only: reachable from the host, not the LAN
-p 5353:53/udp            # UDP
-p 3000                   # random host port -> 3000
-p 9000-9002:9000-9002    # range
-P                        # every EXPOSEd port to a random host port
docker port web           # show mappings
```

Sample output:

```text
3000/tcp -> 0.0.0.0:8080
3000/tcp -> [::]:8080
```

**Security gotcha:** Docker programs iptables `DOCKER` chains ahead of ufw/firewalld's INPUT rules, so
`-p 5432:5432` exposes the database to the whole network even if `ufw deny 5432` is set. Bind dev databases to
`127.0.0.1`. In Compose: `ports: ["127.0.0.1:5432:5432"]`.

**The app must listen on 0.0.0.0 inside the container.** A server bound to `127.0.0.1` in the container is
unreachable through the mapping (common with Vite dev servers: use `--host`; and Next standalone: `HOSTNAME=0.0.0.0`).

## Conflict rules

Two mappings conflict when they use the **same host port and protocol** and their host IPs overlap:
`0.0.0.0` overlaps with every IPv4 address; two different specific IPs do not overlap; TCP and UDP never conflict.
The error is `Bind for 0.0.0.0:8080 failed: port is already allocated`. Container ports never conflict with each
other across containers (separate namespaces).

## Simulation: conflict checker

```js setup
function parsePort(spec) {
  let proto = "tcp";
  if (spec.includes("/")) [spec, proto] = spec.split("/");
  const parts = spec.split(":");
  let ip = "0.0.0.0", host, container;
  if (parts.length === 3) [ip, host, container] = parts;
  else if (parts.length === 2) [host, container] = parts;
  else [container] = parts;
  return { ip, host: host ? Number(host) : null, container: Number(container), proto };
}
function ipOverlap(a, b) { return a === b || a === "0.0.0.0" || b === "0.0.0.0"; }
function checkConflicts(containers) {
  const taken = []; const out = [];
  for (const [name, specs] of containers) {
    for (const s of specs) {
      const p = parsePort(s);
      if (p.host === null) { out.push(`${name} ${s}: OK (ephemeral host port)`); continue; }
      const clash = taken.find((t) => t.host === p.host && t.proto === p.proto && ipOverlap(t.ip, p.ip));
      if (clash) out.push(`${name} ${s}: CONFLICT with ${clash.name} (${clash.ip}:${clash.host}/${clash.proto})`);
      else { taken.push({ ...p, name }); out.push(`${name} ${s}: OK`); }
    }
  }
  return out;
}
```

```js run
checkConflicts([
  ["web", ["8080:3000"]],
  ["admin", ["127.0.0.1:8080:3000"]],
  ["dns", ["53:53/udp", "53:53/tcp"]],
  ["api", ["3000"]],
]).forEach((l) => console.log(l));
```

Simplified: IPv6 bindings and the userland proxy are not modelled.

## Exercise: a compose stack's ports

Run `checkConflicts` on this stack and print only the CONFLICT lines.

```js exercise id=port-conflicts
const stack = [
  ["postgres", ["127.0.0.1:5432:5432"]],
  ["pg-replica", ["127.0.0.2:5432:5432"]],
  ["pgadmin", ["5432:80"]],
  ["web", ["3000:3000", "9229:9229"]],
  ["storybook", ["6006:6006", "3000:6006"]],
  ["statsd", ["8125:8125/udp"]],
  ["metrics", ["8125:9102"]],
];
// TODO
```

```text expect id=port-conflicts
pgadmin 5432:80: CONFLICT with postgres (127.0.0.1:5432/tcp)
storybook 3000:6006: CONFLICT with web (0.0.0.0:3000/tcp)
```

```js solution id=port-conflicts
const stack = [
  ["postgres", ["127.0.0.1:5432:5432"]],
  ["pg-replica", ["127.0.0.2:5432:5432"]],
  ["pgadmin", ["5432:80"]],
  ["web", ["3000:3000", "9229:9229"]],
  ["storybook", ["6006:6006", "3000:6006"]],
  ["statsd", ["8125:8125/udp"]],
  ["metrics", ["8125:9102"]],
];
checkConflicts(stack).filter((l) => l.includes("CONFLICT")).forEach((l) => console.log(l));
```

## Interview check

**Q: `-p 8080:3000` works but `curl localhost:8080` hangs or resets. What do you check?**
> That the app listens on `0.0.0.0` (not 127.0.0.1) inside the container, the container port is the one the app uses,
> and `docker port` shows the mapping.

**Q: Why did publishing Postgres expose it despite ufw?**
> Docker inserts NAT/forwarding rules that are evaluated before ufw's INPUT chain. Bind to 127.0.0.1, use the
> `DOCKER-USER` chain for filtering, or do not publish at all and use an internal network.

**Q: Do two containers both listening on 3000 conflict?**
> Not inside: each has its own network namespace. They conflict only if both publish the same host IP/port/protocol.

**Q: What does EXPOSE + `-P` do?**
> Publishes every EXPOSEd port to a random ephemeral host port, shown by `docker port`.

**Q: Does Kubernetes use port publishing?**
> No. Pods get routable IPs from the CNI; Services, Ingress and Routes handle exposure. `hostPort` exists but is
> discouraged.
