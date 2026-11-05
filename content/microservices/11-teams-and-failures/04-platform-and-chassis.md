---
title: Platform engineering and the service chassis
description: Golden paths, service templates, chassis libraries, service tiers and cost.
minutes: 12
objectives:
  - Explain chassis, template and sidecar options
  - Define production readiness
  - Reason about cost per service
---

## Explain it like I'm 10

When a company has many services, a platform team gives every team a well-paved road: templates, shared libraries and standard tools, so each new service starts with logging, metrics, health checks and security already built in.

Think of a kit for building a new classroom. Instead of every teacher wiring their own lights and fire alarms, the school hands out a ready box with lights, alarms and a door lock that already work. Teachers can still decorate as they like.

Tiny example: running "create-service orders" gives a repository with CI, a Dockerfile, a chassis library, and standard /healthz and /readyz endpoints. Service tiers decide how strict the rules are: tier 1 checkout must have on-call and SLOs; tier 3 internal tools can be lighter. Costs are tracked per service so teams see what they spend.

Words to know:
- **Golden path / paved road**: the recommended, supported way to build a service.
- **Service template**: a starter project for new services.
- **Chassis library**: shared code for logging, metrics, config and health.
- **Health endpoints**: standard URLs reporting liveness and readiness.
- **Service tier**: a level of importance that sets requirements.
- **Platform team**: the team that builds and runs these shared tools.

## Paved roads

Each new service repeats logging, metrics, health, config, tracing and CI. microservices.io calls the shared code a **Microservice chassis** and the copy-to-start repo a **Service Template**. A chassis is per language, which is part of why teams limit languages; a mesh moves network concerns out of it. **Externalized configuration** and a **Service deployment platform** are the neighbouring patterns.

A platform team ships this as a product: a **golden path** that is the easiest way but not forced. Measure adoption, as a mandate hides a bad product.

**Production readiness review:** owner, SLO, dashboards, alerts with runbooks, timeouts on all calls, load test, backups, on-call. Automate it as scorecards. **Tiers** set the bar: tier 0 stays up in a region failure; tier 3 can wait.

**Cost:** each service adds a minimum of replicas, sidecars, pipelines and on-call attention. Tag spend by team, as FinOps practice does, and merge services that do not earn their keep.

```python run
svc = {"orders": ["owner", "slo", "runbook", "timeouts"], "mail": ["owner"]}
need = ["owner", "slo", "runbook", "timeouts"]
for s, have in svc.items():
    print(s, f"{len(set(have) & set(need))}/{len(need)}")
```

```python exercise id=score
# Print services missing anything in the checklist, with the sorted missing items.
need = {"owner", "slo", "runbook"}
svc = {"orders": {"owner", "slo", "runbook"}, "mail": {"owner"}, "pay": {"slo", "owner"}}
print("TODO")
```
```text expect id=score
mail ['runbook', 'slo']
pay ['runbook']
```
```python solution id=score
need = {"owner", "slo", "runbook"}
svc = {"orders": {"owner", "slo", "runbook"}, "mail": {"owner"}, "pay": {"slo", "owner"}}
for s, have in svc.items():
    gap = sorted(need - have)
    if gap:
        print(s, gap)
```

## Standard health endpoints from the chassis

**TypeScript (Node)**
```ts
app.get("/healthz", (_q, r) => r.send("ok"));
app.get("/readyz", async (_q, r) => r.status((await db.ping()) ? 200 : 503).end());
```
**Java (Spring Boot)**
```yaml
management.endpoint.health.probes.enabled: true   # /actuator/health/liveness and /readiness
management.endpoints.web.exposure.include: health,info,prometheus
```
**Python (FastAPI)**
```python
@app.get("/healthz")
async def healthz(): return "ok"
```
**Go**
```go
mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) })
```

## Interview check

**Q: Chassis library or mesh?**
> The mesh handles network concerns across languages. A library still covers app concerns such as logging context and config.

**Q: Danger of a shared chassis?**
> A forced upgrade across all services is a distributed monolith at the library level. Keep it thin and versioned.

**Q: Should the golden path be mandatory?**
> No: make it the easy way, and require only outcomes such as SLOs and security controls.

**Q: How do you limit languages without a mandate?**
> Support tiers: full platform support for two or three stacks, and anything else owns its own tooling.

**Q: When do you merge services?**
> When they always deploy together, chat constantly, or cost more on-call than they give independence.
