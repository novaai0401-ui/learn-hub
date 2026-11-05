---
title: Conway's law and Team Topologies
description: Architecture mirrors communication; the four team types and three interaction modes.
minutes: 11
objectives:
  - State Conway's law and the inverse manoeuvre
  - Name team types and interaction modes
  - Spot cognitive overload
---

## Explain it like I'm 10

Conway's law says that systems end up shaped like the communication structure of the organisation that builds them. Team Topologies is a model with four types of teams and three ways they interact, used to design teams and architecture together.

Think of a group project where four friends each write one chapter without talking. The book will have four very separate chapters. If you want a book with a different shape, you have to change how the friends work together.

Tiny example: a company with a frontend team, a backend team and a database team tends to build three layers that need every team for every feature. Reorganising into stream-aligned teams for Checkout, Search and Accounts tends to produce those three services. A platform team then offers shared tools as a self-service product.

Words to know:
- **Conway's law**: system design mirrors organisational communication.
- **Stream-aligned team**: owns a flow of business change end to end.
- **Platform team**: provides internal services and tools to other teams.
- **Enabling team**: helps other teams learn new skills.
- **Complicated-subsystem team**: owns a part needing deep specialist knowledge.
- **Interaction modes**: collaboration, X-as-a-Service, and facilitating.
- **Inverse Conway manoeuvre**: shaping teams to get the architecture you want.

## Conway

Melvin Conway, 1968: organisations design systems that copy their communication structures. **Inverse Conway:** shape teams for the architecture you want.

**Team Topologies** (Skelton and Pais). Four types: stream-aligned, platform, enabling, complicated-subsystem. Three modes: collaboration, X-as-a-Service, facilitating. Central idea: limit **cognitive load**. Amazon's "two-pizza teams" fit the same reasoning: "you build it, you run it".

```python run
owners = {"order": ["a"], "pay": ["a", "b"], "mail": []}
for s, t in owners.items():
    print(s, "ok" if len(t) == 1 else "problem")
```

```python exercise id=load
# Team a owns services with these complexity points. Print teams over 10 points.
teams = {"a": [4, 4, 4], "b": [3, 2], "c": [8, 3]}
print("TODO")
```
```text expect id=load
a
c
```
```python solution id=load
teams = {"a": [4, 4, 4], "b": [3, 2], "c": [8, 3]}
for t, pts in teams.items():
    if sum(pts) > 10:
        print(t)
```

Ownership as code is language-neutral, but every service in any language should publish it:

**TypeScript (Node)**
```ts
app.get("/info", (_q, r) => r.json({ team: "checkout", repo: "orders" }));
```
**Java (Spring Boot)**
```yaml
management.info.env.enabled: true
info.team: checkout
```
**Python (FastAPI)**
```python
@app.get("/info")
async def info(): return {"team": "checkout"}
```
**Go**
```go
mux.HandleFunc("GET /info", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte(`{"team":"checkout"}`)) })
```

## Making it concrete

Inverse Conway in practice: before splitting checkout from catalog, give each its own team and on-call, then let the code follow. A reorg without a boundary, or a boundary without a reorg, reverts.

Measure team fit: the share of dependencies crossing teams, how often a change needs two teams (DORA's lead time shows the delay), and on-call load per team. A catalogue such as Backstage records owner, tier, runbook and dependencies. microservices.io even lists Service per team as a boundary pattern.

```python exercise id=cross
# Print the share of service dependencies that cross team lines, to 2 decimals.
owner = {"order": "a", "stock": "a", "pay": "b", "mail": "c"}
deps = [("order", "pay"), ("order", "stock"), ("mail", "order")]
print("TODO")
```
```text expect id=cross
0.67
```
```python solution id=cross
owner = {"order": "a", "stock": "a", "pay": "b", "mail": "c"}
deps = [("order", "pay"), ("order", "stock"), ("mail", "order")]
print(f"{sum(owner[a] != owner[b] for a, b in deps) / len(deps):.2f}")
```

Lead-level points: a complicated-subsystem team suits a rare specialism such as a pricing engine; collaboration mode should be time-boxed; moving a team between modes is a planned event.

## Interview check

**Q: Why do services fail without team change?**
> The old communication lines reassert themselves, giving a distributed monolith.

**Q: What does a platform team deliver?**
> A self-service product that reduces stream teams' load.

**Q: Enabling team's purpose?**
> Temporarily coaches others, and does not own their work.

**Q: Service with no clear owner?**
> Assign one before anything else: unowned services rot.

**Q: How many services per team?**
> No number; limit by cognitive load and on-call.
