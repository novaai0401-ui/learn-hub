---
title: Live code-review round
description: Review a realistic PR aloud, find the planted defects, and refactor with output locked.
minutes: 20
objectives:
  - Run a code review as an interview exercise
  - Prioritise findings
  - Fix without changing correct behaviour
---

## Explain it like I'm 10

In a live code-review round, the interviewer shows you a pull request and watches you review it out loud. They want to see what you notice first, how you rank problems, and how you would fix them safely, ideally by pulling the pure logic out first.

Think of a doctor's check-up. A good doctor first checks breathing and heartbeat, the life-and-death things, before mentioning that your shoelace is untied.

Tiny example: the PR has a security hole, a missing test, and a badly named variable. Start with the security hole (blocker), then the test, and mention the name last as a nit.

Words to know:
- **Pull request (PR)**: the change under review.
- **Triage**: sorting issues by how serious they are.
- **Pure core**: logic with no side effects, extracted so it can be tested easily.
- **Blocker versus nit**: must fix before merging versus optional polish.
- **Thinking aloud**: saying your reasoning so the interviewer can follow.

## How the round works

The interviewer shares a diff and watches how you think. Open with intent ("what is this for, what are the callers?"), then scan for correctness and security before style. Say severities out loud.

## The PR

```typescript
// order-service.ts: "add coupon support"
let cache: any = {};
export async function process(d: any, flag: boolean) {
  try {
    const u = await db.query("SELECT * FROM users WHERE id=" + d.userId);
    if (u) {
      if (d.items.length > 0) {
        let t = 0;
        for (var i = 0; i < d.items.length; i++) { t += d.items[i].price * d.items[i].qty; }
        if (d.coupon == "SAVE10") { t = t * 0.9; }
        if (flag) { t = t + 49.99; }
        cache[d.userId] = t;
        await payment.charge(u.card, t);
        await db.query("UPDATE orders SET paid=1 WHERE id=" + d.orderId);
        emailClient.send(u.email, "Thanks!");
        return t;
      }
    }
  } catch (e) { console.log(e); }
}
```

Take five minutes and list findings before reading on.

> **Blockers.** SQL injection in both queries. Trusted client `price`, so a user can set their own. Float money. Charge then update without idempotency: a retry double-charges. Errors swallowed, so callers get `undefined` for success-shaped failures. Unawaited email: a floating promise.
>
> **Major.** Global `cache` keyed by user leaks memory and across requests, and appears unused. `any` everywhere. Boolean `flag`. Coupon hard-coded. No authorization: can this user pay this order? Empty cart and missing user return `undefined` with no meaning.
>
> **Minor.** `process` shadows the Node global and says nothing; `var`; `==`; deep nesting; no tests. `SELECT *`.
>
> **Questions.** Is `49.99` express shipping? What happens if email fails? What are the transaction bounds?

Fixing injection and idempotency matters more than renaming. Saying so is the point.

## Refactor: pure core first

```typescript run
const SAVE10_RATE = 0.9, EXPRESS_CENTS = 4999;
type Item = { unitCents: number; qty: number };
function orderTotalCents(items: Item[], coupon: string | null, express: boolean) {
  const subtotal = items.reduce((sum, i) => sum + i.unitCents * i.qty, 0);
  const discounted = coupon === "SAVE10" ? Math.round(subtotal * SAVE10_RATE) : subtotal;
  return express ? discounted + EXPRESS_CENTS : discounted;
}
console.log(orderTotalCents([{ unitCents: 1000, qty: 2 }], "SAVE10", true));
```

```typescript
// The shell, showing shape (real db and payment clients assumed)
export async function checkout(cmd: CheckoutCommand, deps: Deps): Promise<Result<Receipt, CheckoutError>> {
  const user = await deps.users.findById(cmd.userId);
  if (!user) return err("user_not_found");
  const items = await deps.catalog.priceItems(cmd.items);         // server prices
  if (items.length === 0) return err("empty_cart");
  const cents = orderTotalCents(items, cmd.coupon, cmd.express);
  const receipt = await deps.payments.charge(user.paymentRef, cents, { idempotencyKey: cmd.orderId });
  await deps.orders.markPaid(cmd.orderId, receipt.id);            // parameterized inside
  await deps.outbox.enqueue({ type: "order_paid", orderId: cmd.orderId }); // email goes out via outbox
  return ok(receipt);
}
```

## Exercise: your turn, output locked

Refactor this nested function into one called `orderTotal`, then point the first `console.log` at it. Keep the behaviour for every input shown. The check rejects `else`, `var`, a `for` loop and loose `==` in the new function.

```typescript exercise id=review
function p(d: any) {
  if (d) {
    if (d.items && d.items.length > 0) {
      let t = 0;
      for (var i = 0; i < d.items.length; i++) t += d.items[i].cents * d.items[i].qty;
      if (d.coupon == "SAVE10") t = Math.round(t * 0.9);
      return t;
    } else { return 0; }
  } else { return -1; }
}
console.log(p(null), p({}), p({ items: [{ cents: 999, qty: 1 }] }), p({ items: [{ cents: 999, qty: 1 }], coupon: "SAVE10" }));
const fn = typeof orderTotal === "function" ? orderTotal : p;
const reviewed = fn.toString();
console.log(fn.name, /\belse\b|\bvar\b|\bfor\b|[^=!]==[^=]/.test(reviewed));
```

```text expect id=review
-1 0 999 899
orderTotal false
```

```typescript solution id=review
type Item = { cents: number; qty: number };
type Draft = { items?: Item[]; coupon?: string };
const subtotal = (items: Item[]) => items.reduce((sum, i) => sum + i.cents * i.qty, 0);
const applyCoupon = (cents: number, coupon?: string) => (coupon === "SAVE10" ? Math.round(cents * 0.9) : cents);
function orderTotal(draft: Draft | null) {
  if (!draft) return -1; // sentinel kept: callers rely on it
  return applyCoupon(subtotal(draft.items ?? []), draft.coupon);
}
console.log(orderTotal(null), orderTotal({}), orderTotal({ items: [{ cents: 999, qty: 1 }] }), orderTotal({ items: [{ cents: 999, qty: 1 }], coupon: "SAVE10" }));
const fn = typeof orderTotal === "function" ? orderTotal : p;
const reviewed = fn.toString();
console.log(fn.name, /\belse\b|\bvar\b|\bfor\b|[^=!]==[^=]/.test(reviewed));
```

899.1 rounds to 899. We kept `-1` deliberately and would raise it as a separate change.

## Interview check

**Q: First thing you say when shown a PR?**
> What does it intend to do, and who calls it? Then I read for correctness and security.

**Q: Rank SQL injection versus naming.**
> Injection blocks merge. Naming is a later, lower-level comment.

**Q: Why not send email inline?**
> A failure should not undo a charge. An outbox gives reliable delivery after commit.

**Q: How do you stop double charging?**
> An idempotency key per order at the provider, and a state check before charging.

**Q: How do you give feedback to a junior here?**
> Lead with the blockers and the why, offer pairing, and link to guidance. Praise what is right.
