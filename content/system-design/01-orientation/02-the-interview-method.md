---
title: The system design interview method
description: A repeatable eight-step method for 45-60 minute design rounds, with time boxes and what interviewers listen for.
minutes: 14
objectives:
  - Run the eight steps from requirements to trade-offs within a time box
  - Turn vague prompts into scoped functional and non-functional requirements
  - Pick deep dives that show seniority
---

## Explain it like I'm 10

A system design interview is a 45 to 60 minute conversation where you design a big app out loud. Having a fixed set of steps stops you from rushing into drawing boxes before you know what you are building.

It is like planning a birthday party. First you ask: how many guests, any allergies, what budget? Then you count (two pizzas per five kids). Then you plan the menu, the room and the games. Only at the end do you worry about "what if it rains?" Skipping the questions means you might bake a cake nobody can eat.

Tiny example: for "design a photo app" you might spend 5 minutes on questions, 3 on rough numbers, 5 on the API, 5 on the data, 10 on the main drawing, about 15 on the hardest parts, 5 on what could break, and 2 on what you gave up and would change next.

Words to know:
- **Requirements**: the list of what the system must do and how well.
- **Estimate**: a quick, rough calculation to see how big the problem is.
- **API**: the menu of requests clients can send to the system.
- **Data model**: the shapes of the records you store and how you look them up.
- **Deep dive**: zooming in on one hard part of the design.
- **Cursor pagination**: fetching the next page by remembering the last item you saw, not a page number.
- **Idempotency key**: a ticket number on a request so sending it twice only counts once.

## The eight steps

```text
 1 Requirements      (5 min)  functional + non-functional, scope out
 2 Estimates         (3 min)  QPS, storage, bandwidth, read:write ratio
 3 API               (5 min)  endpoints/events, pagination, idempotency
 4 Data model        (5 min)  entities, keys, access patterns -> store choice
 5 High-level design (10 min) boxes + arrows for the main flows
 6 Deep dives        (15 min) 2-3 hardest parts, interviewer-steered
 7 Bottlenecks       (5 min)  single points of failure, hot spots, scaling limits
 8 Trade-offs        (2 min)  what you chose, what you gave up, what is next
```

### 1. Requirements

Ask questions until you can write both lists. Example for "design Twitter":

- Functional: post (280 chars, media), follow, home timeline, search **out of scope**.
- Non-functional: 200M DAU, timeline p99 < 300 ms, eventual consistency acceptable for timelines (seconds), posts durable, 99.95% availability.

> State assumptions out loud when the interviewer will not give numbers. "I'll assume 200M DAU; tell me if that's off."

### 2. Estimates

Only the numbers that change a decision: is it read-heavy (cache it, fan-out on write)? Does storage fit on one machine (shard or not)? Is bandwidth dominated by media (CDN)? The next lesson gives you a calculator.

### 3. API

```text
POST /v1/tweets            {text, mediaIds[]}  Idempotency-Key: <uuid>  -> 201 {id}
GET  /v1/timeline?cursor=<opaque>&limit=50  -> {items[], nextCursor}
POST /v1/users/{id}/follow
```

Senior details: **cursor pagination** (stable under inserts, unlike offset), **idempotency keys** on writes, versioning, auth, rate limits.

### 4. Data model

Write entities and the **access patterns** first, then choose storage: `tweets(id, author_id, created_at, text)`, `follows(follower, followee)`, `timeline(user_id -> [tweet_id])`. Access patterns decide the partition key.

### 5. High-level design

Draw the read path and the write path separately. Keep it simple first; complexity is introduced only to satisfy a requirement.

### 6. Deep dives

Choose where the risk is: fan-out for celebrities, hot shards, cache consistency, exactly-once payments, offline sync. Show the alternatives and pick one with a reason.

### 7. Bottlenecks and 8. trade-offs

Walk the diagram asking "what if this dies / gets 10x traffic?" Then summarise decisions and the next evolution step.

## Simulation: a time-box checker

```js run
// Plan a 45-minute round and check you leave time for deep dives.
const plan = [
  ["requirements", 5], ["estimates", 3], ["api", 5], ["data model", 5],
  ["high-level", 10], ["deep dives", 12], ["bottlenecks", 3], ["trade-offs", 2],
];
let t = 0;
for (const [step, mins] of plan) {
  console.log(`${String(t).padStart(2)}-${String(t + mins).padStart(2)}  ${step}`);
  t += mins;
}
console.log(t <= 45 ? `fits (${t} min)` : `over by ${t - 45} min`);
const deep = plan.find(p => p[0] === "deep dives")[1];
console.log(deep / t >= 0.25 ? "deep dives get >=25% of time" : "too little depth");
```

## Exercise: classify requirements

Given a list of statements, print each prefixed with `F` (functional) or `NF` (non-functional). Classify by keyword: anything mentioning latency, availability, `%`, `p99`, durability, retention or consistency is NF.

```js exercise id=sd-classify-req
const reqs = [
  "users can upload a photo",
  "feed p99 under 300 ms",
  "99.95% availability",
  "users can follow other users",
  "photos retained for 10 years (durability)",
  "feed may be eventually consistent",
];
const nfWords = ["latency", "availability", "%", "p99", "durab", "retain", "consisten"];
for (const r of reqs) {
  // TODO print "NF: ..." or "F: ..."
  console.log("?: " + r);
}
```

```text expect id=sd-classify-req
F: users can upload a photo
NF: feed p99 under 300 ms
NF: 99.95% availability
F: users can follow other users
NF: photos retained for 10 years (durability)
NF: feed may be eventually consistent
```

```js solution id=sd-classify-req
const reqs = [
  "users can upload a photo",
  "feed p99 under 300 ms",
  "99.95% availability",
  "users can follow other users",
  "photos retained for 10 years (durability)",
  "feed may be eventually consistent",
];
const nfWords = ["latency", "availability", "%", "p99", "durab", "retain", "consisten"];
for (const r of reqs) {
  const nf = nfWords.some(w => r.toLowerCase().includes(w));
  console.log((nf ? "NF: " : "F: ") + r);
}
```

## Interview check

**Q: The prompt is "design YouTube". What do you do in the first five minutes?**
> Scope: upload, transcode, watch with adaptive streaming; comments/recommendations out of scope. Then NFRs: scale (DAU, uploads/day), latency to first frame, availability, cost sensitivity of storage and egress. Confirm with the interviewer before drawing.

**Q: Why cursor pagination instead of offset?**
> Offset re-scans and shifts when new items are inserted, producing duplicates or gaps and O(offset) cost. A cursor encodes the last seen sort key (e.g. `created_at,id`), so the next page is an index range scan that is stable under inserts.

**Q: How do you choose deep dives?**
> Pick the parts where the requirements are hardest to meet: highest scale ratio, strictest consistency, or hardest failure mode. Offer two, let the interviewer choose, and go deep on alternatives and failure handling.

**Q: What is a common way candidates fail the round?**
> Jumping to boxes without requirements, over-engineering (Kafka + microservices for 100 QPS), never quantifying, or never discussing failure and trade-offs.

**Q: How do you finish when time runs out?**
> Summarise the key decisions and their costs, name the known bottleneck and how you would evolve (sharding, caching, multi-region), and mention operations: metrics, SLOs, rollout.
