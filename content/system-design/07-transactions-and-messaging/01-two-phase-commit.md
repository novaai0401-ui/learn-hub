---
title: Distributed transactions and two-phase commit
description: Why cross-service atomicity is hard, how 2PC works, its blocking failure mode, and where XA and Spanner-style commits fit.
minutes: 13
objectives:
  - Walk through 2PC prepare and commit phases and the coordinator log
  - Explain why 2PC blocks when the coordinator fails after prepare
  - Decide when 2PC is acceptable versus sagas
---

## Explain it like I'm 10

Sometimes one action must change data in two different services, and it must happen in both or neither. Two-phase commit (2PC) is a protocol that gets everyone to agree before anything is made final.

Think of a wedding. The officiant (coordinator) first asks each person "do you?" (phase one: prepare and vote). Only if both say yes does the officiant announce "you are married" (phase two: commit). Once you have said "I do", you cannot walk off on your own; you must wait for the announcement. If the officiant faints at that moment, everyone is stuck waiting.

Tiny example: move 10 coins from account A in service 1 to account B in service 2. Both services prepare and vote yes, the coordinator writes "commit", then tells both to apply it.

Words to know:
- **Distributed transaction**: one all-or-nothing change spanning several databases.
- **Coordinator**: the node that runs the vote and announces the decision.
- **Participant**: a database or service taking part in the transaction.
- **Prepare (vote)**: a participant promising it can commit if told to.
- **In doubt**: having voted yes but not yet heard the decision.
- **Blocking**: participants holding locks and waiting because the coordinator is gone.
- **XA**: a standard interface for 2PC across databases.

## The problem

"Debit account in service A and credit in service B atomically." Each service has its own database, so no single local transaction covers both. Options: 2PC (atomic, blocking), sagas (non-atomic, compensating), or redesign so the invariant lives in one service.

## Two-phase commit

```text
coordinator                     participants (A, B)
  | --- PREPARE -------------->  write redo/undo, hold locks, vote
  | <-- YES / NO --------------
  | log decision (COMMIT if all YES, else ABORT)  <- point of no return
  | --- COMMIT / ABORT -------->  apply, release locks
  | <-- ACK -------------------
```

A participant that voted YES is **in doubt**: it must not decide alone. If the coordinator dies after collecting votes but before sending the decision, participants hold locks until it recovers. That is the **blocking** problem. 3PC adds a phase but is not safe under partitions; production systems instead make the coordinator itself fault tolerant by replicating its log with consensus (Spanner runs 2PC over Paxos groups).

Where you meet 2PC: XA transactions (JTA in Java, MySQL XA), Postgres `PREPARE TRANSACTION`, Kafka transactions (a 2PC-like protocol with a transaction coordinator), distributed SQL databases internally.

```sql
-- Postgres participant side (requires max_prepared_transactions > 0)
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
PREPARE TRANSACTION 'tx-42';
-- later, from the coordinator:
COMMIT PREPARED 'tx-42';   -- or ROLLBACK PREPARED 'tx-42'
```

```js run
// 2PC simulation with failure injection.
function twoPC(participants, { coordinatorCrashAfterVotes = false } = {}) {
  const log = [];
  const votes = participants.map(p => { const v = p.canCommit ? "YES" : "NO"; p.state = v === "YES" ? "prepared(locked)" : "aborted"; return v; });
  log.push("votes " + votes.join(","));
  if (coordinatorCrashAfterVotes) {
    log.push("coordinator crashed; participants: " + participants.map(p => `${p.name}=${p.state}`).join(" "));
    return log;
  }
  const decision = votes.every(v => v === "YES") ? "COMMIT" : "ABORT";
  log.push("decision " + decision);
  participants.forEach(p => { p.state = decision === "COMMIT" ? "committed" : "aborted"; });
  log.push(participants.map(p => `${p.name}=${p.state}`).join(" "));
  return log;
}
console.log(twoPC([{ name: "A", canCommit: true }, { name: "B", canCommit: true }]).join(" | "));
console.log(twoPC([{ name: "A", canCommit: true }, { name: "B", canCommit: false }]).join(" | "));
console.log(twoPC([{ name: "A", canCommit: true }, { name: "B", canCommit: true }], { coordinatorCrashAfterVotes: true }).join(" | "));
```

## Exercise: participant recovery

After a crash, a participant reads its local log. Implement `recover(state, coordinatorDecision)`: if it never prepared, it may abort unilaterally; if prepared, it must follow the coordinator's decision, or stay `in-doubt` if the decision is unknown (`null`); if already committed/aborted, keep it.

```js exercise id=sd-2pc-recover
function recover(state, decision) {
  // TODO
  return state;
}
console.log(recover("active", null));
console.log(recover("prepared", "COMMIT"));
console.log(recover("prepared", null));
console.log(recover("committed", null));
```

```text expect id=sd-2pc-recover
aborted
committed
in-doubt
committed
```

```js solution id=sd-2pc-recover
function recover(state, decision) {
  if (state === "active") return "aborted";
  if (state === "prepared") return decision === "COMMIT" ? "committed" : decision === "ABORT" ? "aborted" : "in-doubt";
  return state;
}
console.log(recover("active", null));
console.log(recover("prepared", "COMMIT"));
console.log(recover("prepared", null));
console.log(recover("committed", null));
```

## Interview check

**Q: Why is 2PC called blocking?**
> A participant that voted YES cannot commit or abort on its own. If the coordinator fails before broadcasting the decision, participants hold locks indefinitely until it recovers.

**Q: Why do microservice architectures usually avoid 2PC?**
> It couples availability of all participants (any one down blocks all), holds locks across network calls, needs XA support in every resource (often unavailable for brokers and SaaS APIs), and scales poorly.

**Q: Where is 2PC acceptable?**
> Inside a single database product (distributed SQL), within a trusted cluster with a replicated coordinator, or for rare admin operations. Spanner does 2PC over Paxos-replicated participants, removing the single-coordinator failure.

**Q: What is the point of no return in 2PC?**
> When the coordinator durably logs the commit decision. After that it must drive every participant to commit, retrying until they acknowledge.

**Q: How would you transfer money between two services without 2PC?**
> A saga: reserve/debit in A, credit in B, compensate A on failure; with idempotent steps, an outbox for reliable events and a state machine tracking progress. Or keep both balances in one ledger service.
