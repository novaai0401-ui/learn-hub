---
title: Replication, Sentinel and Cluster
description: Async replication, automatic failover with Sentinel, sharding with 16384 hash slots, hash tags, and the hot-key and big-key problems.
minutes: 15
objectives:
  - Explain asynchronous replication, partial resync and replica reads
  - Describe how Sentinel detects failure and promotes a replica
  - Map keys to Cluster hash slots and co-locate them with hash tags
  - Diagnose hot keys and big keys
---

## Explain it like I'm 10

One Redis server can fail or run out of room. Replication keeps copies. Sentinel watches and promotes a copy if the main one dies. Cluster splits the data across several servers.

Think of a library. Replicas are photocopied branch libraries that follow the main one. Sentinels are guards who, if the main library closes, agree together which branch becomes the new main. Cluster is dividing books by the first letters of their title across 3 buildings.

Tiny example: Cluster has 16,384 numbered drawers called slots. Each key goes into one drawer based on its name, and each server owns some drawers. Writing {user7}:cart and {user7}:profile with the same hash tag puts both in the same drawer.

**Words to know**
- **Replication**: copying data from a primary to replicas.
- **Asynchronous**: the primary does not wait for replicas, so a few writes can be lost on failover.
- **Sentinel**: a process that monitors Redis and runs failover.
- **Failover**: promoting a replica when the primary fails.
- **Cluster**: Redis spread over many primaries.
- **Hash slot**: one of 16,384 buckets keys are mapped to.
- **Hash tag**: the {part} of a key that decides its slot.
- **Big key**: a single key holding so much data it causes slowdowns.
- Where the picture stops working: Cluster does not sort keys alphabetically; it runs a math formula (CRC16) on the key name to pick the slot, so similar names can land far apart.

## Replication

```text
replicaof 10.0.0.5 6379
```

* **Asynchronous**: the primary acknowledges the client before replicas receive the write.
* Initial sync: the primary sends an RDB, then streams the command backlog. After a short disconnect,
  **PSYNC** resumes from the replication backlog offset instead of a full resync (size
  `repl-backlog-size` for your outage window).
* Replicas are read-only by default; reading from them scales reads but returns possibly stale data.
* `min-replicas-to-write 1` + `min-replicas-max-lag 10` make the primary refuse writes when isolated,
  limiting split-brain loss.

## Sentinel

A set of (≥3) Sentinel processes monitor a primary. When a quorum agrees it is down (`+odown`), they
elect a leader Sentinel, promote the best replica (priority, then most replicated offset), repoint the
others, and tell clients the new address. Clients ask Sentinel "where is the primary for `mymaster`?"
rather than hard-coding a host. Sentinel gives HA, **not** sharding.

## Cluster: 16384 hash slots

```text
slot = CRC16(key) mod 16384
```

Each primary owns a range of slots, with replicas for failover (no Sentinel needed). Clients cache the
slot map; a wrong node replies `-MOVED 3999 10.0.0.7:6379` (update map) or `-ASK` during a slot
migration (one-off redirect). Resharding moves slots live with `MIGRATE`.

**Multi-key commands** (`MGET`, `SINTER`, MULTI, Lua) only work when every key is in the same slot —
otherwise `CROSSSLOT`. **Hash tags** fix this: only the part inside `{...}` is hashed.

```redis run
MSET {user:1}:profile ann {user:1}:cart 3 {user:1}:prefs dark
MGET {user:1}:profile {user:1}:cart
KEYS {user:1}:*
```

All three keys hash `user:1`, so they share a slot. Do not overdo it — a tag shared by too many keys
makes one slot (and one node) hot. The emulator is a single node and does not compute slots.

Cluster also supports only database 0, and its consistency is like replication: a failover can lose
recent acknowledged writes.

## Hot keys and big keys

| Problem | Symptom | Find it | Fix |
|---|---|---|---|
| Hot key | one shard at 100% CPU, others idle | `redis-cli --hotkeys` (LFU policy), client metrics, `MONITOR` briefly | L1 cache, replicate key into N copies, read replicas |
| Big key | latency spikes on DEL/expiry/migration, uneven memory | `redis-cli --bigkeys`, `--memkeys`, `MEMORY USAGE` | split into buckets, `UNLINK` instead of DEL, cap list/stream length |

A 10-million-member hash is one key on one slot: it cannot be resharded in pieces, and deleting it with
`DEL` blocks the server. Split by hash bucket (`users:{id mod 1024}`).

## Exercise: co-locate an order

Store an order's header and items so they could be read in one command on a cluster: `{order:77}:hdr`
= `paid` and `{order:77}:items` = `3`. Read both with one command, then list the keys for that tag.

```redis exercise id=hash-tags
# TODO: MSET with hash tags, MGET, KEYS {order:77}*
```

```text expect id=hash-tags
OK
1) "paid"
2) "3"
1) "{order:77}:hdr"
2) "{order:77}:items"
```

```redis solution id=hash-tags
MSET {order:77}:hdr paid {order:77}:items 3
MGET {order:77}:hdr {order:77}:items
KEYS {order:77}*
```

## Exercise: split a big hash

Instead of one huge `users` hash, store users in buckets by `id mod 4`. Put user 1001 (`ann`) in
`users:1`, 1002 (`ben`) in `users:2`, 1005 (`cy`) in `users:1`. Read user 1005 and the size of bucket 1.

```redis exercise id=bucket-hash
# TODO: HSET x3, HGET, HLEN
```

```text expect id=bucket-hash
(integer) 1
(integer) 1
(integer) 1
"cy"
(integer) 2
```

```redis solution id=bucket-hash
HSET users:1 1001 ann
HSET users:2 1002 ben
HSET users:1 1005 cy
HGET users:1 1005
HLEN users:1
```

## Interview check

- **Is Redis replication synchronous?**
  > No, asynchronous: a primary can acknowledge writes that are lost if it fails before replicas receive them. WAIT and min-replicas settings narrow the window.
- **Sentinel vs Cluster?**
  > Sentinel provides monitoring and automatic failover for one primary and its replicas — HA, no sharding. Cluster shards data across primaries by hash slot and has built-in failover.
- **How does Cluster decide where a key lives?**
  > CRC16 of the key (or its `{hash tag}`) mod 16384 gives a slot; each primary owns slot ranges; clients follow MOVED/ASK redirects and cache the map.
- **What is a CROSSSLOT error and how do you avoid it?**
  > A multi-key command or script touched keys in different slots. Use hash tags so related keys share a slot, or split the operation per key.
- **How do you handle a big key?**
  > Find it with --bigkeys / MEMORY USAGE, split it into buckets, cap collections, and remove it with UNLINK (background free) rather than DEL.
