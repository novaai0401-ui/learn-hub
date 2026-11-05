---
title: Burn-rate alerts and incident response
description: Multiwindow, multi-burn-rate alerting, runbooks, roles and post-mortems.
minutes: 13
objectives:
  - Build multiwindow burn-rate alerts
  - Run an incident with clear roles
  - Write an action-oriented post-mortem
---

## Explain it like I'm 10

Alerts should wake people only for problems that really hurt users. Multiwindow, multi-burn-rate alerts based on SLOs do that well. When an incident happens, clear roles, runbooks and blameless post-mortems help teams fix it and learn.

Think of a smoke alarm. One that beeps whenever you make toast gets ignored. A good one checks both "lots of smoke right now" and "smoke for a while", so it rings for real fires. When it rings, the family already knows who calls the fire brigade and who gets everyone outside.

Tiny example: page someone if the burn rate is above 14.4 over both the last hour and the last 5 minutes (fast and real). Open a ticket if it is above 1 over both the last 3 days and the last 6 hours (slow leak). During an incident, one person leads, one communicates, others fix. Afterwards, a post-mortem lists causes and actions, without blame.

Words to know:
- **Alert**: an automatic notification of a problem.
- **Page**: an urgent alert that wakes the on-call person.
- **Multiwindow, multi-burn-rate**: requiring a high burn over a long and a short window.
- **Runbook**: step-by-step instructions for handling an alert.
- **Incident commander**: the person coordinating the response.
- **Post-mortem**: a written review after an incident.
- **Good/valid SLI**: good events divided by valid events.

## Why one threshold fails

A single threshold is either noisy or slow. Google's SRE Workbook recommends several burn rates, each with a long window to prove significance and a short one to confirm it is still happening, so alerts clear soon after recovery. For a 99.9% SLO over 30 days:

| Severity | Long | Short | Burn rate | Budget used |
|---|---|---|---|---|
| Page | 1 h | 5 min | 14.4 | 2% |
| Page | 6 h | 30 min | 6 | 5% |
| Ticket | 3 d | 6 h | 1 | 10% |

Burn rate × window ÷ SLO period = budget consumed. 14.4 × 1 h ÷ 720 h = 2%.

```python run
for burn, hours in [(14.4, 1), (6, 6), (1, 72)]:
    print(burn, hours, f"{burn * hours / 720:.0%}")
```

```python exercise id=window
# Fire only if BOTH windows exceed the threshold. Error budget rate is 0.001.
# Print the burn rates and the decision for each (long_err, short_err) at threshold 14.4.
samples = [(0.02, 0.02), (0.02, 0.0005), (0.005, 0.03)]
print("TODO")
```
```text expect id=window
20.0 20.0 page
20.0 0.5 no
5.0 30.0 no
```
```python solution id=window
samples = [(0.02, 0.02), (0.02, 0.0005), (0.005, 0.03)]
for l, s in samples:
    a, b = round(l / 0.001, 1), round(s / 0.001, 1)
    print(a, b, "page" if a >= 14.4 and b >= 14.4 else "no")
```

Row 2 is an incident already over. Row 3 is a blip that has not burned enough budget.

## Incident response

Roles: **incident commander** (coordinates, does not debug), **operations lead**, **communications lead**. Order: declare early, mitigate first (roll back, shift traffic, shed), then diagnose. Keep a timeline. Track MTTD and MTTR, though they vary too much to compare between incidents.

Every page needs a runbook link and must be actionable; otherwise delete it. Alert on symptoms, and use causes (disk filling) as tickets unless they are urgent. A **blameless post-mortem** states impact, timeline, contributing factors and owned actions with dates. "Be more careful" is not an action.

## Instrumenting a good/valid SLI

```promql
sum(rate(http_requests_total{code=~"5.."}[1h])) / sum(rate(http_requests_total[1h])) > (14.4 * 0.001)
and
sum(rate(http_requests_total{code=~"5.."}[5m])) / sum(rate(http_requests_total[5m])) > (14.4 * 0.001)
```
**TypeScript (prom-client)**
```ts
const reqs = new Counter({ name: "http_requests_total", help: "requests", labelNames: ["code"] });
reqs.inc({ code: res.statusCode });
```
**Java (Spring Boot, Micrometer)**
```java
registry.counter("http.requests", "code", String.valueOf(status)).increment();
```
**Python (FastAPI, prometheus_client)**
```python
REQS = Counter("http_requests", "requests", ["code"])  # exposed as http_requests_total
REQS.labels(code=str(status)).inc()
```
**Go**
```go
reqs := promauto.NewCounterVec(prometheus.CounterOpts{Name: "http_requests_total"}, []string{"code"})
reqs.WithLabelValues(strconv.Itoa(status)).Inc()
```

## Interview check

**Q: Why two windows?**
> The long one shows real budget burn, the short one shows it is still going, so the alert resets quickly.

**Q: What should page a human?**
> User-visible SLO burn that needs action now. Everything else is a ticket or a dashboard.

**Q: Low-traffic services and burn rate?**
> One failure is a huge percentage. Use synthetic traffic, longer windows, or group services.

**Q: Incident commander's job?**
> Coordinate, decide, communicate. Not to debug.

**Q: A team gets 50 pages a week. What do you do?**
> Delete or fix each noisy alert, move causes to tickets, and pause features until load is sane. On-call load is a reliability risk.
