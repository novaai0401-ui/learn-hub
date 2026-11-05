---
title: The twelve-factor app
description: All twelve factors, what each prevents, and config and shutdown in four languages.
minutes: 13
objectives:
  - Recite the factors and their purpose
  - Load config from the environment and fail fast
  - Implement graceful shutdown
---

## Explain it like I'm 10

The Twelve-Factor App is a list of twelve habits for building services that are easy to deploy, scale and run in the cloud. Each habit prevents a common problem.

Think of twelve rules for running a food truck that can be cloned anywhere: keep the recipe in one book, list every ingredient you need, keep the address and prices on a card you can swap, never store food in the truck overnight, and be able to close the hatch quickly and cleanly.

Tiny example: instead of hard-coding the database password, the service reads DATABASE_URL from an environment variable, so the same build runs in test and production. When it gets a stop signal, it finishes current requests and exits within seconds, so platforms can move it freely.

Words to know:
- **Codebase**: one code repository per app, deployed many times.
- **Dependencies**: libraries the app declares explicitly.
- **Config**: settings that vary by environment, stored in the environment.
- **Backing service**: an attached resource like a database or queue.
- **Stateless process**: keeps no local data between requests.
- **Disposability**: starting fast and shutting down gracefully.
- **Dev/prod parity**: keeping test and production as similar as possible.

## The factors

| # | Factor | Why |
|---|---|---|
| 1 | One codebase, many deploys | Same artefact lineage |
| 2 | Explicit dependencies | No implicit system tools |
| 3 | Config in environment | Same build everywhere |
| 4 | Backing services as attached resources | Swap by URL |
| 5 | Separate build, release, run | Immutable releases, rollback |
| 6 | Stateless processes | Any instance can die |
| 7 | Port binding | Self-contained service |
| 8 | Concurrency via processes | Scale out |
| 9 | Disposability | Fast start, graceful stop |
| 10 | Dev/prod parity | Fewer surprises |
| 11 | Logs as event streams | Stdout, platform ships them |
| 12 | Admin processes as one-offs | Migrations run in same release |

Modern additions: telemetry, API first, and secrets through a manager rather than plain env where possible.

Kubernetes shutdown is what catches people: on SIGTERM, stop taking new work, finish in-flight, exit before `terminationGracePeriodSeconds` (30 s default), or SIGKILL arrives.

```python run
env = {"DB_URL": "postgres://db", "PORT": "8080"}
def load(e, required):
    missing = [k for k in required if k not in e]
    if missing:
        raise SystemExit("missing: " + ",".join(missing))
    return {"db": e["DB_URL"], "port": int(e["PORT"])}
print(load(env, ["DB_URL", "PORT"]))
```

```python exercise id=drain
# Graceful drain: after "SIGTERM" reject new work; in-flight jobs still finish.
events = ["req1", "req2", "SIGTERM", "req3"]
print("TODO")
```
```text expect id=drain
served req1
served req2
draining
rejected req3
```
```python solution id=drain
events = ["req1", "req2", "SIGTERM", "req3"]
draining = False
for e in events:
    if e == "SIGTERM":
        draining = True
        print("draining")
    elif draining:
        print("rejected", e)
    else:
        print("served", e)
```

**TypeScript (Node)**
```ts
const server = app.listen(Number(process.env.PORT ?? 8080));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
```
**Java (Spring Boot)**
```yaml
server.shutdown: graceful   # the default since Spring Boot 3.4
spring.lifecycle.timeout-per-shutdown-phase: 20s
spring.datasource.url: ${DB_URL}
```
**Python (FastAPI)**
```python
class Settings(BaseSettings):
    db_url: str          # raises at startup if DB_URL is unset
@asynccontextmanager
async def lifespan(app):  # uvicorn handles SIGTERM, then this exit code runs
    yield
    await pool.close()
```
**Go**
```go
ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM)
defer stop()
go srv.ListenAndServe()
<-ctx.Done()
sctx, c := context.WithTimeout(context.Background(), 20*time.Second); defer c()
srv.Shutdown(sctx)
```

## Interview check

**Q: Why config in env rather than per-environment builds?**
> So one immutable artefact moves through environments, and what you tested is what you run.

**Q: What does stateless mean exactly?**
> No state needed across requests lives in the process. Sessions and files go to backing services.

**Q: Why might a pod drop requests during rollout?**
> Endpoint removal and SIGTERM race. Add a short preStop delay, then drain.

**Q: Are env vars good for secrets?**
> Acceptable but leaky through dumps and logs. Prefer a secrets manager, mounted files, short-lived credentials.

**Q: Where do migrations run?**
> As one-off admin jobs from the same release, not on every instance start, and backward compatible.
