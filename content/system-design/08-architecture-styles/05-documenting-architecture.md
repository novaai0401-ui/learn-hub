---
title: Documenting and evaluating architecture - C4, ADRs, ATAM-lite and NFRs
description: Communicating designs with the C4 model, recording decisions in ADRs, evaluating trade-offs with quality-attribute scenarios, and writing measurable NFRs.
minutes: 14
objectives:
  - Draw C4 context, container and component views
  - Write an ADR with context, decision, alternatives and consequences
  - Turn vague qualities into measurable NFRs and evaluate options with weighted scenarios
---

## Explain it like I'm 10

Good designs must be explained and remembered. This lesson covers C4 diagrams (pictures at four zoom levels), ADRs (short notes recording each big decision and why), quick trade-off reviews, and writing requirements that can be measured.

Think of a city map app. You can zoom from the whole country, to the city, to a street, to one building; each level is for a different viewer. ADRs are like a diary entry: "we chose the red bike because it was cheaper; we accept it is heavier." And "the bus should be fast" is useless, while "the bus arrives within 5 minutes 99 times out of 100" can be checked.

Tiny example: "search is fast" is vague; "99% of searches finish in under 300 ms at twice normal peak" is measurable.

Words to know:
- **C4 model**: four zoom levels of diagrams: context, containers, components, code.
- **ADR (architecture decision record)**: a short document of one decision, its reasons and its costs.
- **NFR**: non-functional requirement, a quality like speed or uptime.
- **Quality-attribute scenario**: an NFR written as a situation with a measurable response.
- **ATAM**: a method for weighing design options against prioritised quality goals.
- **RPO / RTO**: how much data you may lose / how long recovery may take.

## The C4 model (Simon Brown)

Four zoom levels, each for a different audience:

```text
Level 1  System Context  : the system as one box, its users and external systems
Level 2  Container       : deployable/runtime units (web app, API, DB, queue)
Level 3  Component       : major parts inside one container
Level 4  Code            : classes (usually generated, rarely drawn)

Example container view (Level 2)
[Customer] -> [Next.js web app] -> [BFF / API (Node)] -> [Orders service (Java)] -> [Postgres]
                                                   \-> [Kafka] -> [Notifications service]
```

Rules: every box has a name, technology and responsibility; every arrow has a label ("reads orders via HTTPS/JSON"). Supplementary views: deployment (K8s namespaces, regions) and dynamic (sequence of a key flow).

## Architecture Decision Records

Michael Nygard's lightweight format, kept in the repo (`docs/adr/0007-use-kafka-for-order-events.md`):

```text
# 7. Use Kafka for order events
Status: Accepted (2026-03-02)   Supersedes: -
Context: Orders must notify 4 consumers; need replay for new consumers; 5k events/s peak.
Decision: Publish order events to Kafka via transactional outbox + Debezium.
Alternatives: RabbitMQ (no replay), direct HTTP callbacks (coupling, retries).
Consequences: + replay, decoupling; - run Kafka (use managed), consumers must be idempotent.
```

ADRs are immutable; change your mind with a new ADR that supersedes the old one.

## NFRs that can be tested

Vague: "fast, scalable, secure". Measurable (quality-attribute scenarios: source, stimulus, environment, response, measure):

- "Under 2x normal peak, 99% of search requests complete in < 300 ms."
- "Loss of one AZ: service continues with no data loss (RPO 0) within 5 min (RTO)."
- "A new developer can deploy a change to production within the first day."

## ATAM-lite

The Architecture Tradeoff Analysis Method (SEI) in a lightweight form: list business drivers, write quality-attribute scenarios with priorities, evaluate each option against them, record **sensitivity points** (a parameter that strongly affects a quality), **trade-off points** (affects several qualities in opposite directions) and **risks**.

```js run
// Weighted decision matrix for two options against prioritised scenarios (scores 1-5).
const scenarios = [
  { name: "p99 latency < 300ms at 2x peak", weight: 5 },
  { name: "replay events for new consumers", weight: 4 },
  { name: "team can operate it", weight: 3 },
  { name: "cost", weight: 2 },
];
const options = {
  "Kafka (managed)": [4, 5, 3, 3],
  "RabbitMQ": [4, 1, 4, 4],
};
for (const [name, scores] of Object.entries(options)) {
  const total = scores.reduce((s, x, i) => s + x * scenarios[i].weight, 0);
  console.log(name.padEnd(16), total);
}
```

> A matrix supports a decision; it does not make it. The written reasoning (why "replay" weighs 4) is what reviewers challenge.

## Exercise: validate NFRs

An NFR is measurable if it contains a number **and** a unit or percentile (`ms`, `s`, `%`, `p9`, `min`, `rps`). Print `ok` or `vague` for each.

```js exercise id=sd-nfr
const nfrs = [
  "The system should be fast",
  "p99 checkout latency under 400 ms at 3000 rps",
  "Highly available",
  "RTO 15 min, RPO 1 min for region loss",
  "Scales to many users",
];
const units = ["ms", "s", "%", "p9", "min", "rps"];
for (const n of nfrs) {
  // TODO
  console.log("? " + n);
}
```

```text expect id=sd-nfr
vague The system should be fast
ok p99 checkout latency under 400 ms at 3000 rps
vague Highly available
ok RTO 15 min, RPO 1 min for region loss
vague Scales to many users
```

```js solution id=sd-nfr
const nfrs = [
  "The system should be fast",
  "p99 checkout latency under 400 ms at 3000 rps",
  "Highly available",
  "RTO 15 min, RPO 1 min for region loss",
  "Scales to many users",
];
const units = ["ms", "s", "%", "p9", "min", "rps"];
for (const n of nfrs) {
  const hasNumber = /\d/.test(n);
  const hasUnit = units.some(u => n.toLowerCase().includes(u));
  console.log((hasNumber && hasUnit ? "ok " : "vague ") + n);
}
```

## Interview check

**Q: What is the C4 model and why use it?**
> Four zoom levels (context, container, component, code) that give each audience an appropriate abstraction, with notation rules (named, typed, labelled boxes and arrows) so diagrams are self-explanatory.

**Q: What goes into an ADR?**
> Title, status, context (forces and constraints), the decision, alternatives considered, and consequences (positive and negative). Short, versioned with the code, superseded rather than edited.

**Q: How do you make "highly available" an NFR?**
> Specify an SLO (99.95% successful requests monthly), failure scenarios (AZ loss, region loss) with RTO/RPO, and how it is measured.

**Q: What are sensitivity and trade-off points in ATAM?**
> A sensitivity point is a design parameter a quality depends on strongly (cache TTL vs freshness). A trade-off point affects several qualities in opposite directions (replication mode: durability vs write latency).

**Q: As a lead, how do you get an architecture decision accepted?**
> Write the ADR or RFC with requirements, options and a recommendation, review it with affected teams early, address risks with spikes or prototypes, and make the decision reversible where possible.
