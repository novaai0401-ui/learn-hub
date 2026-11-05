---
title: DDD - aggregates, repositories and domain events
description: Aggregates are consistency boundaries with one root, repositories persist whole aggregates, and domain events announce what happened.
minutes: 16
objectives:
  - Enforce invariants through an aggregate root
  - Design repositories per aggregate with optimistic concurrency
  - Raise and dispatch domain events after a successful save
---

## Explain it like I'm 10

More DDD building blocks. An aggregate is a cluster of objects that must stay consistent together, changed only through one main object. A repository saves and loads whole aggregates. Domain events announce that something important happened.

**Picture it:** a bicycle. You do not replace a single spoke from outside without the wheel knowing; you work through the bike, which keeps its parts fitting. A bike shop's storeroom (repository) stores whole bikes. When a bike is sold, a bell rings (domain event) so the till and the stock list can react.

**Tiny example:** an order aggregate. You add lines only through the order, which refuses a fourth line or any change after the order is placed, and records events like "LineAdded" and "OrderPlaced". The repository saves the whole order at once, with a version number: if two people edit the same order, the second save is refused instead of quietly overwriting the first.

**Words to know:**
- **Aggregate**: a group of objects treated as one consistency unit.
- **Aggregate root**: the single entry object that controls changes.
- **Consistency boundary**: the edge within which rules are always enforced together.
- **Repository**: an interface to load and save aggregates.
- **Domain event**: a record that something meaningful happened, named in past tense.

## Aggregates

An **aggregate** is a cluster of entities and value objects treated as one unit for data changes,
with one **aggregate root**. Rules (Evans; Vaughn Vernon's "Effective Aggregate Design"):

1. Outside code holds references **only to the root**; internal entities are reached through it.
2. The root enforces **all invariants** of the aggregate in every operation.
3. One transaction modifies **one aggregate**. Cross-aggregate consistency is eventual, via events.
4. Reference other aggregates **by ID**, not by object.
5. Keep aggregates **small**; big ones cause lock contention and load everything.

```typescript run
type Line = { sku: string; qty: number; unitCents: number };
type DomainEvent = { type: "OrderPlaced"; orderId: string; totalCents: number } | { type: "LineAdded"; orderId: string; sku: string };

class Order {                                           // aggregate root
  #lines: Line[] = [];
  #status: "draft" | "placed" = "draft";
  #events: DomainEvent[] = [];
  version = 0;
  static readonly MAX_LINES = 3;
  constructor(readonly id: string, readonly customerId: string) {}   // other aggregate referenced by ID

  addLine(sku: string, qty: number, unitCents: number) {
    if (this.#status !== "draft") throw new Error("order already placed");
    if (qty <= 0) throw new Error("qty must be positive");
    const existing = this.#lines.find((l) => l.sku === sku);
    if (existing) existing.qty += qty;
    else {
      if (this.#lines.length >= Order.MAX_LINES) throw new Error("too many lines");
      this.#lines.push({ sku, qty, unitCents });
    }
    this.#events.push({ type: "LineAdded", orderId: this.id, sku });
  }
  place() {
    if (this.#lines.length === 0) throw new Error("empty order");
    this.#status = "placed";
    this.#events.push({ type: "OrderPlaced", orderId: this.id, totalCents: this.total });
  }
  get total() { return this.#lines.reduce((s, l) => s + l.qty * l.unitCents, 0); }
  get lines(): readonly Readonly<Line>[] { return this.#lines.map((l) => ({ ...l })); }   // copies: no back door
  pullEvents() { const e = this.#events; this.#events = []; return e; }
}

const o = new Order("o-1", "c-9");
o.addLine("A", 1, 500); o.addLine("A", 2, 500); o.addLine("B", 1, 250);
(o.lines[0] as Line).qty = 999;                  // mutating the copy does nothing
console.log(o.total, o.lines.length);
o.place();
try { o.addLine("C", 1, 100); } catch (e) { console.log((e as Error).message); }
console.log(o.pullEvents().map((e) => e.type).join(","));
```

## Repositories

A repository gives a **collection-like interface for aggregates**, hiding persistence. One
repository **per aggregate root** (no `OrderLineRepository`). The domain owns the interface (DIP);
infrastructure implements it with Postgres, Mongo or an HTTP API. Contrast with a DAO, which is a
table-oriented data-access object.

**Optimistic concurrency**: store a `version`; saving with a stale version fails, so two concurrent
edits do not silently overwrite each other (JPA `@Version`, an `ETag` over HTTP).

## Domain events

A domain event is a fact in past tense that domain experts care about (`OrderPlaced`,
`PaymentCaptured`). Aggregates **record** events; the application layer **dispatches** them only
**after the transaction commits**, so handlers never react to changes that were rolled back.
Reliable cross-service delivery uses the **transactional outbox**: write events to an outbox table in
the same DB transaction, and a relay publishes them to Kafka or similar.

```typescript run
type Ev = { type: string; orderId: string };
class Agg { version = 0; events: Ev[] = []; constructor(readonly id: string, public status = "draft") {} }

class InMemoryRepo {
  private rows = new Map<string, { version: number; status: string }>();
  private outbox: Ev[] = [];
  load(id: string) { const r = this.rows.get(id); if (!r) return undefined; const a = new Agg(id, r.status); a.version = r.version; return a; }
  save(a: Agg) {
    const current = this.rows.get(a.id)?.version ?? 0;
    if (current !== a.version) throw new Error(`conflict: expected v${a.version}, found v${current}`);
    this.rows.set(a.id, { version: a.version + 1, status: a.status });   // "transaction": state + outbox together
    this.outbox.push(...a.events.splice(0));
    a.version++;
  }
  relay(handler: (e: Ev) => void) { this.outbox.splice(0).forEach(handler); }
}

const repo = new InMemoryRepo();
const fresh = new Agg("o-1"); repo.save(fresh);
const tabA = repo.load("o-1")!, tabB = repo.load("o-1")!;   // two concurrent editors
tabA.status = "placed"; tabA.events.push({ type: "OrderPlaced", orderId: "o-1" });
repo.save(tabA);
tabB.status = "cancelled";
try { repo.save(tabB); } catch (e) { console.log((e as Error).message); }
repo.relay((e) => console.log("publish", e.type, e.orderId));
console.log(repo.load("o-1"));
```

Simplification: a real repository persists in one DB transaction and the outbox relay is a separate
process with at-least-once delivery, so consumers must be idempotent.

## Exercise: a bank account aggregate

Implement `Account` with `deposit(c)`, `withdraw(c)` (invariant: balance never below `-overdraft`)
and `close()` (only when balance is exactly 0; closed accounts reject all operations with
`"closed"`). Record events `Deposited`, `Withdrawn`, `Closed`.

```typescript exercise id=account-aggregate
class Account {
  balance = 0;
  events: string[] = [];
  closed = false;
  constructor(readonly id: string, private overdraft: number) {}
  deposit(c: number) { /* TODO */ }
  withdraw(c: number) { /* TODO: throw "insufficient funds" when over the limit */ }
  close() { /* TODO: throw "non-zero balance" unless balance is 0 */ }
}

const acc = new Account("a-1", 50);
acc.deposit(100);
acc.withdraw(140);
try { acc.withdraw(20); } catch (e) { console.log((e as Error).message); }
try { acc.close(); } catch (e) { console.log((e as Error).message); }
acc.deposit(40);
acc.close();
try { acc.deposit(1); } catch (e) { console.log((e as Error).message); }
console.log(acc.balance, acc.events.join(","));
```

```text expect id=account-aggregate
insufficient funds
non-zero balance
closed
0 Deposited,Withdrawn,Deposited,Closed
```

```typescript solution id=account-aggregate
class Account {
  balance = 0;
  events: string[] = [];
  closed = false;
  constructor(readonly id: string, private overdraft: number) {}
  private ensureOpen() { if (this.closed) throw new Error("closed"); }
  deposit(c: number) { this.ensureOpen(); this.balance += c; this.events.push("Deposited"); }
  withdraw(c: number) {
    this.ensureOpen();
    if (this.balance - c < -this.overdraft) throw new Error("insufficient funds");
    this.balance -= c; this.events.push("Withdrawn");
  }
  close() {
    this.ensureOpen();
    if (this.balance !== 0) throw new Error("non-zero balance");
    this.closed = true; this.events.push("Closed");
  }
}

const acc = new Account("a-1", 50);
acc.deposit(100);
acc.withdraw(140);
try { acc.withdraw(20); } catch (e) { console.log((e as Error).message); }
try { acc.close(); } catch (e) { console.log((e as Error).message); }
acc.deposit(40);
acc.close();
try { acc.deposit(1); } catch (e) { console.log((e as Error).message); }
console.log(acc.balance, acc.events.join(","));
```

## Interview check

**Q: What is an aggregate root?**
> The single entity through which an aggregate is accessed and modified; it enforces the aggregate's
> invariants, and outside objects may only reference it, not its internals.

**Q: Why should one transaction modify only one aggregate?**
> Aggregates are consistency boundaries; spanning several in one transaction increases contention and
> coupling. Cross-aggregate rules become eventually consistent via domain events.

**Q: Repository vs DAO?**
> A repository exposes a collection-like interface for whole aggregates in domain terms, with the
> interface owned by the domain. A DAO is a lower-level, table-oriented data-access abstraction.

**Q: When should domain events be dispatched?**
> After the transaction that produced them commits, so handlers never act on rolled-back changes. Use a
> transactional outbox for reliable publishing to other services.

**Q: How do you prevent lost updates when two users edit the same aggregate?**
> Optimistic concurrency: a version number checked on save (JPA `@Version`, `ETag`/`If-Match`); the
> second writer gets a conflict and must reload and retry or merge.
