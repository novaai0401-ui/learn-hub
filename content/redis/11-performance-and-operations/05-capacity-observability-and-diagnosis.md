---
title: Capacity planning, observability and diagnosing a slow instance
description: Size a Redis deployment from per-key overhead and growth, back it up and warm it up, export the metrics that matter with alert thresholds, and run a slow-instance diagnosis.
minutes: 15
objectives:
  - Estimate memory from key count, per-key overhead and growth
  - Plan backup and restore with RDB copies and warm-up after a cold start
  - Choose the metrics and alert thresholds to export with redis_exporter
  - Walk through a slow-instance diagnosis with SLOWLOG, INFO and --bigkeys
---

## Explain it like I'm 10

Running Redis well means planning how much memory you need, backing it up, watching the right numbers, and knowing what to check when it gets slow.

Think of planning a school trip lunch. Count the children, how much each eats, and add extra for growth and spills. Keep a spare lunch packed (backup). On the day, a teacher watches signs like "children getting hungry" (metrics) and has a checklist if something goes wrong.

Tiny example: 10 million keys with about 100 bytes of data each is 1 GB. Redis adds roughly 50-70 extra bytes per key, so it is really about 1.7 GB. Keeping data at about 60 percent of RAM, to leave room for saves and buffers, means planning nearly 3 GB. You might alert if memory passes 90 percent of maxmemory or the hit rate stays below 80 percent.

**Words to know**
- **Capacity planning**: working out how much resource you need.
- **Per-key overhead**: extra bytes Redis uses for each key beyond its data.
- **Headroom**: spare capacity kept for spikes and background work.
- **Warm-up**: refilling an empty cache gently so the database is not overloaded.
- **Observability**: being able to see what a system is doing through metrics and logs.
- **Hit rate**: the share of reads found in the cache.
- **Diagnosis**: a step-by-step search for the cause of a problem.

## Sizing from first principles

Memory per key = key bytes + value bytes + overhead. Overhead for a top-level key is roughly **50-70 bytes**
(dict entry, redisObject, SDS headers, expiry entry if it has a TTL), plus allocator rounding.

Worked example: 50 M sessions, 20-byte key, 300-byte value, TTL set.

```text
per key  = 20 + 300 + ~70 overhead      = ~390 B, round to 400 B with jemalloc size classes
dataset  = 50 M x 400 B                  = 20 GB
growth   = 30% a year, plan 18 months    = 20 x 1.3^1.5 = ~30 GB
headroom = maxmemory at ~60% RAM (fork, buffers, fragmentation)
RAM      = 30 / 0.6                      = 50 GB  -> e.g. 4 shards x 16 GB, each with 1 replica
```

Measure instead of guessing: load a representative sample, then `INFO memory` (`used_memory_dataset`) and
`MEMORY USAGE key SAMPLES 0`, and divide by key count. `redis-cli --memkeys` samples per-key memory.
Prefer many medium shards (5-25 GB) over one huge node: faster forks, faster full resyncs and restarts, smaller blast radius.

## Backup and restore

* **Backup**: `BGSAVE` (or rely on `save` rules), wait for `rdb_bgsave_in_progress:0` and a changed `LASTSAVE`, then
  copy `dump.rdb` off the host (S3 with versioning). The RDB file is complete and safe to copy once it has been renamed
  into place. Take backups from a replica to keep fork cost off the primary.
* **Restore**: stop Redis, put the RDB in `dir` with the configured `dbfilename`, and **disable AOF first** if it is
  on (otherwise Redis loads the possibly empty AOF instead of the RDB), start, then `CONFIG SET appendonly yes` to
  regenerate the AOF.
* Test restores regularly and time them: loading takes roughly seconds per GB, so a 50 GB node is minutes of unavailability.
* Managed services: snapshots plus point-in-time is the vendor's RDB/AOF under the hood.

## Warm-up after a cold cache

An empty cache in front of a database is a stampede. Options:

* Restore from the latest RDB rather than starting empty (persistence on a cache is often worth it for this).
* Promote a warm replica instead of restarting the primary.
* Pre-warm from access logs or a "top N keys" list before taking traffic, rate-limited.
* Shift traffic gradually (canary weight) and keep request coalescing / rebuild locks on.

## Observability

Run **redis_exporter** (oliver006) as a sidecar to expose `INFO` as Prometheus metrics, and dashboard them in Grafana.

| Metric (INFO field) | Why | Alert example |
|---|---|---|
| Hit ratio `keyspace_hits / (hits + misses)` | Cache effectiveness | < 0.8 for 15 min (per workload) |
| `evicted_keys` rate | Memory pressure | > 0 sustained on a non-cache, or sudden jump |
| `used_memory / maxmemory` | Headroom | > 90% |
| `mem_fragmentation_ratio` | Fragmentation / swap | > 1.5 or < 1.0 |
| `connected_clients` | Pool leaks | > 80% of `maxclients` |
| `rejected_connections` | Hit `maxclients` | any increase |
| `blocked_clients` | BLPOP/XREAD waiters, or stuck consumers | unexpected growth |
| `instantaneous_ops_per_sec`, command latency (`LATENCY`, `INFO commandstats`) | Load and slow commands | p99 above SLO |
| `master_link_status`, `master_repl_offset` lag | Replication health | link down, lag > N MB |
| `latest_fork_usec`, `rdb_last_bgsave_status` | Persistence | fork > 500 ms, bgsave err |
| `aof_last_write_status` | AOF errors | not ok |

You can keep your own application-side counters in Redis too, and compute the ratio in the app:

```redis run
HINCRBY cache:stats hits 1
HINCRBY cache:stats hits 1
HINCRBY cache:stats hits 1
HINCRBY cache:stats misses 1
HGETALL cache:stats
```

## Diagnosing a slow instance

```text
# sample output from a real investigation
$ redis-cli --latency -h redis.internal          # client-observed RTT
min: 0, max: 212, avg: 3.41 (2519 samples)
$ redis-cli --intrinsic-latency 10               # run ON the host: VM/kernel jitter baseline
Max latency so far: 1 microseconds ... 37 microseconds
127.0.0.1:6379> SLOWLOG GET 2
1) 1) (integer) 10512
   2) (integer) 1761390000
   3) (integer) 184233                           # 184 ms
   4) 1) "HGETALL"
      2) "feature:flags:all"
2) ...
   4) 1) "KEYS"
      2) "session:*"
127.0.0.1:6379> LATENCY DOCTOR
... "fork" event: max 190 ms ... consider disabling THP ...
$ redis-cli --bigkeys
Biggest hash found 'feature:flags:all' has 1843002 fields
```

Checklist, in order: is it client-side (pool exhaustion, RTT) or server-side (`--latency` vs `SLOWLOG`)? O(N) commands
on big keys (fix: HSCAN, split keys, UNLINK)? `KEYS` in code (replace with SCAN)? Fork stalls and THP? Swap
(`mem_fragmentation_ratio < 1`)? Expiry storms (`expired_keys` spikes)? CPU at 100% on one core (shard, or I/O threads
for connection-heavy loads)? Network saturation from a hot key (local cache, replicate the key)?

## Exercise: hit ratio counters

Record 4 hits and 1 miss in `cache:stats` with `HINCRBY`, then print both fields with `HMGET`. (4 / 5 = 80% hit ratio.)

```redis exercise id=hit-ratio
# TODO: HINCRBY cache:stats hits 4, HINCRBY cache:stats misses 1, HMGET cache:stats hits misses
```

```text expect id=hit-ratio
(integer) 4
(integer) 1
1) "4"
2) "1"
```

```redis solution id=hit-ratio
HINCRBY cache:stats hits 4
HINCRBY cache:stats misses 1
HMGET cache:stats hits misses
```

## Exercise: find the big key

Seed three hashes of different sizes, then use `HLEN` on each to find the biggest, the way `--bigkeys` does by sampling.

```redis exercise id=find-bigkey
HSET a f1 1
HSET b f1 1 f2 2 f3 3
HSET c f1 1 f2 2
# TODO: HLEN a, HLEN b, HLEN c
```

```text expect id=find-bigkey
(integer) 1
(integer) 3
(integer) 2
(integer) 1
(integer) 3
(integer) 2
```

```redis solution id=find-bigkey
HSET a f1 1
HSET b f1 1 f2 2 f3 3
HSET c f1 1 f2 2
HLEN a
HLEN b
HLEN c
```

## Interview check

- **How do you size a Redis cluster?**
  > Measure bytes per key on a sample (key + value + about 50-70 bytes overhead), multiply by key count and planned growth, then divide by about 0.6 for fork, buffer and fragmentation headroom. Split into medium shards with replicas.
- **How do you back up and restore Redis?**
  > BGSAVE on a replica, copy the finished dump.rdb off-host with versioning. To restore, place the RDB, disable AOF so it does not load an empty AOF, start, then re-enable AOF. Test and time restores.
- **Which metrics do you alert on?**
  > Memory vs maxmemory, evicted_keys, hit ratio, fragmentation ratio (>1.5 or <1), rejected_connections, connected and blocked clients, replication link and lag, fork time and bgsave/AOF status, and command p99 latency.
- **Walk me through a slow Redis.**
  > Separate client from server latency with --latency, then SLOWLOG for O(N) commands, --bigkeys for oversized keys, LATENCY DOCTOR for fork/THP/AOF, INFO for swap, evictions and CPU, and CLIENT LIST for buffers. Fix by splitting keys, SCAN instead of KEYS, UNLINK, sharding and disabling THP.
- **How do you avoid a stampede after a cache restart?**
  > Load from RDB or promote a warm replica instead of starting empty, pre-warm hot keys from logs, ramp traffic gradually and keep rebuild locks or request coalescing in the app.
