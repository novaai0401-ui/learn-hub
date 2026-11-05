---
title: Cluster resharding, failover and scaling choices
description: How slot migration behaves with MOVED and ASK, what cluster-require-full-coverage does, how cluster failover uses epochs, why Lua keys must share a slot, and how to choose between replicas, Cluster, proxies and multithreaded forks.
minutes: 16
objectives:
  - Trace a request through MOVED and ASK redirects during slot migration
  - Explain cluster-require-full-coverage and epoch-based cluster failover
  - Write Lua and multi-key operations that are valid in Cluster
  - Choose between read replicas, Cluster, proxy sharding and one big node
---

## Explain it like I'm 10

A Redis Cluster can move slots between servers while running, to rebalance load. Clients get redirect messages during the move. This lesson also covers what happens when part of the cluster is down and how to choose a scaling approach.

Think of moving a drawer of books from building A to building B. While the move is happening, a visitor asks A for a book. If the book has already gone, A says "ask B just this once" (ASK). Once the whole drawer has moved, A says "this drawer lives at B now, remember that" (MOVED).

Tiny example: slot 42 moves from A to B. A client asking A for a key in slot 42 that has moved gets ASK to B. After the move, MOVED tells the client to update its map.

**Words to know**
- **Resharding**: moving slots between nodes.
- **MOVED**: a permanent redirect; update your slot map.
- **ASK**: a one-time redirect during migration.
- **cluster-require-full-coverage**: whether the cluster refuses requests if any slot has no owner.
- **Epoch**: a version number used to agree on who owns slots after failover.
- **Multi-key operation**: commands or scripts touching several keys, which must share a slot.
- **Proxy**: a middleman routing requests to the right node.

## Slot migration step by step

Moving slot 7000 from node A to node B (what `redis-cli --cluster reshard` or `rebalance` does):

```text
# sample commands (real Redis 7 cluster)
B> CLUSTER SETSLOT 7000 IMPORTING <A-id>
A> CLUSTER SETSLOT 7000 MIGRATING <B-id>
A> CLUSTER GETKEYSINSLOT 7000 100
A> MIGRATE 10.0.0.2 6379 "" 0 5000 KEYS k1 k2 ...      # atomic per batch, blocks A briefly
   ... repeat until the slot is empty ...
A> CLUSTER SETSLOT 7000 NODE <B-id>
B> CLUSTER SETSLOT 7000 NODE <B-id>
```

How a client request behaves **during** the migration:

| Key is... | A replies | Client does |
|---|---|---|
| Still on A | Normal reply | Nothing |
| Already moved to B | `-ASK 7000 10.0.0.2:6379` | Sends `ASKING` then the command to B, **once**; does not update its slot map |
| After SETSLOT NODE | `-MOVED 7000 10.0.0.2:6379` | Updates its slot map permanently, retries on B |

`ASK` is a one-shot redirect for a slot in flux; `MOVED` means the ownership has changed. Multi-key commands on a
slot that is half migrated get `-TRYAGAIN`. Big keys make `MIGRATE` block both nodes, so find them before resharding.

## Coverage and failover

* `cluster-require-full-coverage yes` (default): if any slot has no live owner, the **whole cluster** stops
  accepting queries (`CLUSTERDOWN`). Set `no` to keep serving the slots that are still covered (partial
  availability; clients get errors only for missing slots). Most caches want `no`.
* **Failover**: nodes gossip over the cluster bus (port + 10000). When a majority of primaries mark a primary
  `FAIL` (after `cluster-node-timeout`), its replicas start an election: the replica with the most recent
  replication offset asks first; primaries grant one vote per **epoch**. A winner increments `currentEpoch`,
  takes a new `configEpoch` and claims the slots; higher configEpoch wins conflicts. Manual: `CLUSTER FAILOVER`
  on a replica (coordinated, no data loss) or `FORCE` / `TAKEOVER`.
* Writes acknowledged by the old primary but not yet replicated are lost, exactly as with Sentinel. A primary
  that is partitioned into the minority stops accepting writes after `cluster-node-timeout`, which bounds the
  split-brain window.
* Minimum production topology: 3 primaries + 3 replicas on separate hosts/zones.

## Lua, transactions and multi-key ops in Cluster

All keys in one `MGET`, `SUNION`, `MULTI/EXEC` or script must hash to the **same slot**, otherwise `-CROSSSLOT`.
Scripts must declare their keys in `KEYS[]` (not build names inside the script) so the client routes to the right
node; accessing an undeclared key on another slot fails. Use hash tags: `{user:42}:cart` and `{user:42}:profile`
share the slot of `user:42`.

```redis run
SET {user:42}:cart 3
SET {user:42}:profile ann
MGET {user:42}:cart {user:42}:profile
```

Too much hash tagging recreates hot shards: tag by an entity (user, tenant), never by a constant like `{all}`.

## Simulating MOVED and ASK

The emulator is a single node, but you can model the routing table the client keeps.

```redis exercise id=slot-routing
# Client slot map: slot -> node
HSET slotmap 7000 A 7001 A
# TODO 1: migration finished; on MOVED the client updates slot 7000 to B (HSET)
# TODO 2: an ASK for 7001 must NOT change the map: read slot 7001 (HGET)
# TODO 3: print the whole map (HGETALL)
```

```text expect id=slot-routing
(integer) 2
(integer) 0
"A"
1) "7000"
2) "B"
3) "7001"
4) "A"
```

```redis solution id=slot-routing
HSET slotmap 7000 A 7001 A
HSET slotmap 7000 B
HGET slotmap 7001
HGETALL slotmap
```

## Scaling reads vs writes

| Approach | Scales | Costs |
|---|---|---|
| One big node | Nothing beyond one core and one host's RAM | Simplest; slow forks and resyncs; single blast radius |
| Primary + read replicas | Reads | Replica reads are **stale** (async), writes still one core |
| Redis Cluster | Reads and writes, memory | Cross-slot limits, cluster-aware clients, resharding ops |
| Client-side sharding (consistent hashing) | Writes and memory | Resharding is manual, no failover coordination |
| Proxy (Twemproxy, Envoy redis proxy, Redis Enterprise proxy) | Writes and memory, dumb clients | Extra hop latency, proxy is a component to run; Twemproxy has no online resharding |

Multithreaded alternatives change the "one core" ceiling: **KeyDB** runs multiple execution threads with locking,
**Dragonfly** is shared-nothing with one shard per thread inside one process, **Redis Enterprise** runs many
single-threaded shards per node behind a proxy, and **Valkey 8** parallelises I/O heavily while keeping single-threaded
execution. They are vertical scale for one host; Cluster is horizontal.

## Interview check

- **What is the difference between MOVED and ASK?**
  > MOVED means the slot now belongs to another node permanently; the client updates its slot map. ASK is a one-shot redirect during migration for a key already moved; the client sends ASKING plus the command to the target and keeps its map.
- **What does cluster-require-full-coverage do?**
  > With yes, any uncovered slot makes the whole cluster refuse queries. With no, the covered slots keep serving, which is usually right for caches.
- **How does Redis Cluster fail over?**
  > Primaries agree a node is FAIL via gossip, its replicas hold an election where each primary votes once per epoch, the winner bumps the configEpoch and takes the slots. Unreplicated writes are lost; minority-side primaries stop writes after node timeout.
- **Can you run a Lua script across shards?**
  > No. All keys must be passed in KEYS and hash to one slot, so use hash tags around the entity id. Cross-shard logic belongs in the application or a saga.
- **Your Redis is CPU-bound on writes. What are the options?**
  > Replicas do not help writes. Shard with Cluster or a proxy, reduce per-command work (pipelining, avoid O(N)), or consider a multithreaded engine like Dragonfly or KeyDB, with its compatibility trade-offs.
