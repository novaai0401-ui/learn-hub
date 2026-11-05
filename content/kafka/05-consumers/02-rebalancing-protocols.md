---
title: Rebalancing - eager, cooperative, static and KIP-848
description: What triggers a rebalance, how eager and incremental cooperative rebalancing differ, how static membership avoids rebalances, and what the new consumer protocol changes.
minutes: 18
objectives:
  - List rebalance triggers and the two liveness timeouts
  - Contrast eager and cooperative rebalancing in terms of paused partitions
  - Explain static membership and the KIP-848 consumer group protocol
---

## Explain it like I'm 10

A rebalance is when a consumer group reshuffles who reads which partition, because someone joined, left or seemed to have died. Older protocols made everyone stop during the shuffle; newer ones move only what is needed.

Think of a relay team handing out lanes. The old way: whenever anyone joins, everybody stops running, hands back their lane, and waits for new lanes. The cooperative way: only the runners whose lanes are changing stop; the rest keep running. Static membership is like having a name tag so a runner who steps out briefly to tie a shoe keeps their lane.

Tiny example: 3 consumers, 6 partitions. Consumer C restarts. With static membership and a 60-second session timeout, it rejoins with the same id within 20 seconds, and no rebalance happens.

Words to know:
- **Rebalance**: redistributing partitions among group members.
- **Eager protocol**: everyone gives up all partitions, then gets new ones.
- **Incremental cooperative**: only moved partitions are paused.
- **Static membership**: a fixed member id that survives restarts.
- **Session timeout / max.poll.interval.ms**: how long before a silent or slow member is removed.
- **KIP-848**: the newer consumer protocol where the broker computes assignments.

## Triggers

* A member joins or leaves (`close()`), or the subscription changes.
* A member's **heartbeats stop** for `session.timeout.ms` (default **45 s** since 3.0; was 10 s). Heartbeats come from a background thread.
* A member does not call `poll()` within `max.poll.interval.ms` (default **5 min**). The client proactively leaves the group. This is the classic "processing took too long" rebalance.
* Partition count of a subscribed topic changes, or a new topic matches a pattern subscription.

The distinction interviewers want: **`session.timeout.ms` detects a dead process; `max.poll.interval.ms` detects a live but stuck processing loop.** Fix slow processing with smaller `max.poll.records` (default 500), faster handlers, or moving work off the poll thread with care for commits.

## Classic protocol: eager

```text
 JoinGroup (all members revoke ALL partitions) -> leader computes plan -> SyncGroup -> resume
 ◄──────────────── nobody in the group consumes anything ────────────────►
```

Every member gives up everything, even partitions that end up with the same owner. With many members or slow `onPartitionsRevoked` handlers this is a long stop-the-world pause.

## Classic protocol: incremental cooperative (KIP-429, 2.4)

With `CooperativeStickyAssignor`, members keep their partitions during the rebalance. Only partitions that must move are revoked, and a second, quick rebalance assigns them to the new owner.

```js run
// Partition-seconds of downtime for a member joining a 3-member group with 12 partitions.
// Simplification: each rebalance round takes `roundMs`; eager pauses all partitions for one round;
// cooperative pauses only moving partitions, for two rounds (revoke, then assign).
function downtime(partitions, before, after, roundMs) {
  const moving = Math.round(partitions * (1 - before / after) );   // partitions that change owner
  return {
    eager: { pausedPartitions: partitions, rounds: 1, partitionMs: partitions * roundMs },
    cooperative: { pausedPartitions: moving, rounds: 2, partitionMs: moving * roundMs * 2 },
  };
}
console.log(downtime(12, 3, 4, 3000));
```

Cooperative takes more rounds but pauses far less work. Kafka Streams and Connect use incremental cooperative rebalancing too (Connect since 2.3).

## Static membership (KIP-345, 2.3)

Set `group.instance.id` to a stable per-instance value (e.g. the Kubernetes pod name in a StatefulSet). A restarting static member that comes back within `session.timeout.ms` gets its old partitions **without any rebalance**. Static members do not send LeaveGroup on close, so rolling restarts stop causing two rebalances per pod.

Trade-off: if the instance really dies, its partitions are unconsumed until the session timeout expires, so tune `session.timeout.ms` to cover a restart but not much more.

## The new consumer protocol (KIP-848)

GA in **Kafka 4.0** (broker side enabled by default; in 3.7–3.9 it was early access/preview). Clients opt in with `group.protocol=consumer` (Java client 4.0+; the default is still `classic`).

* No JoinGroup/SyncGroup barrier and no client-side group leader. Members send a periodic **ConsumerGroupHeartbeat**; the coordinator computes a target assignment with a **server-side assignor** (`group.remote.assignor`, `uniform` or `range`) and reconciles each member incrementally.
* A member only stops consuming the specific partitions it must give up; others are not blocked by one slow member.
* Session timeout and heartbeat interval are configured on the **broker/group** (`group.consumer.session.timeout.ms`, `group.consumer.heartbeat.interval.ms`); the client-side `session.timeout.ms`, `heartbeat.interval.ms` and `partition.assignment.strategy` are not used with the new protocol.
* Classic groups can be converted online (KIP-848 supports upgrading a classic group as members roll to the new protocol).

```properties
# consumer (Java 4.x) opting in
group.protocol=consumer
group.remote.assignor=uniform
```

## Exercise: diagnose the rebalance

Write `cause(event)` for these observations and return `"session-timeout"`, `"max-poll-interval"`, `"member-change"` or `"none"`:

* `heartbeatGapMs > sessionTimeoutMs` → session-timeout
* else `pollGapMs > maxPollIntervalMs` → max-poll-interval
* else `joined || left` (and not static restart within session timeout) → member-change
* static member (`staticId` set) restarting with `downMs < sessionTimeoutMs` → none

```js exercise id=rebalance-cause
function cause(e) {
  // TODO
  return "none";
}
const base = { sessionTimeoutMs: 45000, maxPollIntervalMs: 300000, heartbeatGapMs: 3000, pollGapMs: 1000 };
console.log(cause({ ...base, heartbeatGapMs: 60000 }));
console.log(cause({ ...base, pollGapMs: 420000 }));
console.log(cause({ ...base, joined: true }));
console.log(cause({ ...base, left: true, staticId: "pod-2", downMs: 20000 }));
console.log(cause({ ...base, left: true, staticId: "pod-2", downMs: 90000 }));
```

```text expect id=rebalance-cause
session-timeout
max-poll-interval
member-change
none
member-change
```

```js solution id=rebalance-cause
function cause(e) {
  if (e.heartbeatGapMs > e.sessionTimeoutMs) return "session-timeout";
  if (e.pollGapMs > e.maxPollIntervalMs) return "max-poll-interval";
  if (e.staticId && e.left && e.downMs < e.sessionTimeoutMs) return "none";
  if (e.joined || e.left) return "member-change";
  return "none";
}
const base = { sessionTimeoutMs: 45000, maxPollIntervalMs: 300000, heartbeatGapMs: 3000, pollGapMs: 1000 };
console.log(cause({ ...base, heartbeatGapMs: 60000 }));
console.log(cause({ ...base, pollGapMs: 420000 }));
console.log(cause({ ...base, joined: true }));
console.log(cause({ ...base, left: true, staticId: "pod-2", downMs: 20000 }));
console.log(cause({ ...base, left: true, staticId: "pod-2", downMs: 90000 }));
```

## Interview check

**Q: session.timeout.ms vs max.poll.interval.ms?**
> Session timeout: no heartbeat from the background thread, so the process or network is dead (45 s default). Max poll interval: heartbeats fine but the app has not called `poll()` (5 min default), so processing is stuck or slow. Both evict the member and trigger a rebalance.

**Q: How does cooperative rebalancing reduce impact?**
> Members keep partitions that are not moving and keep consuming them. Only moving partitions are revoked, then reassigned in a follow-up rebalance. Eager revokes everything from everyone.

**Q: What problem does static membership solve?**
> Rolling restarts and brief outages causing rebalances. With `group.instance.id`, a member returning within the session timeout reclaims its partitions with no rebalance.

**Q: What is KIP-848 and how do you enable it?**
> The next-generation consumer group protocol, GA in Kafka 4.0: the broker computes assignments and reconciles members incrementally via heartbeats, removing the global sync barrier. Clients opt in with `group.protocol=consumer`.

**Q: How do you migrate a live group from eager range to cooperative-sticky?**
> Rolling bounce 1: list both assignors, `[CooperativeStickyAssignor, RangeAssignor]`, or keep the 3.0+ default `[RangeAssignor, CooperativeStickyAssignor]`. A client whose list includes any eager-only assignor runs the **EAGER** rebalance protocol, so the group stays eager and safe while members are mixed. The coordinator picks an assignor that every member supports, which is range while old members remain. Rolling bounce 2: remove `RangeAssignor`. Now every member runs COOPERATIVE and cooperative-sticky is the only common assignor. If you jump straight to cooperative-only while range-only members remain, there is no common assignor and JoinGroup fails with `INCONSISTENT_GROUP_PROTOCOL`. Moving a classic group to KIP-848 is a separate migration: roll members to `group.protocol=consumer`, and the coordinator converts the group online (broker `group.consumer.migration.policy`, default `bidirectional`).
