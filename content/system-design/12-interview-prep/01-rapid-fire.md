---
title: Rapid-fire Q&A
description: Short, precise answers to the questions interviewers fire across the whole track, plus a self-quiz runner.
minutes: 15
objectives:
  - Answer core system design questions in two or three sentences
  - Spot the trap in each common question
  - Self-test with a deterministic quiz
---

## Explain it like I'm 10

This lesson is quick-fire practice: short questions from across the whole track, each with a tight model answer. It helps you recall the key idea of each topic in under 30 seconds, the way interviewers often test.

Think of flashcards before a spelling test. You read the question, say your answer out loud, then flip the card to check. A good answer names the main idea, the trade-off, and one number, rather than rambling for a minute.

Tiny example: "Why delete a cache key on write instead of updating it?" A crisp answer: "Two writers can update the cache in the wrong order and leave it wrong for good; deleting means the next reader loads the fresh value." That is one mechanism and one reason.

Words to know:
- **Rapid-fire question**: a short question that expects a short, precise answer.
- **Model answer**: an example of a strong reply to compare with yours.
- **Keyword scoring**: grading an answer by whether it mentions the key terms.
- **Trade-off**: what you gain and what you give up with a choice.
- **Self-quiz**: testing yourself before reading the answers.

## How to use this

Answer aloud in under 30 seconds, then read the model answer. Precision beats length: name the mechanism, the trade-off and one number.

| Question | Crisp answer |
|---|---|
| Horizontal vs vertical scaling? | Out: more nodes, needs statelessness/partitioning. Up: bigger node, simple, hard ceiling and SPOF. |
| L4 vs L7? | L4 balances connections by IP/port; L7 sees HTTP and routes per request (paths, headers, gRPC calls). |
| CAP in one line? | During a partition choose consistency (refuse) or availability (serve possibly stale). |
| PACELC adds? | Else (no partition) choose latency or consistency. |
| R + W > N? | Read and write quorums overlap, so reads see the latest acknowledged write. |
| Why consistent hashing? | Adding/removing a node moves ~1/N keys instead of nearly all. |
| Cache-aside write rule? | Write DB, then delete the key (not update), plus TTL. |
| Stampede fix? | Single-flight, early refresh, jittered TTL, stale-while-revalidate. |
| Exactly-once? | Not end-to-end; at-least-once + idempotency = effectively-once. |
| Outbox solves? | Dual write: event row in same DB transaction, relayed later. |
| Saga vs 2PC? | Saga: local commits + compensations, no isolation; 2PC: atomic but blocking. |
| Token vs leaky bucket? | Token allows bursts up to capacity; leaky smooths to constant rate. |
| Raft majority of 5? | 3; tolerates 2 failures. |
| Fencing token? | Monotonic number with each lease; storage rejects older ones. |
| SLO vs SLA? | SLO internal target; SLA external contract, looser. |
| Error budget 99.9%/30d? | 43.2 minutes. |
| RPO vs RTO? | Data loss window vs time to restore. |
| JWT downside? | Hard to revoke before expiry; keep short-lived. |
| PKCE? | Binds auth code to the client via a verifier; protects public clients. |
| SSR vs SSG vs ISR? | Per request vs build time vs static with timed/on-demand regeneration. |
| INP threshold? | ≤ 200 ms at p75. |
| Micro-frontends when? | Multiple teams need independent deploys on one product surface. |

```js run
// Self-quiz: deterministic shuffle (seeded) of question ids; prints the order to study today.
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const topics = ["CAP", "quorum", "ring", "outbox", "saga", "raft", "slo", "jwt", "isr", "ratelimit"];
const r = rng(2026);
const order = topics.map(t => [r(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
console.log(order.join(" -> "));
```

## Exercise: grade yourself

Score a self-quiz: each answer gets points for each required keyword it contains (case-insensitive). Print each question's score as `got/total` and the overall percentage (integer).

```js exercise id=sd-quiz-grade
const rubric = {
  cap: ["partition", "consisten", "availab"],
  outbox: ["same transaction", "relay", "idempot"],
  quorum: ["overlap", "r + w > n"],
};
const answers = {
  cap: "When a partition happens you choose consistency or availability.",
  outbox: "Write the event in the same transaction and a relay publishes it.",
  quorum: "R + W > N means read and write sets overlap.",
};
// TODO
console.log("?");
```

```text expect id=sd-quiz-grade
cap 3/3
outbox 2/3
quorum 2/2
overall 88%
```

```js solution id=sd-quiz-grade
const rubric = {
  cap: ["partition", "consisten", "availab"],
  outbox: ["same transaction", "relay", "idempot"],
  quorum: ["overlap", "r + w > n"],
};
const answers = {
  cap: "When a partition happens you choose consistency or availability.",
  outbox: "Write the event in the same transaction and a relay publishes it.",
  quorum: "R + W > N means read and write sets overlap.",
};
let got = 0, total = 0;
for (const [q, words] of Object.entries(rubric)) {
  const a = answers[q].toLowerCase();
  const g = words.filter(w => a.includes(w)).length;
  got += g; total += words.length;
  console.log(q, `${g}/${words.length}`);
}
console.log("overall", Math.round(got / total * 100) + "%");
```

## Interview check

**Q: Why is "just add a cache" an incomplete answer?**
> You must say what is cached, the key, TTL and invalidation, the hit ratio you expect, what happens on miss storms and on cache failure, and the staleness the product accepts.

**Q: Why is "use Kafka" an incomplete answer?**
> Say the topic and partition key (ordering), delivery semantics and idempotency, retention and replay needs, consumer group scaling and lag monitoring, and why a simpler queue would not do.

**Q: Why is "microservices" an incomplete answer?**
> Name the boundaries and data ownership, how cross-service consistency is handled (sagas/outbox), the synchronous dependency depth and availability maths, and the operational cost.

**Q: "Make it highly available." What do you ask?**
> Target SLO, failure scenarios to survive (instance, AZ, region), RPO/RTO, and budget. Then redundancy per tier, failover mechanism, and how it is tested.

**Q: What one number should you always estimate?**
> Peak QPS split by read and write, because it decides caching, replication and sharding; storage growth is the close second.
