---
title: Chaos and resilience testing
description: Hypothesis-driven experiments, fault injection, load tests and game days.
minutes: 12
objectives:
  - Design a chaos experiment
  - Inject faults through a mesh and in tests
  - Find a capacity limit with a load test
---

## Explain it like I'm 10

Chaos engineering means breaking things on purpose, in a controlled way, to find weaknesses before real outages do. Each experiment starts with a hypothesis and measures what happens. Load tests and game days are related practices.

Think of a fire drill. You do not wait for a real fire to find out the back door is blocked. You plan the drill, predict "everyone will be outside in 3 minutes", ring the bell, time it, and fix what went wrong.

Tiny example: hypothesis: "If one of three Payments pods dies, checkout success stays above 99.5 percent." Kill one pod during low traffic, with a stop button ready. Result: success drops to 97 percent because retries are not configured. Fix it, then run again. Fault injection can also add 300 ms delays or return errors.

Words to know:
- **Chaos engineering**: controlled experiments that inject failures.
- **Hypothesis**: a prediction about how the system will behave.
- **Steady state**: normal measured behaviour to compare against.
- **Fault injection**: deliberately adding errors or delays.
- **Blast radius**: how much of the system an experiment can affect.
- **Load test**: pushing traffic to see how the system copes.
- **Game day**: a planned team exercise simulating an incident.

## Method

From Netflix's Principles of Chaos: define steady state as a measurable output, hypothesise it holds, inject a real-world event, and try to disprove it. Limit the blast radius, have an abort condition on the SLO, and automate once it is safe. Start in staging, end in production. Tools: Chaos Mesh, LitmusChaos, AWS FIS, and Istio fault injection.

What to inject: instance death, latency on one dependency (usually more revealing than an outage), DNS failure, a full disk, clock skew, a zone failure.

**Game day:** a planned exercise where people and runbooks are tested too.

**Load tests** (k6, Gatling, Locust): baseline, stress to find the knee, soak for leaks, spike for autoscaling. Test with realistic data, as a cache-friendly test proves little.

```python run
def steady(rate):
    return rate >= 0.995
print(steady(0.998))
print(steady(0.97))
```

```python exercise id=latency
# Inject latency to a dependency. A caller has a timeout of 300 ms and falls back on timeout.
# Print the served mode for each injected latency.
for_ms = [100, 299, 300, 900]
print("TODO")
```
```text expect id=latency
100 live
299 live
300 fallback
900 fallback
```
```python solution id=latency
for_ms = [100, 299, 300, 900]
for ms in for_ms:
    print(ms, "live" if ms < 300 else "fallback")
```

```python exercise id=knee
# Load test results (rps, p99 ms). Find the highest rps with p99 <= 300.
runs = [(100, 40), (200, 60), (400, 120), (800, 290), (1000, 900)]
print("TODO")
```
```text expect id=knee
800
```
```python solution id=knee
runs = [(100, 40), (200, 60), (400, 120), (800, 290), (1000, 900)]
print(max(r for r, p in runs if p <= 300))
```

## Fault injection

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: stock }
spec:
  hosts: [stock]
  http:
    - fault:
        delay: { percentage: { value: 10 }, fixedDelay: 2s }
        abort: { percentage: { value: 1 }, httpStatus: 503 }
      route: [{ destination: { host: stock } }]
```
In tests, inject at the client with a stub:

**TypeScript (Node, nock)**
```ts
nock("http://stock").get("/s/1").delay(2000).reply(200, {});
```
**Java (Spring Boot, WireMock)**
```java
stubFor(get("/s/1").willReturn(ok().withFixedDelay(2000)));
```
**Python (FastAPI, respx)**
```python
respx.get("http://stock/s/1").mock(side_effect=httpx.ConnectTimeout)
```
**Go (httptest)**
```go
srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
    time.Sleep(2 * time.Second) // only in a test, to trigger the client timeout
}))
```

## Interview check

**Q: What makes chaos different from breaking things?**
> A hypothesis, a measured steady state, a small blast radius and an abort condition.

**Q: Which fault finds most bugs?**
> Added latency. Outages fail fast, whereas slowness exhausts threads and exposes missing timeouts.

**Q: Must it run in production?**
> That is the goal, since only there are the traffic and config real. Build up to it, once fallbacks work in staging.

**Q: Why a soak test?**
> It reveals leaks and slow growth, such as connection or memory leaks, that a short run misses.

**Q: What is a game day for?**
> Testing people and process as well as systems: paging, runbooks, failover steps.
