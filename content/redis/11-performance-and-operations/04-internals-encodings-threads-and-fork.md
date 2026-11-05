---
title: "Internals: encodings, event loop, I/O threads, fork and fragmentation"
description: What happens inside the server - compact encodings like listpack and quicklist, the single-threaded event loop, Redis 6+ I/O threads, the fork and copy-on-write cost of persistence, and memory fragmentation with jemalloc.
minutes: 16
objectives:
  - Name the encoding of each type and the thresholds that convert it
  - Explain the event loop and what I/O threads do and do not parallelise
  - Quantify fork latency and copy-on-write memory during BGSAVE and AOF rewrite
  - Read mem_fragmentation_ratio, use active defrag and size maxmemory with headroom
---

## Explain it like I'm 10

This lesson looks inside Redis: how small values are packed tightly, how one main loop handles every client, how extra threads help with network work, why saving to disk can briefly use more memory, and why memory can get fragmented.

Think of a busy café. One barista (the event loop) makes every drink, one at a time, very fast. Helpers at the counter take orders and hand drinks out (I/O threads). Small orders go in a compact tray (listpack). To take a photo for the records, the café makes a quick ghost copy of itself (fork), and only the parts that change afterwards need real new space (copy-on-write).

Tiny example: a hash with 5 fields uses a listpack; past a size limit it switches to a real hash table. During a save, if half the data changes, memory can grow by up to half.

**Words to know**
- **Encoding**: the internal storage format of a value.
- **listpack / quicklist**: listpack is the compact packed format for small hashes, sets, sorted sets and lists; quicklist is a chain of listpacks used for lists.
- **Event loop**: one thread handling all commands in turn.
- **I/O threads**: helper threads reading and writing network data.
- **fork**: making a child copy of the process.
- **Copy-on-write**: memory pages are only duplicated when one side changes them.
- **Fragmentation**: free memory split into unusable gaps.
- **jemalloc**: the memory allocator Redis uses.

## Encodings: small is contiguous

Every value is a `redisObject` with a type and an **encoding**. Small collections use compact contiguous
encodings, large ones switch (one way) to pointer-based structures.

| Type | Small encoding | Large encoding | Default switch thresholds |
|---|---|---|---|
| String | `int` (fits in a long), `embstr` (<= 44 bytes) | `raw` | length 44 |
| List | `listpack` (7.2+) | `quicklist` (linked list of listpacks) | `list-max-listpack-size -2` (8 KB per node) |
| Hash | `listpack` | `hashtable` | `hash-max-listpack-entries 128`, `-value 64` |
| Set | `intset` (all integers), `listpack` (7.2+) | `hashtable` | `set-max-intset-entries 512`, `set-max-listpack-entries 128` |
| Sorted set | `listpack` | `skiplist` + hashtable | `zset-max-listpack-entries 128`, `-value 64` |

Listpack replaced ziplist (7.0) because ziplist had a cascading-update worst case. A **quicklist** is a doubly
linked list whose nodes are listpacks, optionally LZF-compressed (`list-compress-depth`), which gives O(1) push
and pop at both ends with good memory density.

```text
# sample output (real Redis 7.2)
127.0.0.1:6379> HSET h a 1
(integer) 1
127.0.0.1:6379> OBJECT ENCODING h
"listpack"
127.0.0.1:6379> SADD s 1 2 3
(integer) 3
127.0.0.1:6379> OBJECT ENCODING s
"intset"
127.0.0.1:6379> SADD s hello
(integer) 1
127.0.0.1:6379> OBJECT ENCODING s
"listpack"
127.0.0.1:6379> SET n 12345
OK
127.0.0.1:6379> OBJECT ENCODING n
"int"
127.0.0.1:6379> MEMORY USAGE h
(integer) 72
```

Listpack operations are O(N) inside the blob, which is fine because N <= 128. Raising thresholds to 10 000 to
save memory turns O(1) HGET into a scan and is a classic self-inflicted latency problem.

The emulator does not expose `OBJECT ENCODING`, but `TYPE` shows the logical type that sits above it:

```redis run
SET n 12345
RPUSH q a b c
SADD ids 1 2 3
TYPE n
TYPE q
TYPE ids
```

## The event loop

Redis runs an `ae` event loop on epoll (Linux) / kqueue: one thread waits for readable sockets, parses commands,
executes them against memory, and queues replies. Time events run `serverCron` (by default `hz 10`, 10 times a second)
for active expiry, rehashing, stats and child process checks. Consequences:

* Every command is atomic; no locks are needed.
* One slow command (KEYS, a 1 M element SMEMBERS, a long Lua script) blocks **every** client.
* Throughput is bounded by one core for execution, typically 100k-1M simple ops/s depending on pipelining.

## I/O threads (Redis 6+)

At high connection counts the bottleneck becomes `read()`/`write()` syscalls and protocol parsing, not the
commands. `io-threads 4` lets helper threads do socket writes (and with `io-threads-do-reads yes`, reads and
parsing). **Execution stays on the main thread**, so atomicity is unchanged. It helps with many clients and
TLS; it does not help a workload dominated by slow commands. Redis 8.0 reworked I/O threading (each client is assigned to an I/O thread that reads and parses its queries and writes its replies; the main thread only executes) but kept
the same principle.

Other background threads (bio): lazy freeing (`UNLINK`, `lazyfree-lazy-eviction`, `-expire`, `-server-del`),
AOF fsync, and closing files.

Forks that parallelise execution itself: **KeyDB** (multithreaded with locks), **Dragonfly** (shared-nothing,
one shard per thread), **Valkey 8** (much improved I/O threading, still single-threaded execution). Redis's
answer is more shards.

## Fork and copy-on-write: the persistence tax

`BGSAVE` and `BGREWRITEAOF` call `fork()`. Two costs:

1. **Fork latency**: the kernel copies page tables. Roughly 10-20 ms per GB of RSS on bare metal, worse on some
   VMs (Xen historically about 200+ ms per GB). The main thread is stalled during the fork. See `latest_fork_usec`
   in `INFO stats`.
2. **Copy-on-write memory**: the child shares pages with the parent; every page the parent writes to during the
   snapshot is copied. A write-heavy instance can approach **2x memory** during BGSAVE. Transparent huge pages make
   this far worse (a 1-byte write copies 2 MB), so disable THP (`echo never > /sys/kernel/mm/transparent_hugepage/enabled`).

```text
# sample output
127.0.0.1:6379> INFO persistence
rdb_bgsave_in_progress:1
rdb_last_cow_size:1342177280      # 1.25 GB copied during the last BGSAVE
aof_rewrite_in_progress:0
127.0.0.1:6379> INFO stats
latest_fork_usec:187000           # 187 ms main-thread stall
```

**Loss window by configuration** (on a crash of the primary, ignoring replication):

| Persistence | Data lost on crash | Write latency cost |
|---|---|---|
| None | Everything | None |
| RDB `save 900 1 300 10 60 10000` | Up to the interval since last snapshot (minutes) | Fork spikes |
| AOF `appendfsync no` | OS flush interval, about 30 s | Lowest |
| AOF `everysec` (default) | About 1 s (up to 2 s if fsync is slow) | Low |
| AOF `always` | The last command at most, but throughput collapses on slow disks | High |

`no-appendfsync-on-rewrite yes` skips fsync while a rewrite or BGSAVE child is hammering the disk. It removes
latency spikes at the price of a loss window up to the rewrite duration (Linux defaults about 30 s). Use it where
latency matters more than the last 30 s. `aof-use-rdb-preamble yes` (hybrid; added in 4.0, default `yes` since 5.0) makes rewrites and
restarts faster.

## Fragmentation and jemalloc

Redis uses **jemalloc**, which allocates in size classes. Deleting and resizing values leaves holes the
allocator cannot return to the OS.

* `mem_fragmentation_ratio = used_memory_rss / used_memory`.
  * About 1.0-1.5: healthy.
  * Above 1.5: fragmentation (common after mass deletes or value-size churn). Enable `activedefrag yes`
    (with `active-defrag-ignore-bytes 100mb`, `active-defrag-threshold-lower 10`), which moves values with CPU
    capped by `active-defrag-cycle-max`. A restart or failover also fixes it.
  * Below 1.0: RSS is smaller than what Redis thinks it uses, so **it is swapping**. Treat as an incident.
* With small datasets the ratio is noisy (a 1 MB dataset with 5 MB RSS shows 5.0). Look at `allocator_frag_bytes`
  for absolute size.
* `MEMORY PURGE` asks jemalloc to release dirty pages.

## maxmemory headroom

Set `maxmemory` to leave room for what is not counted as data:

* Copy-on-write during BGSAVE / AOF rewrite (up to the write rate times the fork duration, worst case 2x).
* Replication and client output buffers (`client-output-buffer-limit replica 256mb 64mb 60`).
* Fragmentation.

A common rule: `maxmemory` at about 50-60% of RAM with persistence or replicas, 75-80% for a pure cache with no
fork. Disable swap or set `vm.swappiness=1`, and set `vm.overcommit_memory=1` so fork does not fail.

## Exercise: headroom arithmetic

A node has 32 GB RAM, persistence on, and you expect up to 40% of pages to be rewritten during a BGSAVE.
Store the planned values in a hash and increment a reserve counter in GB to compute what is left for data:
start `reserve` at 0, add 2 (OS), 1 (buffers) and 1 (fragmentation), then read it back.

```redis exercise id=headroom
HSET node:plan ram_gb 32 cow_pct 40
# TODO: INCRBY reserve 2, INCRBY reserve 1, INCRBY reserve 1, then GET reserve
```

```text expect id=headroom
(integer) 2
(integer) 2
(integer) 3
(integer) 4
"4"
```

```redis solution id=headroom
HSET node:plan ram_gb 32 cow_pct 40
INCRBY reserve 2
INCRBY reserve 1
INCRBY reserve 1
GET reserve
```

With 28 GB left and 40% COW, data D must satisfy D x 1.4 <= 28, so `maxmemory` about 20 GB.

## Interview check

- **Why is Redis fast if it is single-threaded?**
  > In-memory data with compact encodings, an epoll event loop with no locks or context switches, and simple O(1) commands. The network is usually the bottleneck; I/O threads (6.0+) take socket work off the main thread while execution stays single-threaded and atomic.
- **What are listpack and quicklist?**
  > Listpack is a contiguous, pointer-free encoding for small hashes, sets, zsets and lists (it replaced ziplist). Quicklist is a linked list of listpack nodes used for larger lists. Collections convert to hashtable or skiplist above thresholds such as 128 entries or 64-byte values.
- **Why does memory jump during BGSAVE?**
  > fork() shares pages copy-on-write; every page written by the parent during the snapshot is duplicated. Write-heavy instances can reach close to 2x, THP makes it worse, and the fork itself stalls the main thread for about 10-20 ms per GB.
- **mem_fragmentation_ratio is 2.1. What do you do? And if it is 0.7?**
  > 2.1 means jemalloc holds freed holes: enable activedefrag or fail over to a fresh replica. 0.7 means the process is swapping: reduce memory or add RAM immediately and lower maxmemory.
- **What does no-appendfsync-on-rewrite trade?**
  > It skips fsync while a rewrite or BGSAVE child is running, removing fsync stalls but allowing up to about 30 s of writes to be lost if the host crashes during the rewrite.
