---
title: "Case study: distributed cache and payment system"
description: Building a Memcached/Redis-like distributed cache (partitioning, replication, eviction, hot keys) and a payment system (ledger, idempotency, PSP integration, reconciliation).
minutes: 19
objectives:
  - Design a distributed cache cluster with client routing, replication and failure handling
  - Design a payment flow with idempotency, a double-entry ledger and PSP webhooks
  - Reconcile internal records with external settlement files
---

## Explain it like I'm 10

This case study builds two systems. A distributed cache spreads fast in-memory storage across many machines. A payment system charges customers through an outside payment provider without ever charging twice or losing a payment.

The cache is like many lockers along a school corridor, where a rule tells you which locker holds which item; if one locker breaks, its items move to the neighbour and must be refetched. The payment ledger is like a careful class treasurer's notebook: every coin that moves is written twice, once where it left and once where it went, and mistakes are fixed by adding new lines, never by rubbing out old ones.

Tiny example: a 100 coin order is recorded as 100 owed by the customer, 97 owed to the shop and 3 kept as the platform fee. Both sides add up to 100.

Words to know:
- **Distributed cache**: an in-memory store split across many machines.
- **Hash slot**: one of a fixed set of buckets keys are mapped to.
- **Eviction**: removing entries when memory is full.
- **PSP**: payment service provider, the outside company that moves the money.
- **Double-entry ledger**: a record where every movement has equal debits and credits.
- **Idempotency key**: a unique id so a retried charge is not applied twice.
- **Reconciliation**: comparing your records with the provider's report to find mismatches.
- **UNKNOWN state**: a payment whose result is unclear because the call timed out.

## Distributed cache

**Requirements.** GET/SET/DEL with TTL, 10M ops/s, sub-ms p99 in-region, 50 TB of memory, tolerate node loss, eviction when full.

```text
app (client library: consistent hash ring of shards, connection pools)
   -> shard primary (in-memory hash table + LRU/LFU, TTL wheel) -> async replica
   config service / gossip: ring membership, failover (promote replica)
```

- **Partitioning:** consistent hashing with vnodes in the client (Memcached style) or hash slots with redirects (Redis Cluster `MOVED`/`ASK`).
- **Replication:** async primary → replica for availability; acceptable because it is a cache (data loss = misses).
- **Memory:** slab allocation to avoid fragmentation (Memcached), per-key overhead, compression of large values.
- **Expiry:** lazy (check on read) + active sampling (Redis samples keys with TTLs periodically).
- **Hot keys:** client-side near cache, key replication, read from replicas.
- **Failure modes:** node loss shifts keys to neighbours (cold misses → DB load spike): protect the DB with rate limits/coalescing; avoid thundering herd on restart with gradual warm-up.

## Payment system

**Requirements.** Charge a customer for an order via an external PSP (Stripe/Adyen), never double-charge, never lose a payment, audit trail, refunds, payouts to merchants; ~1k payments/s peak; correctness over latency.

```text
checkout -> Payment API (idempotency key = order id) -> payments DB (state machine)
         -> PSP (create payment intent; 3DS redirect handled by client)
PSP --webhook (signed, at-least-once)--> webhook handler -> verify signature -> dedupe by event id
         -> update payment state -> ledger entries (double-entry) -> outbox -> "PaymentSucceeded" -> order service
nightly: reconciliation job compares PSP settlement report vs ledger -> discrepancies queue
```

**Double-entry ledger:** every movement is a balanced set of entries (debits = credits), append-only; balances are sums. Corrections are new entries, never updates.

| entry | account | debit | credit |
|---|---|---|---|
| charge order o1 | customer_receivable | 100 | |
| | merchant_payable | | 97 |
| | platform_fees | | 3 |

**Payment state machine:** `CREATED → PENDING (sent to PSP) → SUCCEEDED | FAILED`, with `UNKNOWN` when the PSP call timed out: resolve by querying the PSP with the same idempotency key, never by blindly retrying a new charge.

```js run
// Double-entry ledger: each transaction must balance; balances are derived.
const ledger = [];
function post(txId, entries) {
  const debit = entries.reduce((s, e) => s + (e.debit || 0), 0);
  const credit = entries.reduce((s, e) => s + (e.credit || 0), 0);
  if (debit !== credit) throw new Error(`unbalanced ${txId}: ${debit} != ${credit}`);
  entries.forEach(e => ledger.push({ txId, ...e }));
}
post("charge-o1", [{ account: "customer_receivable", debit: 10000 }, { account: "merchant_payable", credit: 9700 }, { account: "platform_fees", credit: 300 }]);
post("refund-o1", [{ account: "merchant_payable", debit: 9700 }, { account: "platform_fees", debit: 300 }, { account: "customer_receivable", credit: 10000 }]);
try { post("bad", [{ account: "x", debit: 5 }]); } catch (e) { console.log(e.message); }
const balance = a => ledger.filter(e => e.account === a).reduce((s, e) => s + (e.debit || 0) - (e.credit || 0), 0);
console.log("receivable", balance("customer_receivable"), "fees", balance("platform_fees"), "entries", ledger.length);
```

> Amounts are integers in minor units (cents). Never use floating point for money.

## Exercise: reconciliation

Compare internal successful payments with the PSP settlement report by payment id. Print ids missing at the PSP, ids missing internally, and amount mismatches (sorted).

```js exercise id=sd-recon
const internal = [{ id: "p1", amount: 1000 }, { id: "p2", amount: 2500 }, { id: "p3", amount: 400 }, { id: "p5", amount: 999 }];
const psp = [{ id: "p1", amount: 1000 }, { id: "p2", amount: 2400 }, { id: "p4", amount: 700 }, { id: "p5", amount: 999 }];
// TODO
console.log("missing at psp:", []);
console.log("missing internally:", []);
console.log("mismatch:", []);
```

```text expect id=sd-recon
missing at psp: [
  "p3"
]
missing internally: [
  "p4"
]
mismatch: [
  "p2 2500 vs 2400"
]
```

```js solution id=sd-recon
const internal = [{ id: "p1", amount: 1000 }, { id: "p2", amount: 2500 }, { id: "p3", amount: 400 }, { id: "p5", amount: 999 }];
const psp = [{ id: "p1", amount: 1000 }, { id: "p2", amount: 2400 }, { id: "p4", amount: 700 }, { id: "p5", amount: 999 }];
const a = new Map(internal.map(p => [p.id, p.amount])), b = new Map(psp.map(p => [p.id, p.amount]));
console.log("missing at psp:", [...a.keys()].filter(k => !b.has(k)).sort());
console.log("missing internally:", [...b.keys()].filter(k => !a.has(k)).sort());
console.log("mismatch:", [...a.keys()].filter(k => b.has(k) && a.get(k) !== b.get(k)).sort().map(k => `${k} ${a.get(k)} vs ${b.get(k)}`));
```

## Interview check

**Q: How do you guarantee a customer is never charged twice?**
> Idempotency keys end to end: the client/order id keys the payment API, the same key is sent to the PSP (PSPs support idempotency keys), payment rows have a unique constraint, and timeouts are resolved by querying status rather than re-charging.

**Q: Why a double-entry ledger?**
> Every movement balances, so errors are detectable (sum of all accounts is zero), history is append-only and auditable, and balances can be recomputed. Corrections are compensating entries.

**Q: How do you process PSP webhooks safely?**
> Verify the signature, dedupe by event id, handle out-of-order events with the state machine (ignore transitions backwards), respond 2xx quickly and process asynchronously, and also poll for payments stuck in pending.

**Q: What is reconciliation and why is it needed?**
> Comparing internal records with external settlement reports to find missing, duplicate or mismatched transactions caused by bugs, timeouts or PSP issues. It is the safety net that catches what idempotency missed.

**Q: In a distributed cache, what happens when a node dies?**
> Its keys map to other nodes (consistent hashing), which miss and load from the DB; with replicas a replica is promoted. The danger is a DB load spike, so use coalescing, rate limits and gradual rebalancing.
