# Redis track audit (2026-10-26)

Auditor: independent pass under `original-audit-brief.md`. Runtime: the redis-cli emulator in `src/runners/redis.ts`, which has no `WATCH`, `EVAL`/`FCALL`, bitmap, HyperLogLog, geo or stream commands. Two of its quirks: `SMEMBERS` comes back sorted, and `SCAN` returns everything in one call with cursor 0. Lessons flag both. Practice for commands the emulator lacks is done in `js` cells that model the server's logic, and each lab lesson says so at the top.

Verify: `npm run verify:content -- redis --run-cells` gives **42 lessons, 78 exercises, 78 passed, 0 failed, 0 structural problems, 0 run-cell warnings**. Before the audit it was 39 lessons and 70 exercises.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list | 10 | 6 | 4 | 0 | 60.0% |
| 1, after adding 5 tasks from sources (before fill) | 15 | 10 | 5 | 0 | 66.7% |
| 2, after fill (3 new lab lessons, 8 exercises) | 15 | 15 | 0 | 0 | 100% |

Sources used for the added tasks: techprep.app "104 Redis Interview Questions (2026)" (bitmaps/BITOP, geo GEOSEARCH, ACL SETUSER, pipelining, WATCH CAS, Lua), secondtalent.com Redis interview guide (pipelining, sorted-set internals), theexcitedengineer.substack.com sorted-set guide (delay queues). A WebSearch for 2026 Redis interview coding rounds (Glassdoor) found no concrete tasks.

## Per-task grades (final)

| # | Task | R0 | Final | Evidence |
|---|---|---|---|---|
| 1 | Sliding-window limiter (zset) / token bucket (Lua) | C | C | 05/03 run cell + `sliding-decision`; 06/03 `token-bucket` (new) |
| 2 | Leaderboard ZADD/ZREVRANGE/ZRANK/ZINCRBY | C | C | 05/01 `game-leaderboard`, 12/02 `design-leaderboard` |
| 3 | Lock with SET NX PX, Lua safe release, fencing token | P (release script and fence check only described) | C | 08/01 `lock-basic`, `lock-token`; 06/03 `lua-release-fence` (new) |
| 4 | Cache-aside, TTL jitter, stampede protection | C | C | 07/01 `cache-aside`, 07/02 `jitter`, `rebuild-lock` |
| 5 | Job queue LPUSH/BRPOP, LMOVE, then Streams consumer groups | P (streams static only) | C | 03/03 `reliable-take-ack`, `requeue-dead`; 09/03 `pel-autoclaim`, `dead-letter` (new) |
| 6 | Session store with hashes + expiry | C | C | 08/02 run cell + `sliding-session` |
| 7 | HyperLogLog uniques; bitmap DAU | P (exact sets only) | C | 04/04 `dau-bitmap`, `hll-sizing` (new) |
| 8 | Lua check-and-set; WATCH/MULTI optimistic txn | P (static) | C | 06/03 run cell + `watch-retry` (new) |
| 9 | Diagnose slow instance (SLOWLOG, INFO, bigkeys) | C | C | 11/05 `find-bigkey`, `hit-ratio` |
| 10 | Key schema + eviction policy for a workload | C | C | 07/03 `volatile-keys`, 11/04 `headroom` |
| 11 | Delayed/scheduled job queue on a sorted set (added) | - | C | 05/03 run#3, 05/04 run#2, `triage-queue` |
| 12 | Geo radius search GEOADD/GEOSEARCH (added) | - | C (R1: P) | 04/04 `geo-radius` (new) |
| 13 | SCAN + UNLINK delete-by-pattern (added) | - | C | 11/01 `scan-unlink`, 11/03 `offboard-tenant` |
| 14 | Pipelining / batching to cut round trips (added) | - | C | 11/02 `batch-mget` |
| 15 | ACL user with scoped key patterns (added) | - | C | 11/03 `acl-match` |

Note for 5, 7, 8 and 12: the practice is a checked JS model of the exact server logic, not a live Redis command, because the emulator lacks these commands and this audit may only touch `content/redis/`. Adding `WATCH`, `EVAL`, `SETBIT`/`BITOP`, `PF*`, `GEO*` and `X*` to the emulator would let these become native redis exercises.

## Run cells checked against prose

I read all 76 cells in the original dump and all 84 after the fix (8 new). Each cell runs on fresh state in the verifier, but in the browser it shares state with the cells before it. So 12 cells that relied on an earlier cell printed empty or wrong output. 1 cell had wrong logic. All fixed and re-dumped:

| Lesson | Problem | Fix |
|---|---|---|
| 01/02 run#2 | `DEL user:2:name` printed 0 (key came from the previous cell) | seed `SET user:2:name` in the cell, now 1 |
| 02/01 run#2 | first `HSET plan` printed 1 and `HEXISTS email` printed 0, contradicting the "existing object" story | self-contained `user:1002`; HSET 2 then 0, HEXISTS email 1; prose re-worded |
| 03/02 run#2 | MULTI LPUSH/LTRIM on an empty feed: list was just `e7` | seeds 5 entries; now 6 then trimmed back to e6..e2; reading paragraph added |
| 03/03 run#2 | "worker takes j2" but every reply was `(nil)` / empty | seeds `jobs:b j1 j2`; now j2 moves out and back; "head" clarified as the right end workers pop from |
| 05/01 run#2-5 | ranks were all `(nil)`, top-N empty, `ZINCRBY linus` gave "50", `ZREM` 0 | each cell seeds the board (`FLUSHDB` + `ZADD`, commented as demo-only); now 3/0/3, grace/ada/linus, "1250", ZREM 1 |
| 05/02 run#2-3 | descending/paging/ZCOUNT cells all empty/0 | seed prices; now mug/bag/notebook, pen/notebook, bag/mug, lamp; counts 4/1/0 |
| 05/03 run#2 (logic) | sliding window used inclusive lower bounds; prose claimed `(10 70` = 2 | cell uses `(` exclusive bounds; the true answer is 1 (r2 at t=10 is outside), and prose now says so and explains the inclusive trap |

All other cells matched their prose. Examples: the TTL 6 then -2 timeline, the INCRBYFLOAT bulk strings, LREM head and tail counts, the SINTER/SDIFF results, the ZPOPMIN lexicographic tie-break, the MULTI run-time error with the other commands still applied, and the jitter cell leaving only `page:faq`.

## Hand-checked exercises (20)

I worked out the output by hand from real Redis semantics and compared it with `expect`. No mismatch was found in any of them.
Existing (12): `game-leaderboard` (ZREVRANK oli = 2), `personal-best`, `price-filter`, `keyset-pagination`, `sliding-decision` (exclusive bounds 2/1), `triage-queue` (lexicographic tie t101 before t103, ZADD update returns 0), `no-rollback` (runtime INCR error inside EXEC, others applied), `fixed-window`, `recent-purchases` (REV BYSCORE with LIMIT), `retention-sets`, `sliding-session` (TTL 10 after re-EXPIRE), `refresh-keep-ttl`.
New (8, expect written by hand before running): `watch-retry`, `lua-release-fence`, `token-bucket` (0.5 + 2.5 capped to 3), `dau-bitmap` (BITOP reply 2 bytes), `hll-sizing` (12304 bytes, 0.81%, ±812500), `geo-radius` (R = 6372797.560856 m), `pel-autoclaim`, `dead-letter`.

## Fact corrections

1. **Active expiry threshold** (01/06 body and interview answer, 12/01): "repeats while more than 25% expired" is the pre-6.0 rule. Since Redis 6.0, `expire.c` uses `ACTIVE_EXPIRE_CYCLE_ACCEPTABLE_STALE 10`, which is 10% at the default `active-expire-effort 1`. Corrected, with the 25% history noted.
2. **DEBUG SLEEP** (01/06): added that on real Redis it blocks the whole server, and that since 7.0 `DEBUG` is refused by default (`enable-debug-command no`), so it is an emulator-only clock.
3. **Redis 8 I/O threading** (11/04): the vague "reworked I/O threading further" is now specific. Each client is assigned to an I/O thread that reads, parses and writes, and execution stays on the main thread (redis.io 8.0 blog).
4. New content uses `DELEX key IFEQ value` (Redis 8.4+, redis.io command page) as the one-command compare-and-delete alternative to the Lua script.

Spot-checked and correct: SET GET/GETDEL/LPOP count/ZRANGE REV/GT-LT in 6.2; KEEPTTL in 6.0; EXPIRE NX/XX/GT/LT, SINTERCARD, BZMPOP and Functions in 7.0; set listpack in 7.2; HEXPIRE in 7.4; multi-part AOF in 7.0; RSALv2/SSPLv1 from March 2024 (7.4) and AGPLv3 added in Redis 8 (May 2025); listpack thresholds 128/64; intset 512; maxmemory-samples 5; noeviction default; pubsub output buffer 32mb/8mb/60s.

## Files changed

- New: `content/redis/04-sets/04-bitmap-hll-geo-lab.md`, `content/redis/06-transactions-and-atomicity/03-watch-and-lua-lab.md`, `content/redis/09-pubsub-and-streams/03-consumer-group-lab.md`
- Edited: 01/02, 01/06, 02/01, 03/02, 03/03, 05/01, 05/02, 05/03, 11/04, 12/01
