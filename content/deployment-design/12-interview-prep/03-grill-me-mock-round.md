---
title: "Grill me: mock round"
description: One scenario pushed through follow-ups, as a strict interviewer would.
minutes: 20
objectives:
  - Hold up under layered follow-ups
  - Spot the trap in each challenge
---

## Explain it like I'm 10

This lesson is a mock interview. One deployment scenario is pushed through a series of harder and harder follow-up questions, the way a strict senior interviewer would.

Think of a chess coach who keeps changing the board. "You moved your knight. Now I take your bishop. Now your king is in check. What now?" Each answer must hold up against the next challenge.

Tiny example: "How would you roll out a new payment service?" You say canary at 5 percent. Follow-up: "Which metrics?" Error rate, latency and payment success rate. "What if the canary only gets 200 requests an hour?" Then thresholds are noisy; extend the step or compare against a baseline with a statistical test. "And the database?" Expand-contract so both versions work together.

Words to know:
- **Mock round**: a practice interview.
- **Follow-up**: a question testing the depth of your last answer.
- **Trade-off**: a gain that costs something else.
- **Baseline**: the old version used for comparison.
- **Escape hatch**: a fast way out, like a kill switch flag or rollback.

**Opening:** "You own a checkout API. How do you deploy a change that renames `amount` to `amount_cents`?"

1. *Candidate:* expand/contract. **Grill:** "Which version writes what during the rollout?" New version writes both, reads old until backfill finishes.
2. **Grill:** "An old pod writes during the backfill. Does the backfill overwrite newer data?" No: only nulls are copied, and dual-write versions fill the new column. But old pods leave new null until rollout ends, so backfill **after** dual write is fully rolled out.
3. **Grill:** "Units change too. Now what?" A rename plus a semantic change: `amount` in rupees and `_cents` conversions must be exact. Use integer conversion and compare both columns in a shadow read before switching.
4. **Grill:** "The canary shows a 0.2% rise in errors at 5%. Promote?" Check sample size and baseline, compare by endpoint, and look for payment declines versus server errors. If uncertain, hold.
5. **Grill:** "Then conversion falls 3% at 100%, with no errors." Business metrics should have gated. Mitigate via flag or rollback, since reads still work with both columns.
6. **Grill:** "Rollback needs the old column, and you have stopped writing it." That's why stop-write and contract are separate, delayed steps. A catch-up copy restores it.
7. **Grill:** "What's your error budget doing?" Calculate burn; if budget is gone, the policy freezes further change until fixed.
8. **Grill:** "A rollout restart hit 502s while this was happening." Endpoint removal and `preStop` start together, so check the sleep against load balancer propagation, and check that hook plus drain fits the grace period.
9. **Grill:** "Your region fails during the migration. Which column does the standby trust?" Async replicas carry both columns in the same phase, so the phase state must be in the replicated data and not in a local flag. RPO decides how many writes need reconciling.
10. **Grill:** "Your 99.95% SLO: can the payment provider at 99.9% support it?" Not as a hard dependency. Queue, retry idempotently, or add a second provider.
11. **Grill:** "The auditor asks who approved this." The PR review, pipeline log, digest and attestation answer that; the author could not self-approve.

```js run
const followUps = 11;
console.log(`Survive ${followUps} levels`);
```

## Exercise: order the rollout

```js exercise id=order
// Return true if steps appear in valid relative order.
const VALID = ["expand", "dual-write", "backfill", "read-new", "stop-old-write", "contract"];
function validOrder(steps) {
  return false; // TODO
}
console.log(validOrder(["expand", "dual-write", "backfill"]));
console.log(validOrder(["backfill", "dual-write"]));
console.log(validOrder(["expand", "contract"]));
```

```text expect id=order
true
false
true
```

```js solution id=order
const VALID = ["expand", "dual-write", "backfill", "read-new", "stop-old-write", "contract"];
function validOrder(steps) {
  const idx = steps.map(s => VALID.indexOf(s));
  return idx.every((v, i) => i === 0 || v > idx[i - 1]);
}
console.log(validOrder(["expand", "dual-write", "backfill"]));
console.log(validOrder(["backfill", "dual-write"]));
console.log(validOrder(["expand", "contract"]));
```

## Interview check

**Q: When must backfill begin?**
> After dual write has fully rolled out, or new rows may stay unfilled.

**Q: How do you verify before switching reads?**
> Shadow reads compare both columns and log mismatches.

**Q: What if the canary sample is too small?**
> Hold or widen carefully; absence of evidence is not safety.

**Q: Why is the business metric a gate?**
> Technical signals can be healthy while the product is broken.

**Q: How long before contract?**
> Past the rollback window and until telemetry shows no reads, including reports.
