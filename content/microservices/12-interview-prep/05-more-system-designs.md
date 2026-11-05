---
title: More design scenarios
description: Payments ledger, notifications, and flash sale, with numbers and failure analysis.
minutes: 24
objectives:
  - Size a system from first numbers
  - Apply the patterns to three new domains
---

## Explain it like I'm 10

This lesson works through three more system designs: a payments ledger, a notification platform and a flash sale. Each includes rough numbers and an analysis of what can fail.

Think of three big school events. The tuck shop must never lose track of a penny (ledger). The school must send messages to every parent by text, email or app, without spamming them (notifications). And on cake sale day, 500 pupils rush the table at the same moment for 50 cakes (flash sale).

Tiny example: in the ledger, every payment is two entries that add up to zero, like -£10 from Ana and +£10 to the shop, and entries are never edited. The notification platform puts messages on a queue and respects each user's preferences. The flash sale holds 50 items in a fast counter, gives each buyer a short hold, and queues the rest.

Words to know:
- **Ledger**: an append-only record of money movements.
- **Double-entry**: each movement recorded as matching debit and credit.
- **Notification platform**: a shared service that sends messages across channels.
- **Flash sale**: a short sale with huge demand for limited stock.
- **Back-of-envelope numbers**: quick estimates of traffic and capacity.
- **Failure analysis**: thinking through what breaks and how to cope.

The order of an answer: clarify, numbers, contexts, data and flows, failure modes, operations, and trade-offs you rejected.

## Payments and ledger

* **Requirements:** never lose or double money; 500 payments/s; external providers.
* **Core:** a double-entry ledger, append-only, where debits equal credits per transaction. Balances are derived.
* **Flow:** idempotency key from client; `PENDING` row; call provider with our reference as their key; webhook or poll settles it; reconcile daily against provider reports.
* **Unknown outcome:** a timeout is neither success nor failure. Query the status, never blindly re-charge.
* **Isolation:** PCI scope sits in one vault service.
* **Consistency:** strong inside the ledger, a saga around it.

## Notification platform

* **Requirements:** 10k/s across email, SMS, push; a user preference check; rate limits per provider.
* **Flow:** producers emit events; a router applies preferences and templates; per-channel queues give bulkheads, so slow SMS does not delay push.
* **Dedup:** key of user + template + business ID, kept for a time window.
* **Priority:** OTP goes on a separate queue from marketing.
* **Failure:** provider failover with a breaker per provider; DLQ for undeliverable.

## Flash sale

* **Requirements:** 1M users, 10k items, one minute.
* **Edge:** static content on the CDN, a virtual waiting room, per-user limits, bot defence.
* **Inventory:** atomic decrement in Redis as an admission gate, with the database order as the source of truth; a reservation with a TTL is released by a sweeper.
* **Writes:** admitted orders go to a queue, and the UI polls status.
* **Reconcile:** Redis count against database at the end.
* **Shed:** everything but buying is degraded.

```python run
peak = 2000
size_kb = 2
days = 30
avg = peak / 5
gb = avg * 86400 * days * size_kb / 1024 / 1024
print(round(gb))
print(peak * 3)
```

Rule of thumb used: average is a fifth of peak. That is about 2 TB (1978 GB) a month for one topic before replication, and at 3 attempts a retry storm could mean 6000 rps.

```python exercise id=ledger
# Double-entry check: for each txn sum signed amounts; it must be 0. Print unbalanced ids,
# then the balance of "cash" from balanced txns only.
txns = {"t1": [("cash", -100), ("sales", 100)], "t2": [("cash", 50), ("fees", -40)], "t3": [("cash", -5), ("fees", 5)]}
print("TODO")
```
```text expect id=ledger
['t2']
-105
```
```python solution id=ledger
txns = {"t1": [("cash", -100), ("sales", 100)], "t2": [("cash", 50), ("fees", -40)], "t3": [("cash", -5), ("fees", 5)]}
bad = [t for t, e in txns.items() if sum(a for _, a in e)]
print(bad)
print(sum(a for t, e in txns.items() if t not in bad for acct, a in e if acct == "cash"))
```

```python exercise id=sale
# Flash sale gate: stock 2. Each user may buy once. Print accepted users.
reqs = ["a", "a", "b", "c"]
print("TODO")
```
```text expect id=sale
['a', 'b']
```
```python solution id=sale
reqs = ["a", "a", "b", "c"]
stock, ok = 2, []
for u in reqs:
    if stock and u not in ok:
        stock -= 1
        ok.append(u)
print(ok)
```

```python exercise id=dedupe
# Notifications: drop repeats of (user, template) within a 60 s window of the last SENT one.
ev = [(0, "u", "otp"), (30, "u", "otp"), (61, "u", "otp"), (61, "v", "otp")]
print("TODO")
```
```text expect id=dedupe
[0, 61, 61]
```
```python solution id=dedupe
ev = [(0, "u", "otp"), (30, "u", "otp"), (61, "u", "otp"), (61, "v", "otp")]
last, sent = {}, []
for t, u, tpl in ev:
    k = (u, tpl)
    if k not in last or t - last[k] >= 60:
        last[k] = t
        sent.append(t)
print(sent)
```

## Interview check

**Q: Payment provider timed out. What do you tell the user?**
> It is pending. Query by our reference, and settle by webhook or reconciliation. Never charge again blindly.

**Q: Why derive balances from a ledger?**
> The entries are the audit trail. A cached balance can be rebuilt and checked, and rows are never updated.

**Q: Why separate queues per channel?**
> A bulkhead: a slow or down provider should not hold back the others, and OTPs must not wait behind marketing.

**Q: Redis decrement oversold or undersold?**
> Oversell is impossible with an atomic check. Undersell occurs if reservations are abandoned, so a TTL sweeper returns them.

**Q: How do you end a design answer?**
> With what you would measure, the top failure modes, and what you rejected and why.
