---
title: Notification system
description: A pattern-rich LLD question - channels as strategies behind adapters, user preferences, templates, retries with backoff, idempotency and observer-driven triggers.
minutes: 18
objectives:
  - Design a notification service with pluggable channels and preferences
  - Add retry with exponential backoff and a dead-letter queue
  - Explain where each pattern earns its place and how the design scales
---

## Explain it like I'm 10

A notification system sends messages to users by email, text, push and so on. It is a popular design question because it uses many patterns at once.

**Picture it:** a school office sending letters home. Each family chooses how they like to hear: letter, text or email. The office uses one template ("Dear {name}, trip on {date}") and fills it in. If the text fails, it waits a bit and tries again, waiting longer each time, and keeps a list so no family gets the same note twice.

**Tiny example:** a retry with backoff: the longest wait doubles each time, 100 ms, then 200, 400, 800, but never more than 1,000. With "full jitter" the actual wait is a random amount between 0 and that limit, so thousands of retries do not all fire at once. Only temporary failures are retried; a broken device token goes straight to a "dead letter" list.

**Words to know:**
- **Channel**: a way to deliver, like email, SMS or push.
- **Strategy**: each channel as a swappable sender.
- **Adapter**: wraps each provider's own API into one shape.
- **Template**: a message with placeholders filled per user.
- **Preference**: a user's chosen channels and quiet hours.
- **Exponential backoff**: doubling the wait between retries.
- **Jitter**: random variation added to waits.
- **Idempotency**: making sure a repeat send does not deliver twice.

## 1. Requirements

Functional: send notifications triggered by domain events (order shipped, password reset) through
email, SMS, push and in-app; respect user preferences (opt-out per channel and category, quiet
hours); templating with variables; retries for transient failures; no duplicate sends.

Non-functional (to mention, not fully build): high volume (queue-backed), priorities (OTP before
marketing), per-provider rate limits, audit log, observability.

## 2. Entities and 3. interfaces

```text
NotificationRequest(id, userId, category, template, data, priority)
User(id, contacts{email, phone, deviceTokens}, preferences)
Preference(category -> enabled channels), QuietHours
Template(id, channel, render(data))
«Channel»  send(to, message) -> Result      EmailChannel / SmsChannel / PushChannel  (adapters over vendors)
«RetryPolicy»  delayFor(attempt) | null
NotificationService  notify(request)        DeliveryLog (idempotency + audit)
```

## 4. Patterns, and why each one

| Pattern | Where | Force |
|---|---|---|
| Strategy | `Channel` implementations, `RetryPolicy` | channels and policies vary independently |
| Adapter | each channel wraps a vendor SDK (SES, Twilio, FCM) | vendor APIs differ; swap vendors |
| Observer / pub-sub | domain events trigger notifications | producers must not know about notifications |
| Template method / builder | message rendering | shared structure, per-channel bodies |
| Chain of responsibility | preference filter → quiet hours → rate limit → send | ordered, independent checks |
| Decorator | `withRetry(channel)`, `withMetrics(channel)` | cross-cutting behaviour |

```typescript run
type ChannelName = "email" | "sms" | "push";
type Request = { id: string; userId: string; category: "security" | "marketing" | "orders"; data: Record<string, string> };
type User = { id: string; contacts: Partial<Record<ChannelName, string>>; prefs: Record<string, ChannelName[]>; quietHours?: [number, number] };
type SendResult = { ok: true } | { ok: false; transient: boolean; reason: string };

interface Channel { name: ChannelName; send(to: string, body: string): SendResult }
interface Clock { hour(): number }

// Adapters over (simulated) vendor SDKs; the SMS one fails transiently twice
let smsCalls = 0;
const email: Channel = { name: "email", send: (to, body) => { log.push(`EMAIL ${to}: ${body}`); return { ok: true }; } };
const sms: Channel = { name: "sms", send: (to, body) => (++smsCalls <= 2 ? { ok: false, transient: true, reason: "503" } : (log.push(`SMS ${to}: ${body}`), { ok: true })) };
const push: Channel = { name: "push", send: () => ({ ok: false, transient: false, reason: "invalid device token" }) };

// Decorator: retry with exponential backoff (delays recorded, not slept, to stay deterministic)
const withRetry = (ch: Channel, maxAttempts: number, baseMs: number): Channel => ({
  name: ch.name,
  send(to, body) {
    for (let attempt = 1; ; attempt++) {
      const r = ch.send(to, body);
      if (r.ok || !r.transient || attempt === maxAttempts) return r;
      log.push(`  retry ${ch.name} in ${baseMs * 2 ** (attempt - 1)}ms`);
    }
  },
});

const templates: Record<string, (d: Record<string, string>) => string> = {
  security: (d) => `Your code is ${d.code}`,
  orders: (d) => `Order ${d.orderId} shipped`,
  marketing: (d) => `Sale: ${d.offer}`,
};

class NotificationService {
  private delivered = new Set<string>();     // idempotency: requestId + channel
  deadLetters: string[] = [];
  constructor(private channels: Channel[], private users: Map<string, User>, private clock: Clock) {}
  notify(req: Request) {
    const user = this.users.get(req.userId);
    if (!user) return;
    const wanted = user.prefs[req.category] ?? [];
    const [qStart, qEnd] = user.quietHours ?? [0, 0];
    const quiet = this.clock.hour() >= qStart && this.clock.hour() < qEnd;
    for (const ch of this.channels) {
      if (!wanted.includes(ch.name) || !user.contacts[ch.name]) continue;
      if (quiet && req.category !== "security") { log.push(`  defer ${req.id}/${ch.name} (quiet hours)`); continue; }
      const key = `${req.id}:${ch.name}`;
      if (this.delivered.has(key)) { log.push(`  skip duplicate ${key}`); continue; }
      const r = ch.send(user.contacts[ch.name]!, templates[req.category](req.data));
      if (r.ok) this.delivered.add(key);
      else { this.deadLetters.push(`${key} ${r.reason}`); if (!r.transient) this.delivered.add(key); }   // permanent: never retry
    }
  }
}

const log: string[] = [];
const users = new Map<string, User>([["u1", {
  id: "u1", contacts: { email: "ada@x.io", sms: "+100", push: "tok" },
  prefs: { security: ["sms", "email", "push"], marketing: ["email"], orders: ["push", "email"] }, quietHours: [22, 24],
}]]);
let hour = 23;
const svc = new NotificationService([email, withRetry(sms, 3, 100), push], users, { hour: () => hour });

svc.notify({ id: "r1", userId: "u1", category: "security", data: { code: "481516" } });
svc.notify({ id: "r1", userId: "u1", category: "security", data: { code: "481516" } });   // duplicate delivery of the event
svc.notify({ id: "r2", userId: "u1", category: "marketing", data: { offer: "50%" } });    // quiet hours
hour = 10;
svc.notify({ id: "r3", userId: "u1", category: "orders", data: { orderId: "o-9" } });
console.log(log.join("\n"));
console.log("dead letters:", svc.deadLetters);
```

## 5. Scaling and extension

```text
 domain services ──events──▶ [topic: notifications] ──▶ workers (per channel, autoscaled)
                                                         │  prefs cache, templates, rate limits
                                                         ├──▶ provider adapters (SES, Twilio, FCM)
                                                         └──▶ retry topic (backoff) ──▶ DLQ + alert
```

- A queue (Kafka, SQS) decouples producers and absorbs spikes; separate queues by priority so a
  marketing blast cannot delay OTPs.
- At-least-once delivery means duplicates: the idempotency key (request ID + channel) in a store with
  a TTL makes sends effectively-once.
- Retry only **transient** failures (5xx, timeouts) with exponential backoff **and jitter**; permanent
  failures (invalid token) go straight to the dead-letter queue and may clean up data (remove the
  token).
- Add a channel (WhatsApp, Slack): implement `Channel`, register it; nothing else changes (OCP).
- Digest/batching: a scheduler groups low-priority notifications per user.

## Exercise: backoff with jitter and a cap

Implement `backoff(attempt, baseMs, capMs, rand)` as "full jitter" (as described in the AWS
Architecture Blog): `floor(rand() * min(cap, base * 2^(attempt-1)))`. Use the seeded `rand` given
so the output is deterministic.

```typescript exercise id=backoff-jitter
function seeded(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function backoff(attempt: number, baseMs: number, capMs: number, rand: () => number): number {
  return 0; // TODO
}

const ceiling = (a: number) => Math.min(1000, 100 * 2 ** (a - 1));
console.log([1, 2, 3, 4, 5, 6].map(ceiling).join(","));
const rand = seeded(42);
const delays = [1, 2, 3, 4, 5, 6].map((a) => backoff(a, 100, 1000, rand));
console.log(delays.every((d, i) => d >= 0 && d < ceiling(i + 1)));
console.log(backoff(10, 100, 1000, () => 0.5));
```

```text expect id=backoff-jitter
100,200,400,800,1000,1000
true
500
```

```typescript solution id=backoff-jitter
function seeded(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function backoff(attempt: number, baseMs: number, capMs: number, rand: () => number): number {
  return Math.floor(rand() * Math.min(capMs, baseMs * 2 ** (attempt - 1)));
}

const ceiling = (a: number) => Math.min(1000, 100 * 2 ** (a - 1));
console.log([1, 2, 3, 4, 5, 6].map(ceiling).join(","));
const rand = seeded(42);
const delays = [1, 2, 3, 4, 5, 6].map((a) => backoff(a, 100, 1000, rand));
console.log(delays.every((d, i) => d >= 0 && d < ceiling(i + 1)));
console.log(backoff(10, 100, 1000, () => 0.5));
```

## Exercise: preference filter chain

Implement `channelsFor(user, category, hour)` as a pipeline of filters: (1) channels the user enabled
for the category, (2) drop channels without a contact, (3) during quiet hours keep only `"push"`
unless the category is `"security"`. Return channel names in the user's preference order.

```typescript exercise id=pref-chain
type Ch = "email" | "sms" | "push";
type U = { contacts: Partial<Record<Ch, string>>; prefs: Record<string, Ch[]>; quiet: [number, number] };

function channelsFor(u: U, category: string, hour: number): Ch[] {
  return []; // TODO
}

const u: U = { contacts: { email: "a@x.io", push: "tok" }, prefs: { orders: ["sms", "email", "push"], security: ["sms", "email"] }, quiet: [22, 7] };
console.log(channelsFor(u, "orders", 12).join(","));
console.log(channelsFor(u, "orders", 23).join(","));
console.log(channelsFor(u, "orders", 3).join(","));
console.log(channelsFor(u, "security", 23).join(","));
console.log(channelsFor(u, "marketing", 12).length);
```

```text expect id=pref-chain
email,push
push
push
email
0
```

```typescript solution id=pref-chain
type Ch = "email" | "sms" | "push";
type U = { contacts: Partial<Record<Ch, string>>; prefs: Record<string, Ch[]>; quiet: [number, number] };

const inQuiet = ([start, end]: [number, number], h: number) => (start <= end ? h >= start && h < end : h >= start || h < end); // wraps midnight

function channelsFor(u: U, category: string, hour: number): Ch[] {
  const filters: ((chs: Ch[]) => Ch[])[] = [
    (chs) => chs.filter((c) => u.contacts[c]),
    (chs) => (category !== "security" && inQuiet(u.quiet, hour) ? chs.filter((c) => c === "push") : chs),
  ];
  return filters.reduce((chs, f) => f(chs), u.prefs[category] ?? []);
}

const u: U = { contacts: { email: "a@x.io", push: "tok" }, prefs: { orders: ["sms", "email", "push"], security: ["sms", "email"] }, quiet: [22, 7] };
console.log(channelsFor(u, "orders", 12).join(","));
console.log(channelsFor(u, "orders", 23).join(","));
console.log(channelsFor(u, "orders", 3).join(","));
console.log(channelsFor(u, "security", 23).join(","));
console.log(channelsFor(u, "marketing", 12).length);
```

## Interview check

**Q: Which patterns fit a notification system and why?**
> Strategy and adapter for channels (each vendor differs and can be swapped), observer/pub-sub so
> domain services just emit events, chain of responsibility for preference and policy checks,
> decorators for retry and metrics.

**Q: How do you avoid sending the same notification twice?**
> Assume at-least-once delivery from the queue and make sends idempotent: record a key (request ID plus
> channel) in a store with a TTL and skip if present; pass idempotency keys to providers that support
> them.

**Q: Which failures should be retried?**
> Only transient ones (timeouts, 5xx, throttling), with exponential backoff, jitter and a cap. Permanent
> failures (invalid address, unsubscribed) go to a dead-letter queue or trigger cleanup.

**Q: Why add jitter to backoff?**
> Without it, many clients that failed together retry together, creating synchronised load spikes
> (thundering herd). Randomising the delay spreads retries out.

**Q: How do you stop marketing traffic delaying password-reset codes?**
> Separate queues or topics per priority with dedicated workers and rate limits, so a bulk campaign
> cannot starve transactional messages.
