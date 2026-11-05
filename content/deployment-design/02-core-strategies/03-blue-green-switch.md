---
title: Blue-green and the atomic switch
description: A state machine for blue-green cutover, where the switch actually happens, and the shared-state problems that are the real hard part.
minutes: 13
objectives:
  - Model blue-green as a guarded state machine
  - Name where the switch can live and the trade-offs
  - Explain what blue-green does not solve
---

## Explain it like I'm 10

Blue-green deployment means keeping two complete copies of your environment. Blue runs the current version, green gets the new one. When green is tested, you switch all traffic from blue to green in one move, and you can switch back if needed.

Think of two identical stages in a theatre. The audience watches stage blue while the crew sets up stage green behind a curtain. At the right moment the spotlight swings to green. If an actor forgets their lines, swing back to blue.

Tiny example: blue runs v1. Green is started with v2 and tested privately. The router or load balancer is changed to send traffic to green. Blue is kept for an hour in case you need to go back.

Where the picture stops working: both stages usually share the same database, so if v2 changes the data in a way v1 cannot read, switching back will not save you.

Words to know:
- **Blue / green**: the current and the new environment.
- **Cutover / switch**: moving traffic from one to the other.
- **Router / load balancer**: the component that decides where traffic goes.
- **Shared state**: databases, caches or queues both environments use.
- **State machine**: a set of allowed steps, like "deploy, verify, switch, retire".

## The idea

Run two full production environments. **Blue** serves users. Deploy to **green**, test it privately, then move traffic in one step. Blue stays as an instant rollback target until you trust green.

The switch can be a load balancer target group, a Kubernetes Service selector, a Gateway or Route weight, or DNS. **DNS is the weakest**, since TTLs are ignored by some resolvers and clients, so "instant" takes minutes or more. Prefer a layer you control.

```yaml
# Kubernetes: the cutover is one field
kind: Service
spec:
  selector: { app: cart, slot: green }   # was: blue
```

## What it does not solve

- **The database is shared.** Green's schema must work with blue, or rollback is fictional. See module 4.
- **Writes made on green** must be readable by blue after rollback.
- **Long-lived connections** such as WebSockets stay on blue until drained.
- **Sessions and caches.** Cold caches on green can stampede the database at the switch, so warm them first.
- **Queues and cron.** Two environments may consume the same queue or run the same job twice. Keep idle workers paused.
- **Cost.** Double capacity during cutover. You can scale up only for the release window.
- **Clients.** Browser tabs still run old JS against green's API. See the micro front-end notes in the CI/CD track.

## Simulation

```js run
let live = "blue";
const idle = () => live === "blue" ? "green" : "blue";
console.log("deploy v2 to", idle());
live = idle();
console.log("live:", live, "rollback target:", idle());
```

## Exercise: guarded cutover

```js exercise id=bg
// Commands: deploy:<v>, test:<pass|fail>, switch, rollback.
// deploy puts v on the idle slot and clears the tested state.
// switch only works if idle was deployed and test passed, else log "refused".
// switch makes idle live; afterwards test state is cleared.
// rollback swaps live back if a switch has happened, else "refused".
// After each command log `${live}=${version of live}`, or "refused".
function run(cmds) {
  const out = [];
  // TODO
  return out;
}
console.log(run(["deploy:v2", "switch", "test:fail", "switch", "test:pass", "switch", "rollback"]).join(" | "));
```

```text expect id=bg
blue=v1 | refused | blue=v1 | refused | blue=v1 | green=v2 | blue=v1
```

```js solution id=bg
function run(cmds) {
  const out = [];
  const slots = { blue: "v1", green: null };
  let live = "blue", passed = false, switched = false;
  const idle = () => (live === "blue" ? "green" : "blue");
  for (const c of cmds) {
    const [op, arg] = c.split(":");
    if (op === "deploy") { slots[idle()] = arg; passed = false; }
    else if (op === "test") { passed = arg === "pass"; }
    else if (op === "switch") {
      if (!slots[idle()] || !passed) { out.push("refused"); continue; }
      live = idle(); passed = false; switched = true;
    } else if (op === "rollback") {
      if (!switched) { out.push("refused"); continue; }
      live = idle(); switched = false;
    }
    out.push(`${live}=${slots[live]}`);
  }
  return out;
}
console.log(run(["deploy:v2", "switch", "test:fail", "switch", "test:pass", "switch", "rollback"]).join(" | "));
```

## Interview check

**Q: How long do you keep blue after the switch?**
> Until the risk window passes: at least one traffic cycle, including any batch jobs. After that it costs money, and rollback gets less meaningful as new data accumulates.

**Q: Rollback from green loses data, doesn't it?**
> Not if both share a compatible database. If green wrote in a new format, blue cannot read it, so use expand/contract and keep writes compatible.

**Q: Why avoid DNS for the switch?**
> TTLs are not honoured uniformly, so traffic moves slowly and unpredictably, and rollback is just as slow.

**Q: How do you test green before the switch?**
> Smoke tests through a private route, header-based routing, or shadow traffic, plus warm-up of caches and JIT.

**Q: Blue-green or canary for a payments API?**
> Canary with strong metrics, usually, because exposure is limited. Blue-green suits cases where mixed versions are unacceptable, and it can be combined: move traffic to green by weighted steps.
