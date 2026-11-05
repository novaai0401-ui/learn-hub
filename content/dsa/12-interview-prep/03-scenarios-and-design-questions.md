---
title: Scenario, debugging and design questions
description: Debugging broken solutions, choosing data structures for real features (rate limiter, undo/redo, leaderboard, autocomplete), and data-structure design rounds.
minutes: 17
objectives:
  - Diagnose classic bugs in submitted solutions quickly
  - Choose and justify data structures for product features
  - Design composite data structures with O(1) or O(log n) operations
---

## Explain it like I'm 10

Some interview questions are not puzzles but real situations: fix this broken solution, or pick the right data structure for a feature like a leaderboard or autocomplete.

**Picture it:** a toolbox challenge. "We need to hang a picture, tighten a bolt, and cut a plank. Which tools?" Each feature has a natural tool: a rate limiter wants a token bucket, undo wants a stack, a leaderboard wants a sorted structure or heap, autocomplete wants a trie.

**Tiny example:** insert, delete and get-random in O(1). Keep an array for random picks and a map from value to index. To delete, swap the item with the last one, update its index in the map, then remove the end. Deleting 2 from [1, 2, 3]: swap with 3 to get [1, 3, 2], pop to [1, 3].

**Words to know:**
- **Debugging scenario**: finding why a given solution is wrong.
- **Token bucket**: a rate limiter that refills tokens over time.
- **Leaderboard**: a ranked list of scores.
- **Autocomplete**: suggestions by prefix.
- **getRandom in O(1)**: uniform random pick in constant time.
- **Data-structure design**: combining structures to meet several cost targets.

## Debugging scenarios

**Scenario 1.** "My BFS solution times out on 10⁵ nodes." Likely causes: `queue.shift()` (O(n) per dequeue), marking visited on dequeue (duplicate enqueues), or `includes` on an array used as the visited set. Fix: a head index, mark on enqueue, use a `Set` or a boolean array.

**Scenario 2.** "Recursive DFS crashes on a big grid." It is a stack overflow (depth up to R·C). Fix: an explicit stack or BFS.

**Scenario 3.** "Subsets returns `[[],[],[],…]`." The code pushes the shared `path` reference. Fix: push `[...path]`.

**Scenario 4.** "Sorting numbers gives `[1, 10, 2]`." The default sort compares strings. Fix: pass a comparator.

**Scenario 5.** "Binary search hangs." It uses `lo = mid` with floor division, or `while (lo <= hi)` with `hi = mid`. Fix: pick one invariant and make both branches shrink the interval.

**Scenario 6.** "Memoised DP is wrong across test cases." The memo is a module-level variable that persists between calls with different inputs. Fix: create the memo per call, or key it by every parameter that varies.

```js run
// Scenario 6 reproduced
const memo = new Map();
function countPaths(r, c) { if (r === 1 || c === 1) return 1; const k = `${r},${c}`; if (memo.has(k)) return memo.get(k); const v = countPaths(r - 1, c) + countPaths(r, c - 1); memo.set(k, v); return v; }
// fine for a pure function of (r,c) ... but with a grid parameter the global memo leaks:
const globalMemo = new Map();
function pathsWithGrid(grid, r = grid.length - 1, c = grid[0].length - 1) {
  if (r < 0 || c < 0 || grid[r][c] === 1) return 0;
  if (r === 0 && c === 0) return 1;
  const k = `${r},${c}`;
  if (globalMemo.has(k)) return globalMemo.get(k);
  const v = pathsWithGrid(grid, r - 1, c) + pathsWithGrid(grid, r, c - 1);
  globalMemo.set(k, v); return v;
}
console.log(countPaths(3, 3), pathsWithGrid([[0, 0], [0, 0]]), pathsWithGrid([[0, 1], [0, 0]]), "<- the last value should be 1 (the global memo leaked)");
```

## Feature-to-structure design

| Feature | Structure | Key operations |
|---|---|---|
| Undo/redo in an editor | two stacks (or a command log with a cursor) | O(1) push/pop; clear redo on new edit |
| Rate limiter per user | Map user → token bucket (tokens, lastRefill) | O(1) per request, lazy refill |
| Sliding-window rate limit | Map user → deque of timestamps | amortized O(1), O(limit) memory |
| Leaderboard top N | Map plus a sorted structure, or a heap of size N | O(log n) update; Redis ZSET (skip list) in production |
| Autocomplete | trie with cached top-k per node | O(prefix) query |
| Recently viewed items | LRU (Map) | O(1) |
| Calendar conflicts | sorted intervals with binary search | O(log n) check, O(n) insert |
| Dependency loading (micro-frontends) | DAG plus topological sort | O(V + E), with cycle detection |

## Exercise: token-bucket rate limiter

`allow(user, now)` returns true if the user has a token. Each user starts with `capacity` tokens, and tokens refill continuously at `ratePerSec`, capped at capacity. Refill lazily on each call, so there are no timers. O(1) per call and O(users) memory.

```js exercise id=dsa-token-bucket
class RateLimiter {
  constructor(capacity, ratePerSec) { this.cap = capacity; this.rate = ratePerSec; this.b = new Map(); }
  allow(user, nowMs) { return true; }
}
const rl = new RateLimiter(3, 1); // burst 3, then 1 per second
const out = [];
for (const t of [0, 10, 20, 30, 500, 1010, 1100, 2100, 5000, 5001, 5002, 5003]) out.push(rl.allow("u1", t) ? 1 : 0);
console.log(out.join(""));
console.log(rl.allow("u2", 5003), rl.allow("u2", 5003), rl.allow("u2", 5003), rl.allow("u2", 5003));
```

```text expect id=dsa-token-bucket
111001011110
true true true false
```

```js solution id=dsa-token-bucket
class RateLimiter {
  constructor(capacity, ratePerSec) { this.cap = capacity; this.rate = ratePerSec; this.b = new Map(); }
  allow(user, nowMs) {
    let s = this.b.get(user);
    if (!s) { s = { tokens: this.cap, last: nowMs }; this.b.set(user, s); }
    s.tokens = Math.min(this.cap, s.tokens + ((nowMs - s.last) / 1000) * this.rate);
    s.last = nowMs;
    if (s.tokens >= 1) { s.tokens -= 1; return true; }
    return false;
  }
}
const rl = new RateLimiter(3, 1); // burst 3, then 1 per second
const out = [];
for (const t of [0, 10, 20, 30, 500, 1010, 1100, 2100, 5000, 5001, 5002, 5003]) out.push(rl.allow("u1", t) ? 1 : 0);
console.log(out.join(""));
console.log(rl.allow("u2", 5003), rl.allow("u2", 5003), rl.allow("u2", 5003), rl.allow("u2", 5003));
```

## Exercise: design a data structure (insert, delete, getRandom in O(1))

`RandomizedSet` supports `insert(x)`, `remove(x)` (both return a boolean) and `getRandom()`. Use an array of values plus a Map from value to index. To remove, swap the element with the last one, then pop. `getRandom` takes an injected `rand()` for determinism.

```js exercise id=dsa-randomized-set
class RandomizedSet {
  constructor(rand) { this.rand = rand; this.vals = []; this.idx = new Map(); }
  insert(x) { return false; }
  remove(x) { return false; }
  getRandom() { return undefined; }
}
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const s = new RandomizedSet(rand);
console.log(s.insert(1), s.insert(2), s.insert(2), s.insert(3), s.remove(2), s.remove(9));
console.log(JSON.stringify(s.vals), JSON.stringify([...s.idx]));
const picks = Array.from({ length: 6 }, () => s.getRandom());
console.log(picks.every((p) => p === 1 || p === 3), picks.join(","));
s.remove(1); s.remove(3);
console.log(s.vals.length, s.getRandom());
```

```text expect id=dsa-randomized-set
true true false true true false
[1,3] [[1,0],[3,1]]
true 1,1,3,1,3,1
0 undefined
```

```js solution id=dsa-randomized-set
class RandomizedSet {
  constructor(rand) { this.rand = rand; this.vals = []; this.idx = new Map(); }
  insert(x) {
    if (this.idx.has(x)) return false;
    this.idx.set(x, this.vals.length);
    this.vals.push(x);
    return true;
  }
  remove(x) {
    if (!this.idx.has(x)) return false;
    const i = this.idx.get(x), last = this.vals[this.vals.length - 1];
    this.vals[i] = last;
    this.idx.set(last, i);
    this.vals.pop();
    this.idx.delete(x);
    return true;
  }
  getRandom() { return this.vals.length ? this.vals[Math.floor(this.rand() * this.vals.length)] : undefined; }
}
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const s = new RandomizedSet(rand);
console.log(s.insert(1), s.insert(2), s.insert(2), s.insert(3), s.remove(2), s.remove(9));
console.log(JSON.stringify(s.vals), JSON.stringify([...s.idx]));
const picks = Array.from({ length: 6 }, () => s.getRandom());
console.log(picks.every((p) => p === 1 || p === 3), picks.join(","));
s.remove(1); s.remove(3);
console.log(s.vals.length, s.getRandom());
```

The order matters in `remove`: update `idx` for `last` before deleting x. When x is the last element itself, the delete must come after the set, which is what the code does.

## Design questions to rehearse

1. **Design a hit counter**: hits in the last 5 minutes. Use a circular array of 300 buckets `(timestamp, count)`, giving O(1) per hit and O(300) per query, or a deque of timestamps.
2. **Design a time-based key-value store**: `get(key, t)` returns the value at the latest timestamp ≤ t. Use a Map from key to an array of (t, value), appended in time order, then binary search (upper_bound − 1).
3. **Design an in-memory file system with `ls`/`mkdir`**: a trie of path segments, with sorted children for `ls`.
4. **Design a snake game**: a deque for the body and a Set for O(1) collision checks.
5. **Design a browser history**: an array plus a cursor, and visiting truncates the forward entries.

## Interview check

**Q: Token bucket vs fixed window vs sliding log?**
> A fixed window is simple, but it allows 2× bursts at window edges. A sliding log (a timestamp deque) is exact but O(limit) memory per user. A sliding window counter (a weighted mix of two windows) is approximate with O(1) memory. A token bucket gives a smooth rate with configurable bursts and O(1) state. It is the default at API gateways (Envoy, NGINX `limit_req` is a leaky bucket).

**Q: Why does RandomizedSet swap with the last element?**
> Removing from the middle of an array is O(n). Swapping the target with the last element and popping is O(1), and updating the moved element's index in the Map keeps the lookups correct.

**Q: How would you implement undo/redo for a collaborative editor?**
> Locally, use two stacks of inverse operations, and clear redo on a new edit. In collaborative editing, undo must be per user and transformed against concurrent operations (OT) or expressed in CRDTs (Yjs's UndoManager tracks origin-scoped items). Plain stacks of snapshots don't work across users.

**Q: A leaderboard with millions of players needs rank lookup. What do you use?**
> A balanced ordered structure with subtree sizes, which gives rank in O(log n). In production that's a Redis sorted set (skip list plus hash): `ZADD` and `ZREVRANK` are O(log n). Shard by score range or use approximate ranks at very large scale.

**Q: How do you debug a solution that passes small tests but fails hidden ones?**
> Check the constraints first: overflow, recursion depth, quadratic hot spots, and the empty or single-element case. Then fuzz against a brute-force oracle with seeded random small inputs and minimise the failing case. Finally, re-check the loop invariants at the boundaries.
