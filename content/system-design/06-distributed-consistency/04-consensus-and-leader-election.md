---
title: Consensus and leader election (Raft concepts)
description: Why consensus is needed, Raft terms, randomized election timeouts, log replication and commit, fencing tokens and leases.
minutes: 17
objectives:
  - Explain Raft roles, terms, elections and the majority rule
  - Simulate an election timeline with randomized timeouts and split votes
  - Use fencing tokens and leases to make leader election safe for external resources
---

## Explain it like I'm 10

Consensus is how a group of machines agrees on one answer, like "who is the leader" or "what is the next entry in the log", even when some machines crash or messages are slow. Raft is a popular, easy-to-follow recipe for it.

Think of a class choosing a team captain. Everyone waits a random little while; if they have not heard from a captain, they stand up, say "vote for me in round 5", and vote for themselves. Each kid votes once per round. Whoever gets more than half becomes captain and keeps saying "I'm still here" so nobody starts a new vote. A captain from an older round must sit down if they hear about a newer round.

Tiny example: 5 nodes need 3 votes to win. If the leader has stored entry 7 on itself and 2 others, that is 3 of 5, so entry 7 is committed.

Words to know:
- **Consensus**: machines agreeing on one value despite failures.
- **Leader election**: choosing which node is in charge.
- **Term**: a numbered round of leadership that only goes up.
- **Majority (quorum)**: more than half of the nodes.
- **Heartbeat**: a regular "I'm alive" message from the leader.
- **Log replication**: the leader copying its list of commands to followers.
- **Commit**: an entry is safe once a majority has stored it.
- **Fencing token**: a number that grows with each new lock holder, so storage rejects an old, paused leader.

## Why consensus

Leader election, configuration, locks and replicated logs all need nodes to **agree on one value despite failures**. FLP (1985) shows deterministic consensus is impossible in a fully asynchronous system with even one crash, so practical protocols (Paxos, Raft, Zab) are always **safe** and are **live** when timing is reasonable (partial synchrony).

Raft (Ongaro and Ousterhout, 2014) is used by etcd (Kubernetes' store), Consul, CockroachDB, TiKV, and Kafka KRaft (ZooKeeper-free metadata, production-ready in Kafka 3.3, ZooKeeper removed in 4.0; see [KRaft vs ZooKeeper](/learn/kafka/02-architecture/03-kraft-vs-zookeeper)).

## Raft in five rules

1. Roles: **follower, candidate, leader**. Time is divided into **terms** (monotonic integers).
2. Followers that hear no heartbeat within a **randomized election timeout** (e.g. 150-300 ms) become candidates, increment the term, vote for themselves and request votes.
3. Each node votes **once per term**, only for a candidate whose log is at least as up to date as its own. A **majority** wins; split votes time out and retry with new random timeouts.
4. The leader appends client commands to its log and replicates with `AppendEntries`; an entry is **committed** once stored on a majority (and from the leader's current term). Committed entries are applied to the state machine.
5. Any node seeing a higher term steps down to follower.

```text
5 nodes, majority = 3, tolerates 2 failures
term 1: S1 leader ---- heartbeats ---->
         S1 crashes
term 2: S3 times out first -> RequestVote -> S2,S4 grant -> S3 leader (3 of 5)
```

## Simulation: election timeline

```js run
// Deterministic Raft-like election. Simplified: no logs, one-tick messages, no packet loss.
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function election(nodes, seed, crashed = []) {
  const r = rng(seed); const alive = nodes.filter(n => !crashed.includes(n));
  let term = 1; const majority = Math.floor(nodes.length / 2) + 1; const log = [];
  for (let round = 0; round < 10; round++) {
    // each alive node picks a timeout in [150,300)
    const timeouts = alive.map(n => [n, 150 + Math.floor(r() * 150)]).sort((a, b) => a[1] - b[1]);
    term++;
    // nodes whose timeout fires within 10 ms of the first become candidates at the same time (split vote risk)
    const first = timeouts[0][1];
    const cands = timeouts.filter(([, t]) => t - first < 10).map(([n]) => n);
    const votes = Object.fromEntries(cands.map(c => [c, 1]));
    // every non-candidate votes for the earliest candidate whose request it receives (first in list)
    for (const [n] of timeouts) if (!cands.includes(n)) votes[cands[0]]++;
    // with several candidates, voters are split between them round-robin instead
    if (cands.length > 1) { for (const c of cands) votes[c] = 1; let i = 0; for (const [n] of timeouts) if (!cands.includes(n)) votes[cands[i++ % cands.length]]++; }
    const winner = cands.find(c => votes[c] >= majority);
    log.push(`term ${term}: candidates ${cands.join(",")} at ${first}ms votes ${JSON.stringify(votes)} -> ${winner ? "leader " + winner : "split vote, retry"}`);
    if (winner) return log;
  }
  log.push("no leader (not enough nodes alive?)");
  return log;
}
election(["S1", "S2", "S3", "S4", "S5"], 4, ["S1"]).forEach(l => console.log(l));
console.log("--- 3 of 5 crashed:");
election(["S1", "S2", "S3", "S4", "S5"], 7, ["S1", "S2", "S3"]).slice(-1).forEach(l => console.log(l));
```

## Fencing tokens and leases

A leader elected via a lock service can still be **paused** (GC, VM migration) past its lease, wake up and write as if it were leader. Fix: every lock grant carries a monotonically increasing **fencing token** (Raft term, etcd revision, ZooKeeper zxid); the storage rejects writes with a token lower than the highest seen.

```bash
# Kubernetes uses Lease objects for controller leader election (Sample output)
kubectl get lease -n kube-system kube-controller-manager -o jsonpath='{.spec.holderIdentity}{" "}{.spec.leaseDurationSeconds}'
```

```text
Sample output
master-0_6f1c2d 15
```

## Exercise: fencing tokens

Implement `storage.write(token, value)` that rejects tokens lower than the highest accepted so far. Replay the scenario where client 1 (token 33) pauses, client 2 gets token 34 and writes, then client 1 wakes and tries to write.

```js exercise id=sd-fencing
const storage = {
  maxToken: 0, value: null,
  write(token, value) {
    // TODO return "ok" or "rejected"
    this.value = value; return "ok";
  },
};
console.log("c1 t33", storage.write(33, "a"));
console.log("c2 t34", storage.write(34, "b"));
console.log("c1 t33 (after GC pause)", storage.write(33, "c"));
console.log("value", storage.value);
```

```text expect id=sd-fencing
c1 t33 ok
c2 t34 ok
c1 t33 (after GC pause) rejected
value b
```

```js solution id=sd-fencing
const storage = {
  maxToken: 0, value: null,
  write(token, value) {
    if (token < this.maxToken) return "rejected";
    this.maxToken = token; this.value = value; return "ok";
  },
};
console.log("c1 t33", storage.write(33, "a"));
console.log("c2 t34", storage.write(34, "b"));
console.log("c1 t33 (after GC pause)", storage.write(33, "c"));
console.log("value", storage.value);
```

## Exercise: commit index

A Raft leader commits the highest log index stored on a majority. Given each node's `matchIndex` (leader included), print the commit index for each cluster state.

```js exercise id=sd-commit-index
function commitIndex(matchIndexes) {
  // TODO sort descending, take the value at position majority-1
  return 0;
}
console.log(commitIndex([7, 7, 5, 4, 2]));
console.log(commitIndex([9, 3, 3]));
console.log(commitIndex([10, 10, 10, 1, 1]));
```

```text expect id=sd-commit-index
5
3
10
```

```js solution id=sd-commit-index
function commitIndex(matchIndexes) {
  const sorted = [...matchIndexes].sort((a, b) => b - a);
  const majority = Math.floor(matchIndexes.length / 2) + 1;
  return sorted[majority - 1];
}
console.log(commitIndex([7, 7, 5, 4, 2]));
console.log(commitIndex([9, 3, 3]));
console.log(commitIndex([10, 10, 10, 1, 1]));
```

> Simplified: real Raft only advances commitIndex by counting replicas for entries from the leader's **current term** (Figure 8 of the paper), to avoid committing an entry that a future leader could overwrite.

## Interview check

**Q: Why are Raft election timeouts randomized?**
> So that followers rarely time out at the same moment; otherwise they would all become candidates, split the vote and retry forever. Randomization makes one candidate usually win quickly.

**Q: Why use 3 or 5 nodes and not 4?**
> A majority of 4 is 3, so 4 nodes tolerate only 1 failure, same as 3, while costing more and adding latency. Odd sizes maximise fault tolerance per node: 2f+1 tolerates f.

**Q: How does Raft guarantee a new leader has all committed entries?**
> Voters reject candidates whose log is less up to date (by last term, then index). A committed entry is on a majority, and any majority of voters overlaps it, so the winner must have it.

**Q: What is a fencing token?**
> A monotonically increasing number issued with each lock/leadership grant. Downstream resources reject requests with older tokens, so a paused former leader cannot corrupt data after losing its lease.

**Q: What happens to a 5-node etcd cluster split 2/3?**
> The side with 3 nodes keeps or elects a leader and continues; the 2-node side cannot reach a majority, so it rejects writes (and linearizable reads). When healed, the minority catches up.
