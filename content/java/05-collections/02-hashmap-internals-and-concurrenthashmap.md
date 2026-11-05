---
title: HashMap internals and ConcurrentHashMap
description: Buckets, hash spreading, collisions, treeification, resize, load factor, mutable keys, and how ConcurrentHashMap stays thread-safe.
minutes: 15
objectives:
  - Walk through put/get in a HashMap step by step
  - Explain load factor, resizing and treeification thresholds
  - Contrast HashMap, Hashtable, synchronizedMap and ConcurrentHashMap
---

## Explain it like I'm 10

A HashMap finds a value from its key very quickly. It does this by turning the key into a number, using that number to choose a bucket, and only searching inside that one small bucket. ConcurrentHashMap is a version that many threads can use at the same time safely.

Think of a post office with 16 pigeonholes. Each letter's name is turned into a number, and that number picks the pigeonhole. Two names can land in the same hole; the clerk then reads them one by one, and sorts a very crowded hole into a tree. When the wall is three-quarters full, a wall twice as big is built and the letters re-sorted.

Example: with 16 holes, a key whose number is 21 goes to hole 5. With 32 holes, it moves to hole 21, exactly 16 further along.

Change a key after posting it and the clerk looks in the wrong hole.

With many clerks at once, a normal HashMap gets muddled; ConcurrentHashMap locks just one pigeonhole at a time.

Words to know:
- **Hash code**: a number made from a key.
- **Bucket**: one slot in the map's table.
- **Collision**: two keys landing in the same bucket.
- **Load factor**: how full the table may get before it grows (0.75).
- **Resize**: making the table twice as big and moving entries.
- **Thread-safe**: works correctly when several threads use it at once.
- **Atomic operation**: a step that happens all at once, with nothing sneaking in between.

## How `put` works (Java 8+)

1. `h = key.hashCode(); h ^ (h >>> 16)` — **spread** high bits into low bits.
2. Bucket index = `h & (capacity - 1)` (capacity is always a power of two, default 16).
3. Empty bucket → store a node. Otherwise walk the bucket: if a node has equal hash **and**
   `equals` → replace value; else append.
4. A bucket with more than **8** nodes (and table ≥ 64) becomes a **red-black tree**: worst case
   O(log n) instead of O(n). It reverts below 6.
5. If `size > capacity * loadFactor` (0.75) → **resize**: double the table and rehash; each node
   either stays at index `i` or moves to `i + oldCap`.

`null` key is allowed (one), stored at bucket 0. `get` repeats steps 1-3.

```java run
import java.util.*;

class BadKey {
    final String id;
    BadKey(String id) { this.id = id; }
    @Override public int hashCode() { return 42; }                 // every key collides
    @Override public boolean equals(Object o) { return o instanceof BadKey b && b.id.equals(id); }
}

class MutableKey {
    int v;
    MutableKey(int v) { this.v = v; }
    @Override public int hashCode() { return v; }
    @Override public boolean equals(Object o) { return o instanceof MutableKey m && m.v == v; }
}

public class HashMapInternals {
    static int index(Object key, int capacity) {
        int h = key.hashCode();
        h ^= (h >>> 16);
        return h & (capacity - 1);
    }

    public static void main(String[] args) {
        for (String k : List.of("a", "b", "Aa", "BB"))
            System.out.println(k + " -> bucket " + index(k, 16));   // "Aa" and "BB" share a hashCode

        Map<BadKey, Integer> m = new HashMap<>();
        for (int i = 0; i < 20; i++) m.put(new BadKey("k" + i), i);  // one bucket, treeified past 8
        System.out.println("colliding map still correct: " + m.get(new BadKey("k17")));

        Map<MutableKey, String> mm = new HashMap<>();
        MutableKey key = new MutableKey(1);
        mm.put(key, "one");
        key.v = 2;                                                    // mutate AFTER inserting
        System.out.println("lookup after mutation: " + mm.get(key) + ", size " + mm.size());

        Map<String, Integer> nulls = new HashMap<>();
        nulls.put(null, 0);
        System.out.println("null key ok: " + nulls.get(null));
    }
}
```

> **Mutable keys are a bug**: the entry stays in the bucket for the *old* hash, so `get` looks in
> the wrong bucket. Keys should be immutable (`String`, records, boxed numbers).

### Iteration order

`HashMap` gives **no ordering guarantee**, and the order can change after a resize. Never print a
`HashMap` in a test and expect a fixed order: use `TreeMap` or `LinkedHashMap`.

## Thread safety options

| Map | Locking | nulls | Iterators |
|---|---|---|---|
| `HashMap` | none, not thread-safe (lost updates, corrupted structure) | key and values | fail-fast |
| `Hashtable` | every method `synchronized` (legacy) | none | fail-fast |
| `Collections.synchronizedMap` | one mutex around each call; you must lock manually to iterate or check-then-act | as backing map | fail-fast |
| `ConcurrentHashMap` | CAS for empty bins + `synchronized` on the bin's head node; reads lock-free | **none** | weakly consistent, never throw CME |

`ConcurrentHashMap` (Java 8+) no longer uses segments. Its compound atomic operations
(`merge`, `compute`, `computeIfAbsent`, `putIfAbsent`) are what make it useful: a
`get`-then-`put` sequence is still a race, even on a concurrent map.

```java run
import java.util.*;
import java.util.concurrent.*;

public class ChmDemo {
    public static void main(String[] args) throws Exception {
        Map<String, Integer> racy = new ConcurrentHashMap<>();
        Map<String, Integer> atomic = new ConcurrentHashMap<>();
        ExecutorService pool = Executors.newFixedThreadPool(4);
        List<Future<?>> fs = new ArrayList<>();
        for (int t = 0; t < 4; t++) {
            fs.add(pool.submit(() -> {
                for (int i = 0; i < 10_000; i++) {
                    atomic.merge("hits", 1, Integer::sum);            // atomic read-modify-write
                }
            }));
        }
        for (Future<?> f : fs) f.get();
        pool.shutdown();
        System.out.println("merge total: " + atomic.get("hits"));

        Map<String, List<String>> groups = new ConcurrentHashMap<>();
        groups.computeIfAbsent("even", k -> new CopyOnWriteArrayList<>()).add("2");
        groups.computeIfAbsent("even", k -> new CopyOnWriteArrayList<>()).add("4");
        System.out.println(groups);

        try {
            racy.put("x", null);
        } catch (NullPointerException e) {
            System.out.println("CHM rejects null values");
        }
    }
}
```

## Exercise: bucket arithmetic

Implement `index` exactly as HashMap does (spread then mask) and print the bucket of each key for a
capacity of 16, then for 32 (after a resize). Notice keys either stay or move by exactly 16.

```java exercise id=bucket-index
public class BucketIndex {
    static int index(int hash, int capacity) {
        // TODO: spread and mask
        return 0;
    }

    public static void main(String[] args) {
        int[] hashes = { 5, 21, 37, 100 };
        for (int h : hashes)
            System.out.println(h + ": " + index(h, 16) + " -> " + index(h, 32));
    }
}
```

```text expect id=bucket-index
5: 5 -> 5
21: 5 -> 21
37: 5 -> 5
100: 4 -> 4
```

```java solution id=bucket-index
public class BucketIndex {
    static int index(int hash, int capacity) {
        int h = hash ^ (hash >>> 16);
        return h & (capacity - 1);
    }

    public static void main(String[] args) {
        int[] hashes = { 5, 21, 37, 100 };
        for (int h : hashes)
            System.out.println(h + ": " + index(h, 16) + " -> " + index(h, 32));
    }
}
```

## Exercise: word frequency with merge

Count word occurrences (case-insensitive) with `Map.merge` and print the result sorted by key.

```java exercise id=word-freq
import java.util.*;

public class WordFreq {
    public static void main(String[] args) {
        String text = "the cat and The hat and THE bat";
        Map<String, Integer> counts = new HashMap<>();
        // TODO: count with merge
        System.out.println(new TreeMap<>(counts));
    }
}
```

```text expect id=word-freq
{and=2, bat=1, cat=1, hat=1, the=3}
```

```java solution id=word-freq
import java.util.*;

public class WordFreq {
    public static void main(String[] args) {
        String text = "the cat and The hat and THE bat";
        Map<String, Integer> counts = new HashMap<>();
        for (String w : text.toLowerCase().split(" ")) counts.merge(w, 1, Integer::sum);
        System.out.println(new TreeMap<>(counts));
    }
}
```

## Interview check

- **Walk me through `HashMap.put`.**
  > Spread the key's hashCode, mask with capacity-1 to pick a bucket, walk the bucket comparing hash then `equals`; replace on match or append a node. Treeify a bucket beyond 8 entries (table ≥ 64); resize to double when size exceeds capacity × 0.75.
- **Why is capacity a power of two?**
  > So `hash & (n-1)` replaces the slower modulo, and on resize each entry either stays or moves by exactly `oldCap`, which makes rehashing cheap. The hash spreading compensates for only low bits being used.
- **What happens if you break the equals/hashCode contract?**
  > Equal objects with different hash codes land in different buckets: duplicates appear and lookups fail. Mutating a key after insertion has the same effect.
- **How does ConcurrentHashMap achieve thread safety in Java 8+?**
  > Lock-free reads via volatile fields; writes use CAS to fill an empty bin, otherwise `synchronized` on that bin's first node, so contention is per bucket. Resizing is done cooperatively by multiple threads. It disallows nulls because `get` returning null must unambiguously mean absent.
- **Is `if (!map.containsKey(k)) map.put(k, v)` safe on a ConcurrentHashMap?**
  > No, check-then-act is a race between the two calls. Use `putIfAbsent` or `computeIfAbsent`.
