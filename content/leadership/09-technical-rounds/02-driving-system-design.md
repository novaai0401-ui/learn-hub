---
title: Driving a system design discussion
description: How to lead a 60-minute system or front-end design round - requirements, estimates, high-level design, deep dives and trade-offs - with you holding the steering wheel.
minutes: 15
objectives:
  - Run a design round through a time-boxed structure you announce up front
  - Do back-of-envelope estimates that change design decisions
  - Choose deep dives that show senior depth and discuss trade-offs explicitly
---

## Explain it like I'm 10

In a system design interview, you are given a vague product, like "design a news feed", and must lead the discussion to a sensible design in about an hour. The interviewer wants you to steer.

**Picture it:** a tour guide in a new city. A good guide asks what you want to see, plans a route, shows the big sights first, then takes you down one or two interesting side streets. A poor guide wanders and waits for you to choose every turn.

**Tiny example:** "10 million daily users, each loading the feed 5 times a day" is 50 million loads a day. Divide by about 100,000 seconds in a day: about 500 per second on average. Peaks are often 2 to 3 times the average, so plan for about 1,000 to 1,500 per second. Then say what the number means for the design, such as whether you need a cache.

**Words to know:**
- **Requirements**: what the system must do (functional) and how well (non-functional).
- **Back-of-envelope estimate**: quick rough maths about size and load.
- **QPS**: queries per second.
- **High-level design**: the main boxes and how they connect.
- **Deep dive**: a detailed look at one tricky part.
- **Trade-off**: the cost you accept for a benefit.

## You drive

In a senior design round, the interviewer deliberately gives a vague prompt ("design a news feed", "design the front end of a collaborative doc editor") and waits to see whether you **create structure**. The single biggest senior signal is that you lead the conversation: announce a plan, keep time, and check in.

> "I'd like to spend about 5 minutes on requirements, 5 on rough scale, 15 on a high-level design, 20 on deep dives into the two riskiest parts, and leave time for trade-offs. Does that work, or is there an area you'd like me to focus on?"

## Structure

| Step | Minutes | Output |
|---|---|---|
| 1. Requirements | 5–8 | functional (what it does), non-functional (latency, availability, consistency, scale, a11y, offline), out of scope |
| 2. Estimates | 3–5 | users, QPS, storage, bandwidth: only what changes decisions |
| 3. API / data model | 5 | key entities, endpoints or component contracts |
| 4. High-level design | 10–15 | boxes and arrows (or component tree and data flow for front-end) |
| 5. Deep dives | 15–20 | the two hardest parts, chosen by you, with alternatives |
| 6. Trade-offs, failure modes, evolution | 5 | what breaks first, what you would do at 10x |

For **front-end system design** the same skeleton applies, with front-end deep dives: rendering strategy (CSR/SSR/SSG/ISR, streaming), state management and caching, data fetching and pagination, performance budgets, accessibility, offline, real-time updates (WebSocket vs SSE vs polling), micro-frontend boundaries, and observability (RUM).

## Back-of-envelope estimates

Only estimate what drives a decision. Useful constants: a day has 86,400 seconds (round to ~10^5); peak traffic is often 2–3x the average.

```js run
function estimate({ dau, actionsPerUserPerDay, peakFactor, bytesPerAction }) {
  const avgQps = (dau * actionsPerUserPerDay) / 86400;
  const peakQps = avgQps * peakFactor;
  const gbPerDay = (dau * actionsPerUserPerDay * bytesPerAction) / 1e9;
  return { avgQps: Math.round(avgQps), peakQps: Math.round(peakQps), gbPerDay: +gbPerDay.toFixed(1) };
}
// feed reads: 10M DAU, 50 feed requests/day each, 3x peak, 20 KB per response
console.log(estimate({ dau: 10e6, actionsPerUserPerDay: 50, peakFactor: 3, bytesPerAction: 20000 }));
```

~17k peak reads per second tells you a cache in front of the feed service is mandatory; ~10 TB/day of egress tells you the CDN and response size matter. **Say the implication out loud** - an estimate that does not change the design is wasted time.

## Deep dives that show seniority

Pick the parts with the most interesting trade-offs, and for each: state two or three options, compare them on the requirements you set, choose, and name what you give up. For example, for a collaborative editor: OT vs CRDT for concurrent edits; for a feed: fan-out on write vs fan-out on read (with the celebrity problem); for a front-end dashboard: polling vs SSE vs WebSocket.

Check in periodically: "I could go deeper on conflict resolution or on offline support; which is more useful?"

## Exercise: estimate the peak

Write `peak({ dau, actionsPerUserPerDay, peakFactor })` returning peak QPS rounded **up** to the next whole number, and `needsCache(peakQps, dbMaxQps)` returning `"cache required"` if peak exceeds 70% of `dbMaxQps`, else `"db ok"`. Print as shown.

```js exercise id=peak-qps
function peak(p) {
  // TODO
  return 0;
}
function needsCache(peakQps, dbMaxQps) {
  // TODO
  return "";
}
const a = peak({ dau: 2e6, actionsPerUserPerDay: 30, peakFactor: 2.5 });
const b = peak({ dau: 50000, actionsPerUserPerDay: 20, peakFactor: 3 });
console.log(a, needsCache(a, 5000));
console.log(b, needsCache(b, 5000));
```

```text expect id=peak-qps
1737 db ok
35 db ok
```

```js solution id=peak-qps
function peak(p) {
  return Math.ceil(((p.dau * p.actionsPerUserPerDay) / 86400) * p.peakFactor);
}
function needsCache(peakQps, dbMaxQps) {
  return peakQps > dbMaxQps * 0.7 ? "cache required" : "db ok";
}
const a = peak({ dau: 2e6, actionsPerUserPerDay: 30, peakFactor: 2.5 });
const b = peak({ dau: 50000, actionsPerUserPerDay: 20, peakFactor: 3 });
console.log(a, needsCache(a, 5000));
console.log(b, needsCache(b, 5000));
```

Both are fine for a 5k-QPS database, which is itself a useful finding: not every design needs a cache, and saying so shows judgment.

## Interview check

**Q: How do you start a system design interview?**
> Clarify functional and non-functional requirements and scope, then announce a time-boxed plan and check it with the interviewer. Do not draw boxes until you know what you are optimising for.

**Q: How much estimation should you do?**
> Only enough to drive decisions: peak QPS, storage growth, bandwidth. State the implication of each number (cache needed, sharding needed, CDN needed); skip estimates that change nothing.

**Q: How do you choose deep dives?**
> The riskiest or most trade-off-rich components given the requirements, and the ones where your experience shows. Offer the interviewer a choice to align with what they want to assess.

**Q: What front-end-specific topics belong in a front-end system design round?**
> Rendering strategy (CSR/SSR/SSG/ISR, streaming, hydration), data fetching and caching, state management, performance budgets and Core Web Vitals, accessibility, offline and real-time updates, component and micro-frontend boundaries, and monitoring.

**Q: The interviewer challenges your design. How do you respond?**
> Treat it as a new requirement or a probe of trade-offs: acknowledge it, consider whether it changes the choice, discuss the alternative honestly, and either adapt or explain why your choice still fits the stated requirements.
