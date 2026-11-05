---
title: Splitwise and a library management system
description: Two high-frequency LLD prompts walked through requirements, entities, interfaces, patterns and extensions - expense splitting with split strategies and debt simplification, and a library with loans, holds and fines.
minutes: 22
objectives:
  - Model expenses with a split strategy and keep balances exact in integer cents
  - Simplify debts to at most n - 1 transfers with a greedy settlement
  - Model library copies, loans, holds and fines with a state machine and a fine policy
---

## Explain it like I'm 10

Two popular design questions. Splitwise tracks shared expenses and who owes whom. A library system tracks books, loans, reservations and fines.

**Picture it:** after a trip, friends add up who paid for what. Instead of everyone paying everyone, you work out net amounts so the fewest payments settle it. A library is like a sweet shop where sweets come back: you borrow, return, wait in a queue for popular ones, and pay a small fine if late.

**Tiny example:** Ana paid 30 for three friends, so Ben and Cy each owe her 10. Ben paid 15 for himself and Cy, so Cy owes him 7.50. Net: Ana +20, Ben -2.50, Cy -17.50. Two payments settle it: Cy pays Ana 17.50, Ben pays Ana 2.50.

**Words to know:**
- **Split strategy**: how a bill is divided: equal, exact amounts, percentages or shares.
- **Balance**: what each person is owed or owes overall.
- **Debt simplification**: reducing the number of payments needed.
- **Loan**: a borrowed copy with a due date.
- **Hold**: a reservation queue for a book that is out.
- **Fine policy**: the rule for charging late returns.

## Splitwise

### 1. Requirements

Functional: users and groups; add an expense paid by one user, split **equally**, by **exact
amounts** or by **percentage** among participants; show each user's net balance and who owes whom;
**simplify debts** so a group settles with the fewest transfers; record a settlement (payment).

Ask about: multiple payers on one expense (extension), multiple currencies (out, or one per group),
rounding rules (the leftover cent goes to someone deterministically), editing and deleting expenses
(keep an append-only ledger and add reversing entries), concurrency (two members adding expenses at
once).

### 2. Entities

```text
User(id, name)                     Group(id, members: User[], ledger: Expense[])
Expense(id, paidBy, amountCents, splits: Split[], createdAt)
Split(userId, owedCents)           Settlement(from, to, amountCents)
«SplitStrategy» split(amountCents, participants, params) -> Split[]
BalanceSheet: userId -> net cents  (positive = is owed, negative = owes)
```

### 3. Interfaces

```text
group.addExpense(paidBy, amountCents, strategy, participants, params?) -> Expense
group.settle(from, to, amountCents)
group.balances() -> Map<userId, cents>
group.simplify() -> Settlement[]
```

### 4. Patterns, and why

- **Strategy** for splitting (`EqualSplit`, `ExactSplit`, `PercentSplit`, later `SharesSplit`): the
  rule that varies. Each validates its own input (exact amounts must sum to the total, percentages
  to 100).
- **Factory** (or a registry) maps a split type from the API to a strategy.
- Money as **integer cents** (a value object in a real design) so balances never drift.
- An **append-only ledger** (event-sourcing flavour): balances are derived from expenses and
  settlements, so edits become reversal entries and the history is auditable.
- **Observer** for notifications ("Ada added Dinner") without coupling the ledger to messaging.

Net balance per user = sum over expenses of (paid - owed). The balances always sum to zero, which is
a cheap invariant to assert.

**Debt simplification**: repeatedly match the largest debtor with the largest creditor and transfer
the smaller of the two amounts. Each step zeroes at least one person, so it uses at most n - 1
transfers. Finding the true minimum number of transfers is NP-hard (it contains subset-sum: groups
that net to zero among themselves can settle separately). Say this, then use greedy.

```typescript run
type Split = { userId: string; owedCents: number };
interface SplitStrategy { split(amountCents: number, participants: string[], params?: number[]): Split[] }

const EqualSplit: SplitStrategy = {
  split(amount, ps) {
    const base = Math.floor(amount / ps.length), rest = amount % ps.length;
    return ps.map((userId, i) => ({ userId, owedCents: base + (i < rest ? 1 : 0) }));   // leftover cents to the first participants
  },
};
const ExactSplit: SplitStrategy = {
  split(amount, ps, exact = []) {
    if (exact.length !== ps.length || exact.reduce((a, b) => a + b, 0) !== amount) throw new Error("exact amounts must sum to the total");
    return ps.map((userId, i) => ({ userId, owedCents: exact[i] }));
  },
};
const PercentSplit: SplitStrategy = {
  split(amount, ps, pct = []) {
    if (pct.reduce((a, b) => a + b, 0) !== 100) throw new Error("percentages must sum to 100");
    const raw = ps.map((userId, i) => ({ userId, owedCents: Math.floor((amount * pct[i]) / 100) }));
    let rest = amount - raw.reduce((s, r) => s + r.owedCents, 0);
    for (let i = 0; rest > 0; i++, rest--) raw[i % raw.length].owedCents++;
    return raw;
  },
};

class Group {
  private ledger: { paidBy: string; amount: number; splits: Split[]; note: string }[] = [];
  constructor(readonly members: string[]) {}
  addExpense(note: string, paidBy: string, amount: number, strategy: SplitStrategy, participants = this.members, params?: number[]) {
    this.ledger.push({ note, paidBy, amount, splits: strategy.split(amount, participants, params) });
  }
  settle(from: string, to: string, amount: number) {      // a payment is an expense owed entirely by the receiver
    this.ledger.push({ note: "settle", paidBy: from, amount, splits: [{ userId: to, owedCents: amount }] });
  }
  balances() {
    const b = new Map(this.members.map((m) => [m, 0]));
    for (const e of this.ledger) {
      b.set(e.paidBy, b.get(e.paidBy)! + e.amount);
      for (const s of e.splits) b.set(s.userId, b.get(s.userId)! - s.owedCents);
    }
    return b;
  }
  simplify() {
    const bal = [...this.balances()].map(([u, c]) => ({ u, c })).filter((x) => x.c !== 0);
    const out: string[] = [];
    for (;;) {
      bal.sort((a, b) => a.c - b.c || a.u.localeCompare(b.u));
      const debtor = bal[0], creditor = bal[bal.length - 1];
      if (!debtor || debtor.c >= 0) break;
      const amt = Math.min(-debtor.c, creditor.c);
      out.push(`${debtor.u} pays ${creditor.u} ${(amt / 100).toFixed(2)}`);
      debtor.c += amt; creditor.c -= amt;
      for (let i = bal.length - 1; i >= 0; i--) if (bal[i].c === 0) bal.splice(i, 1);
    }
    return out;
  }
}

const g = new Group(["ada", "bo", "cy"]);
g.addExpense("dinner", "ada", 10000, EqualSplit);                              // 33.34 / 33.33 / 33.33
g.addExpense("taxi", "bo", 3000, ExactSplit, ["ada", "bo", "cy"], [500, 500, 2000]);
g.addExpense("hotel", "cy", 20000, PercentSplit, ["ada", "bo", "cy"], [50, 25, 25]);
const bal = g.balances();
console.log(Object.fromEntries(bal), "sum", [...bal.values()].reduce((a, b) => a + b, 0));
console.log(g.simplify());
try { g.addExpense("bad", "ada", 100, PercentSplit, ["ada", "bo"], [50, 40]); } catch (e) { console.log((e as Error).message); }
```

### 5. Extensions

| Change | Where it lands |
|---|---|
| Shares split (2 : 1 : 1) | a new `SharesSplit` strategy; nothing else changes |
| Multiple payers | `Expense.payers: {userId, paidCents}[]`; balance formula already sums paid minus owed |
| Multi-currency | balances per currency, or convert at expense time and store the rate (never re-convert history) |
| Edit an expense | append a reversal and a new expense; balances stay derivable and auditable |
| Concurrent adds from two phones | the ledger is append-only, so inserts do not conflict; use an idempotency key per expense to stop double submission |
| Large groups and fast balances | maintain a materialised balance per user, updated in the same transaction as the ledger insert |

## Library management system

### 1. Requirements

Members search the catalogue by title, author or ISBN; borrow a **copy** (book item) of a book; return
it; place a **hold** (reservation) when no copy is available; when a copy is returned, the next hold
in the queue gets it for a pickup window; renew if nobody is waiting; overdue returns pay a **fine**;
limits per member type (students 3 books, faculty 10).

Ask about: physical vs e-books (extension), multiple branches, payments (out of scope: an interface),
notifications (observer), librarian vs member operations (roles).

### 2. Entities

```text
Book(isbn, title, authors)  1──*  BookCopy(barcode, isbn, status)     status: available | on_loan | on_hold | lost
Member(id, type, activeLoans, finesCents)
Loan(barcode, memberId, borrowedAt, dueAt, returnedAt?)
Hold(isbn, memberId, placedAt, readyUntil?)        FIFO queue per isbn
«FinePolicy» fine(daysLate, memberType) -> cents      «LoanPolicy» maxLoans(type), loanDays(type)
«Clock»                                                Catalogue (search indexes)
```

The key modelling point is **Book vs BookCopy**: the catalogue entry is one `Book`; the shelf holds many
copies, each with its own status. Interviewers mark down designs that put `isAvailable` on `Book`.

### 3 and 4. Interfaces and patterns

- `Library.checkout(memberId, barcode)`, `return(barcode)`, `placeHold(memberId, isbn)`,
  `renew(barcode)`, `search(query)`: a **facade** over catalogue, loans and holds.
- **State** on `BookCopy` with legal transitions (`available -> on_loan -> available | on_hold`,
  `on_hold -> on_loan` only for the member the hold is for).
- **Strategy** for fine and loan policies per member type, and an injected **Clock**.
- **Observer**: `CopyReturned` triggers hold allocation and a "ready for pickup" notification.
- Search: an inverted index per field (a **Pure Fabrication**), not a scan on `Book`.

```typescript run
type CopyStatus = "available" | "on_loan" | "on_hold";
type MemberType = "student" | "faculty";
const DAY = 864e5;
interface Clock { now(): number }
interface FinePolicy { fine(daysLate: number, type: MemberType): number }
const perDay: FinePolicy = { fine: (d, t) => Math.min(d * (t === "student" ? 25 : 50), 2000) };   // capped
const LIMITS: Record<MemberType, { max: number; days: number }> = { student: { max: 2, days: 14 }, faculty: { max: 10, days: 28 } };

class Library {
  private copies = new Map<string, { isbn: string; status: CopyStatus; holdFor?: string }>();
  private loans = new Map<string, { memberId: string; dueAt: number }>();
  private holds = new Map<string, string[]>();                       // isbn -> FIFO member ids
  private members = new Map<string, { type: MemberType; loans: number; fines: number }>();
  events: string[] = [];
  constructor(private clock: Clock, private fines: FinePolicy) {}
  addCopy(barcode: string, isbn: string) { this.copies.set(barcode, { isbn, status: "available" }); }
  addMember(id: string, type: MemberType) { this.members.set(id, { type, loans: 0, fines: 0 }); }
  checkout(memberId: string, barcode: string): string {
    const m = this.members.get(memberId)!, c = this.copies.get(barcode)!;
    if (m.fines > 0) return `${memberId}: blocked, owes ${m.fines}`;
    if (m.loans >= LIMITS[m.type].max) return `${memberId}: loan limit`;
    if (c.status === "on_loan" || (c.status === "on_hold" && c.holdFor !== memberId)) return `${barcode}: not available`;
    c.status = "on_loan"; c.holdFor = undefined; m.loans++;
    this.loans.set(barcode, { memberId, dueAt: this.clock.now() + LIMITS[m.type].days * DAY });
    return `${memberId} borrowed ${barcode}`;
  }
  placeHold(memberId: string, isbn: string) { this.holds.set(isbn, [...(this.holds.get(isbn) ?? []), memberId]); return `${memberId} holds ${isbn}`; }
  return(barcode: string): string {
    const loan = this.loans.get(barcode)!, c = this.copies.get(barcode)!, m = this.members.get(loan.memberId)!;
    this.loans.delete(barcode); m.loans--;
    const daysLate = Math.max(0, Math.ceil((this.clock.now() - loan.dueAt) / DAY));
    m.fines += this.fines.fine(daysLate, m.type);
    const next = this.holds.get(c.isbn)?.shift();                     // observer-style reaction to "returned"
    if (next) { c.status = "on_hold"; c.holdFor = next; this.events.push(`notify ${next}: ${barcode} ready`); }
    else c.status = "available";
    return `${barcode} returned (${daysLate} days late, fine ${this.fines.fine(daysLate, m.type)})`;
  }
}

let now = 0;
const lib = new Library({ now: () => now }, perDay);
lib.addCopy("C1", "isbn-ddd"); lib.addMember("ada", "student"); lib.addMember("bo", "faculty");
console.log(lib.checkout("ada", "C1"));
console.log(lib.checkout("bo", "C1"), "|", lib.placeHold("bo", "isbn-ddd"));
now = 17 * DAY;                                                       // ada is 3 days late
console.log(lib.return("C1"));
console.log(lib.checkout("ada", "C1"), "|", lib.checkout("bo", "C1"));
console.log(lib.events);
```

### 5. Extensions

| Change | Where it lands |
|---|---|
| E-books with N concurrent licences | a `LicensePool` per isbn instead of physical copies; checkout claims a licence |
| Multiple branches, transfers | `BookCopy.branchId`; a `Transfer` entity; holds pick the nearest copy (a strategy) |
| Hold pickup expiry | `readyUntil` on the hold; a scheduled job moves an expired hold to the next member |
| Fine waivers, new member types | a new `FinePolicy` / limits entry |
| Two members grabbing the last copy at the desk and online | the copy status change must be a conditional update (`WHERE status = 'available'`) |

## Exercise: settle the group

Implement `simplify(balances)` with the greedy largest-debtor-pays-largest-creditor algorithm.
Balances are in cents (positive means the person is owed). Ties are broken by name. Print each
transfer as `from -> to amount` in whole currency units with 2 decimals, and the number of transfers.

```typescript exercise id=splitwise-simplify
function simplify(balances: Record<string, number>): string[] {
  return []; // TODO
}
const t1 = simplify({ ada: 5000, bo: -2000, cy: -3000 });
console.log(t1.join("; "), "|", t1.length);
const t2 = simplify({ a: -1000, b: -1000, c: 500, d: 1500 });
console.log(t2.join("; "), "|", t2.length);
const t3 = simplify({ x: 0, y: 0 });
console.log(t3.length);
```

```text expect id=splitwise-simplify
cy -> ada 30.00; bo -> ada 20.00 | 2
a -> d 10.00; b -> d 5.00; b -> c 5.00 | 3
0
```

```typescript solution id=splitwise-simplify
function simplify(balances: Record<string, number>): string[] {
  const bal = Object.entries(balances).map(([u, c]) => ({ u, c })).filter((x) => x.c !== 0);
  const out: string[] = [];
  for (;;) {
    bal.sort((a, b) => a.c - b.c || a.u.localeCompare(b.u));
    const debtor = bal[0], creditor = bal[bal.length - 1];
    if (!debtor || debtor.c >= 0) break;
    const amt = Math.min(-debtor.c, creditor.c);
    out.push(`${debtor.u} -> ${creditor.u} ${(amt / 100).toFixed(2)}`);
    debtor.c += amt; creditor.c -= amt;
    for (let i = bal.length - 1; i >= 0; i--) if (bal[i].c === 0) bal.splice(i, 1);
  }
  return out;
}
const t1 = simplify({ ada: 5000, bo: -2000, cy: -3000 });
console.log(t1.join("; "), "|", t1.length);
const t2 = simplify({ a: -1000, b: -1000, c: 500, d: 1500 });
console.log(t2.join("; "), "|", t2.length);
const t3 = simplify({ x: 0, y: 0 });
console.log(t3.length);
```

## Exercise: a shares split strategy

Add `SharesSplit` to the split strategies: `params` are integer shares (2 : 1 : 1). Each participant
owes `floor(amount * share / totalShares)`, and leftover cents go one at a time to participants in
order of the **largest fractional remainder** (ties: earlier participant). Reject zero or negative
shares with `"shares must be positive"`. The owed amounts must always sum to the total.

```typescript exercise id=shares-split
type Split = { userId: string; owedCents: number };
interface SplitStrategy { split(amountCents: number, participants: string[], params?: number[]): Split[] }
const SharesSplit: SplitStrategy = {
  split(amount, ps, shares = []) {
    return []; // TODO
  },
};
const show = (s: Split[]) => s.map((x) => `${x.userId}=${x.owedCents}`).join(" ") + ` (sum ${s.reduce((a, x) => a + x.owedCents, 0)})`;
console.log(show(SharesSplit.split(1000, ["ada", "bo", "cy"], [2, 1, 1])));
console.log(show(SharesSplit.split(100, ["ada", "bo", "cy"], [1, 1, 1])));
console.log(show(SharesSplit.split(1001, ["ada", "bo", "cy"], [3, 2, 2])));
try { SharesSplit.split(100, ["ada", "bo"], [1, 0]); } catch (e) { console.log((e as Error).message); }
```

```text expect id=shares-split
ada=500 bo=250 cy=250 (sum 1000)
ada=34 bo=33 cy=33 (sum 100)
ada=429 bo=286 cy=286 (sum 1001)
shares must be positive
```

```typescript solution id=shares-split
type Split = { userId: string; owedCents: number };
interface SplitStrategy { split(amountCents: number, participants: string[], params?: number[]): Split[] }
const SharesSplit: SplitStrategy = {
  split(amount, ps, shares = []) {
    if (shares.length !== ps.length || shares.some((s) => s <= 0)) throw new Error("shares must be positive");
    const total = shares.reduce((a, b) => a + b, 0);
    const rows = ps.map((userId, i) => {
      const exact = (amount * shares[i]) / total;
      return { userId, owedCents: Math.floor(exact), frac: exact - Math.floor(exact), i };
    });
    let rest = amount - rows.reduce((s, r) => s + r.owedCents, 0);
    const order = [...rows].sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (let k = 0; rest > 0; k++, rest--) order[k % order.length].owedCents++;
    return rows.map(({ userId, owedCents }) => ({ userId, owedCents }));
  },
};
const show = (s: Split[]) => s.map((x) => `${x.userId}=${x.owedCents}`).join(" ") + ` (sum ${s.reduce((a, x) => a + x.owedCents, 0)})`;
console.log(show(SharesSplit.split(1000, ["ada", "bo", "cy"], [2, 1, 1])));
console.log(show(SharesSplit.split(100, ["ada", "bo", "cy"], [1, 1, 1])));
console.log(show(SharesSplit.split(1001, ["ada", "bo", "cy"], [3, 2, 2])));
try { SharesSplit.split(100, ["ada", "bo"], [1, 0]); } catch (e) { console.log((e as Error).message); }
```

## Exercise: library holds queue

Implement `returnCopy` and `checkout` for a single title with a FIFO hold queue. When a copy is
returned and someone holds the title, the copy becomes `on_hold` for the first member in the queue,
and only that member may check it out. Print the trace.

```typescript exercise id=library-holds
type Copy = { barcode: string; status: "available" | "on_loan" | "on_hold"; holdFor?: string };
const copies: Copy[] = [{ barcode: "B1", status: "available" }];
const holdQueue: string[] = [];
function checkout(member: string, barcode: string): string {
  return "TODO";
}
function returnCopy(barcode: string): string {
  return "TODO";
}
const trace = [
  checkout("ada", "B1"),
  checkout("bo", "B1"),
  (holdQueue.push("bo", "cy"), "bo and cy hold"),
  returnCopy("B1"),
  checkout("cy", "B1"),
  checkout("bo", "B1"),
  returnCopy("B1"),
  returnCopy("B1"),
];
console.log(trace.join("\n"));
```

```text expect id=library-holds
ada borrowed B1
B1 unavailable for bo
bo and cy hold
B1 held for bo
B1 unavailable for cy
bo borrowed B1
B1 held for cy
B1 is not on loan
```

```typescript solution id=library-holds
type Copy = { barcode: string; status: "available" | "on_loan" | "on_hold"; holdFor?: string };
const copies: Copy[] = [{ barcode: "B1", status: "available" }];
const holdQueue: string[] = [];
function checkout(member: string, barcode: string): string {
  const c = copies.find((x) => x.barcode === barcode)!;
  const allowed = c.status === "available" || (c.status === "on_hold" && c.holdFor === member);
  if (!allowed) return `${barcode} unavailable for ${member}`;
  c.status = "on_loan"; c.holdFor = undefined;
  return `${member} borrowed ${barcode}`;
}
function returnCopy(barcode: string): string {
  const c = copies.find((x) => x.barcode === barcode)!;
  if (c.status !== "on_loan") return `${barcode} is not on loan`;
  const next = holdQueue.shift();
  if (next) { c.status = "on_hold"; c.holdFor = next; return `${barcode} held for ${next}`; }
  c.status = "available";
  return `${barcode} available`;
}
const trace = [
  checkout("ada", "B1"),
  checkout("bo", "B1"),
  (holdQueue.push("bo", "cy"), "bo and cy hold"),
  returnCopy("B1"),
  checkout("cy", "B1"),
  checkout("bo", "B1"),
  returnCopy("B1"),
  returnCopy("B1"),
];
console.log(trace.join("\n"));
```

## Interview check

**Q: How do you model splits so that new split types do not change the expense code?**
> A `SplitStrategy` interface (`split(amount, participants, params) -> Split[]`) with equal, exact,
> percentage and shares implementations, each validating its own parameters. The expense stores the
> resulting splits, so balance calculation never cares which strategy produced them.

**Q: How do you avoid rounding errors in Splitwise?**
> Store integer minor units, never floats. Allocate the leftover cents deterministically (to the
> first participants, or by largest remainder) so the splits always sum exactly to the total, and
> assert that all balances sum to zero.

**Q: Is greedy debt simplification optimal?**
> It needs at most n - 1 transfers, which is usually what is asked. The true minimum is NP-hard
> because it means partitioning people into the most zero-sum subgroups (a subset-sum problem). For
> small groups you can search subsets; for real apps greedy is the accepted answer, and you should say
> so explicitly.

**Q: In a library system, why separate Book and BookCopy?**
> A `Book` is the catalogue entry (ISBN, title, authors), shared by every copy. Each physical
> `BookCopy` has its own barcode, status, location and loan history. Availability, loans and holds
> belong to copies; search belongs to books. Merging them makes multiple copies impossible to model.

**Q: How do holds interact with returns?**
> Holds are a FIFO queue per title. Returning a copy publishes a "returned" event; the hold service
> assigns the copy to the first waiting member (status `on_hold` with a pickup deadline) and notifies
> them. Only that member can check it out, an expired hold passes to the next member, and renewals are
> refused while anyone is waiting.
