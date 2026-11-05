---
title: "Case study: news feed and notification service"
description: Fan-out on write vs read with a celebrity hybrid, feed ranking and storage; a multi-channel notification service with preferences, dedupe and retries.
minutes: 18
objectives:
  - Choose fan-out on write, on read, or a hybrid for a home timeline
  - Store and paginate feeds with caches and cursors
  - Design a notification pipeline with templates, preferences, priorities and delivery tracking
---

## Explain it like I'm 10

This case study covers two common designs: a news feed (the home timeline of posts from people you follow) and a notification service (sending push, email, SMS and in-app alerts).

Think of a school newsletter. One way is to photocopy every article into each student's mailbox as soon as it is written (fan-out on write): reading is instant but copying is a lot of work. Another is to make each student walk around and collect articles when they want to read (fan-out on read). For a famous author whom millions of students follow, copying into every mailbox is too slow, so students fetch her articles themselves when they read, while everyone else's articles are still copied (the hybrid).

Tiny example: Mia has 3 followers, so her post goes into 3 timelines. A celebrity with 10 million followers is not copied; followers merge her latest posts when they open the app.

Words to know:
- **Timeline / feed**: the list of posts shown to a user.
- **Fan-out on write (push)**: copying a post id into every follower's timeline at post time.
- **Fan-out on read (pull)**: gathering posts from followed accounts at read time.
- **Hybrid fan-out**: push for most users, pull for very popular ones.
- **Hydrate**: turning a list of ids into full objects to display.
- **Channel**: one way of notifying, such as push, email or SMS.
- **Quiet hours**: times when non-urgent notifications are held back.
- **Dedupe**: making sure the same notification is not sent twice.

## News feed

**Requirements.** Post, follow, home timeline (reverse chronological or ranked), 300M DAU, timeline p99 < 300 ms, eventual consistency (seconds) OK, celebrities with 100M followers.

**Fan-out choices.**

| | Fan-out on write (push) | Fan-out on read (pull) | Hybrid |
|---|---|---|---|
| On post | insert post id into every follower's timeline cache | store post only | push for normal users, pull for celebrities |
| On read | read precomputed list | merge recent posts of all followees | read precomputed + merge celebrity posts |
| Cost | write amplification (followers × posts) | read amplification (followees × reads) | balanced |

Twitter's well-known design used push into Redis timelines with special handling for high-follower accounts.

```text
post -> posts DB (source of truth) -> Kafka "post-created"
                                      -> fan-out workers: for each follower (not celebrity-followed list) LPUSH timeline:{f} id ; LTRIM 0 799
read -> timeline service: timeline:{u} ids + recent posts from followed celebrities -> merge -> hydrate (post + author caches) -> rank
```

Details: store only IDs in timelines (hydrate from caches), cap length (e.g. 800), skip fan-out to inactive users (build on login), cursor pagination by (score, id), ranking as a separate stage (candidate generation → features → model → re-rank for diversity).

```js run
// Hybrid fan-out cost model: followers per author follow a heavy-tailed distribution.
const authors = [{ f: 200, n: 1e6 }, { f: 5000, n: 1e4 }, { f: 1e6, n: 100 }, { f: 1e8, n: 5 }]; // f followers, n authors with that count
const postsPerAuthorPerDay = 2, threshold = 1e5;
let pushWrites = 0, hybridWrites = 0, celebs = 0;
for (const a of authors) {
  pushWrites += a.f * a.n * postsPerAuthorPerDay;
  if (a.f < threshold) hybridWrites += a.f * a.n * postsPerAuthorPerDay; else celebs += a.n;
}
console.log("pure push timeline writes/day:", pushWrites.toExponential(2));
console.log("hybrid timeline writes/day:   ", hybridWrites.toExponential(2), `(${celebs} celebrity accounts pulled at read time)`);
```

## Notification service

**Requirements.** Other services request notifications (push, email, SMS, in-app); user preferences and quiet hours; templates and i18n; at-least-once with dedupe; priorities (OTP immediate, marketing batched); 50k/s peaks; delivery tracking.

```text
producers -> Notification API (validate, idempotency key) -> Kafka topics by priority
    -> preference & rate-limit filter (user prefs, quiet hours, frequency caps)
    -> template render (locale) -> channel queues: APNs/FCM | email (SES) | SMS (Twilio) | in-app (WebSocket/SSE + store)
    -> delivery status events -> status store / analytics; retries with backoff, DLQ
```

Senior points: separate queues per channel and priority (a slow email provider must not delay OTPs = bulkheads), provider failover, dedupe by `(user, event_id, channel)`, collapse/batch similar notifications ("5 people liked your post"), device token cleanup on provider errors, PII in templates, unsubscribe compliance.

## Exercise: preference filter and collapse

Given pending notifications, drop channels the user disabled, drop non-urgent ones in quiet hours (22-7), and collapse `like` notifications per user and post into one `"N likes"`. Print the resulting messages sorted.

```js exercise id=sd-notif
const prefs = { u1: { email: false, push: true }, u2: { email: true, push: true } };
const hour = 23;
const pending = [
  { user: "u1", channel: "push", type: "like", post: "p1", urgent: false },
  { user: "u1", channel: "push", type: "otp", urgent: true },
  { user: "u1", channel: "email", type: "digest", urgent: false },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
];
function process(list) {
  // TODO return array of strings like "u2 push: 3 likes on p9" or "u1 push: otp"
  return [];
}
console.log(process(pending).sort());
```

```text expect id=sd-notif
[
  "u1 push: otp",
  "u2 push: 3 likes on p9"
]
```

```js solution id=sd-notif
const prefs = { u1: { email: false, push: true }, u2: { email: true, push: true } };
const hour = 23;
const pending = [
  { user: "u1", channel: "push", type: "like", post: "p1", urgent: false },
  { user: "u1", channel: "push", type: "otp", urgent: true },
  { user: "u1", channel: "email", type: "digest", urgent: false },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
  { user: "u2", channel: "push", type: "like", post: "p9", urgent: true },
];
function process(list) {
  const quiet = hour >= 22 || hour < 7;
  const kept = list.filter(n => prefs[n.user][n.channel] && (n.urgent || !quiet));
  const likes = {}; const out = [];
  for (const n of kept) {
    if (n.type === "like") { const k = `${n.user} ${n.channel}|${n.post}`; likes[k] = (likes[k] || 0) + 1; }
    else out.push(`${n.user} ${n.channel}: ${n.type}`);
  }
  for (const [k, c] of Object.entries(likes)) { const [who, post] = k.split("|"); out.push(`${who}: ${c} likes on ${post}`); }
  return out;
}
console.log(process(pending).sort());
```

## Interview check

**Q: Fan-out on write or read?**
> Write for most users (cheap reads, which dominate), read for accounts with huge follower counts (avoid millions of writes per post), merged at read time: the hybrid.

**Q: What do you store in the timeline cache?**
> Post IDs (and maybe scores), capped length, not full posts; hydrate from post and user caches so edits and deletes show up and memory stays small.

**Q: How do you handle a deleted post already fanned out?**
> Filter at hydration (post lookup returns deleted/tombstone) and optionally fan out a removal asynchronously; never rely on purging every timeline synchronously.

**Q: How do you prevent a slow email provider from delaying OTP SMS?**
> Separate queues and worker pools per channel and priority (bulkheads), with per-provider circuit breakers and failover providers.

**Q: How do you avoid sending duplicate notifications?**
> Idempotency key per logical notification (`event_id + user + channel`) checked in a dedupe store with TTL before sending, because the pipeline is at-least-once.
