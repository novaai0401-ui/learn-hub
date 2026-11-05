---
title: "Interview builds: LRU cache, custom HashMap, producer-consumer"
description: "The three implement-it-from-scratch questions: an O(1) LRU cache with a hash map and doubly linked list, a chained HashMap with resizing, and a wait/notify bounded buffer."
minutes: 18
objectives:
  - Implement an O(1) LRU cache without LinkedHashMap
  - Implement a hash map with chaining, equals/hashCode and resizing
  - Implement a bounded blocking buffer with wait/notifyAll
---

## Explain it like I'm 10

Some interviews ask you to build famous tools yourself instead of using Java's. This lesson builds three: an LRU cache, a simple hash map, and a bounded buffer shared by two threads.

The LRU cache is a shelf for 2 favourite books plus an index box to find any book instantly. Books are lined up from most to least recently read; reading one moves it to the front, and when a third arrives, the one at the back leaves. Each book knows its neighbours on both sides, so moving one is quick.

The hash map is a row of drawers. A key's number picks a drawer holding a little chain of cards. When the drawers are three-quarters full, build twice as many and re-file every card.

The bounded buffer is a mailbox for 2 letters. The postman waits if it is full; the reader waits if it is empty. Whoever changes it rings a bell, and anyone woken checks the mailbox again, because the bell does not promise it is their turn.

Example: put 1 and 2, read 1, add 3: book 2 leaves.

Words to know:
- **LRU cache**: drops the least recently used item when full.
- **Doubly linked list**: nodes pointing to next and previous.
- **Sentinel node**: a dummy end node that removes special cases.
- **Chaining**: colliding keys kept in a small list per bucket.
- **wait / notifyAll**: pause until signalled / wake every waiter.

## LRU cache from scratch

Interviewers usually forbid `LinkedHashMap`. The design: a `HashMap<K, Node>` for O(1) lookup
and a **doubly linked list** ordered by recency, with **sentinel head and tail** nodes so there
are no null checks. `get` moves the node to the front; `put` inserts at the front and evicts
`tail.prev` when over capacity. Both O(1).

```java run
import java.util.*;

class LruCache<K, V> {
    private final class Node {
        K key; V val; Node prev, next;
        Node(K key, V val) { this.key = key; this.val = val; }
    }

    private final int capacity;
    private final Map<K, Node> map = new HashMap<>();
    private final Node head = new Node(null, null), tail = new Node(null, null);

    LruCache(int capacity) {
        this.capacity = capacity;
        head.next = tail; tail.prev = head;
    }

    V get(K key) {
        Node n = map.get(key);
        if (n == null) return null;
        unlink(n); addFront(n);
        return n.val;
    }

    void put(K key, V val) {
        Node n = map.get(key);
        if (n != null) { n.val = val; unlink(n); addFront(n); return; }
        if (map.size() == capacity) {
            Node lru = tail.prev;
            unlink(lru);
            map.remove(lru.key);                         // why Node stores the key
        }
        n = new Node(key, val);
        map.put(key, n);
        addFront(n);
    }

    private void unlink(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }
    private void addFront(Node n) { n.next = head.next; n.prev = head; head.next.prev = n; head.next = n; }

    @Override public String toString() {
        StringBuilder sb = new StringBuilder("[");
        for (Node n = head.next; n != tail; n = n.next) sb.append(n.key).append(n.next != tail ? ", " : "");
        return sb.append("] (most recent first)").toString();
    }
}

public class LruFromScratch {
    public static void main(String[] args) {
        LruCache<Integer, String> c = new LruCache<>(2);
        c.put(1, "a"); c.put(2, "b");
        System.out.println(c.get(1) + " " + c);
        c.put(3, "c");                                   // evicts 2
        System.out.println(c.get(2) + " " + c);
        c.put(1, "A");                                   // update moves to front
        c.put(4, "d");                                   // evicts 3
        System.out.println(c.get(1) + " " + c.get(3) + " " + c);
    }
}
```

> Thread safety follow-up: wrap `get`/`put` in one lock (`synchronized` or `ReentrantLock`); a
> `ConcurrentHashMap` alone does not protect the list. Production answer: Caffeine.

## A HashMap from scratch

Array of buckets, each a singly linked chain. Index via spread hash & (capacity - 1), compare
with `Objects.equals`, resize at 0.75 load by rehashing into a doubled table. Support a `null`
key by letting `Objects.hashCode(null) == 0`.

```java run
import java.util.Objects;

class MyHashMap<K, V> {
    private static final class Entry<K, V> {
        final K key; V value; Entry<K, V> next;
        Entry(K key, V value, Entry<K, V> next) { this.key = key; this.value = value; this.next = next; }
    }

    private Entry<K, V>[] table;
    private int size;

    @SuppressWarnings("unchecked")
    MyHashMap() { table = (Entry<K, V>[]) new Entry[4]; }

    private static int index(Object key, int len) {
        int h = Objects.hashCode(key);
        return (h ^ (h >>> 16)) & (len - 1);
    }

    V put(K key, V value) {
        int i = index(key, table.length);
        for (Entry<K, V> e = table[i]; e != null; e = e.next) {
            if (Objects.equals(e.key, key)) { V old = e.value; e.value = value; return old; }
        }
        table[i] = new Entry<>(key, value, table[i]);
        if (++size > table.length * 3 / 4) resize();
        return null;
    }

    V get(K key) {
        for (Entry<K, V> e = table[index(key, table.length)]; e != null; e = e.next)
            if (Objects.equals(e.key, key)) return e.value;
        return null;
    }

    V remove(K key) {
        int i = index(key, table.length);
        Entry<K, V> prev = null;
        for (Entry<K, V> e = table[i]; e != null; prev = e, e = e.next) {
            if (Objects.equals(e.key, key)) {
                if (prev == null) table[i] = e.next; else prev.next = e.next;
                size--;
                return e.value;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private void resize() {
        Entry<K, V>[] old = table;
        table = (Entry<K, V>[]) new Entry[old.length * 2];
        for (Entry<K, V> head : old)
            for (Entry<K, V> e = head; e != null; e = e.next) {
                int i = index(e.key, table.length);
                table[i] = new Entry<>(e.key, e.value, table[i]);
            }
    }

    int size() { return size; }
    int capacity() { return table.length; }
}

public class CustomHashMap {
    public static void main(String[] args) {
        MyHashMap<String, Integer> m = new MyHashMap<>();
        for (int i = 0; i < 10; i++) m.put("k" + i, i);
        System.out.println("size " + m.size() + " capacity " + m.capacity());
        System.out.println(m.get("k7") + " " + m.get("nope"));
        System.out.println("old value " + m.put("k7", 70) + ", new " + m.get("k7"));
        m.put(null, -1);
        System.out.println("null key " + m.get(null));
        System.out.println("removed " + m.remove("k3") + ", size " + m.size() + ", get " + m.get("k3"));
    }
}
```

## Bounded buffer with wait/notifyAll

The "no java.util.concurrent allowed" version of producer-consumer. Rules: hold the monitor,
`wait()` in a **while** loop, `notifyAll()` after changing state.

```java run
import java.util.*;

class BoundedBuffer<T> {
    private final Deque<T> items = new ArrayDeque<>();
    private final int capacity;
    BoundedBuffer(int capacity) { this.capacity = capacity; }

    synchronized void put(T item) throws InterruptedException {
        while (items.size() == capacity) wait();     // releases the monitor while waiting
        items.addLast(item);
        notifyAll();
    }

    synchronized T take() throws InterruptedException {
        while (items.isEmpty()) wait();
        T item = items.removeFirst();
        notifyAll();
        return item;
    }
}

public class WaitNotifyBuffer {
    public static void main(String[] args) throws InterruptedException {
        BoundedBuffer<Integer> buf = new BoundedBuffer<>(2);
        List<Integer> consumed = new ArrayList<>();
        Thread producer = new Thread(() -> {
            try { for (int i = 1; i <= 6; i++) buf.put(i); buf.put(-1); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread consumer = new Thread(() -> {
            try {
                for (int x; (x = buf.take()) != -1; ) consumed.add(x * 10);
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        producer.start(); consumer.start();
        producer.join(); consumer.join();
        System.out.println(consumed);                 // single consumer: FIFO order is deterministic
    }
}
```

## Exercise: LRU with hit/miss stats

Using `LinkedHashMap` in access order this time (allowed for this exercise), complete `get` to
count hits and misses. A miss returns `-1`.

```java exercise id=lru-stats
import java.util.*;

class StatsCache {
    private final int cap;
    int hits, misses;
    private final LinkedHashMap<Integer, Integer> map;

    StatsCache(int cap) {
        this.cap = cap;
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<Integer, Integer> e) { return size() > StatsCache.this.cap; }
        };
    }

    int get(int key) {
        // TODO: count hits / misses
        return -1;
    }

    void put(int key, int val) { map.put(key, val); }
}

public class LruStats {
    public static void main(String[] args) {
        StatsCache c = new StatsCache(2);
        c.put(1, 1); c.put(2, 2);
        System.out.println(c.get(1));
        c.put(3, 3);
        System.out.println(c.get(2));
        c.put(4, 4);
        System.out.println(c.get(1) + " " + c.get(3) + " " + c.get(4));
        System.out.println("hits=" + c.hits + " misses=" + c.misses);
    }
}
```

```text expect id=lru-stats
1
-1
-1 3 4
hits=3 misses=2
```

```java solution id=lru-stats
import java.util.*;

class StatsCache {
    private final int cap;
    int hits, misses;
    private final LinkedHashMap<Integer, Integer> map;

    StatsCache(int cap) {
        this.cap = cap;
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<Integer, Integer> e) { return size() > StatsCache.this.cap; }
        };
    }

    int get(int key) {
        Integer v = map.get(key);
        if (v == null) { misses++; return -1; }
        hits++;
        return v;
    }

    void put(int key, int val) { map.put(key, val); }
}

public class LruStats {
    public static void main(String[] args) {
        StatsCache c = new StatsCache(2);
        c.put(1, 1); c.put(2, 2);
        System.out.println(c.get(1));
        c.put(3, 3);
        System.out.println(c.get(2));
        c.put(4, 4);
        System.out.println(c.get(1) + " " + c.get(3) + " " + c.get(4));
        System.out.println("hits=" + c.hits + " misses=" + c.misses);
    }
}
```

## Exercise: hash map containsKey and resize count

Add `containsKey` (true even when the stored value is `null`) and count how many times the
table resized. Starting capacity 4, threshold 0.75: inserting 13 keys resizes at sizes 4, 7 and 13.

```java exercise id=custom-map-contains
import java.util.Objects;

class SimpleMap<K, V> {
    private static final class E<K, V> {
        final K k; V v; E<K, V> next;
        E(K k, V v, E<K, V> next) { this.k = k; this.v = v; this.next = next; }
    }
    @SuppressWarnings("unchecked")
    private E<K, V>[] table = (E<K, V>[]) new E[4];
    private int size;
    int resizes;

    private int idx(Object k, int len) { int h = Objects.hashCode(k); return (h ^ (h >>> 16)) & (len - 1); }

    void put(K k, V v) {
        int i = idx(k, table.length);
        for (E<K, V> e = table[i]; e != null; e = e.next) if (Objects.equals(e.k, k)) { e.v = v; return; }
        table[i] = new E<>(k, v, table[i]);
        if (++size > table.length * 3 / 4) resize();
    }

    boolean containsKey(K k) {
        // TODO
        return false;
    }

    @SuppressWarnings("unchecked")
    private void resize() {
        // TODO: count resizes
        E<K, V>[] old = table;
        table = (E<K, V>[]) new E[old.length * 2];
        for (E<K, V> h : old)
            for (E<K, V> e = h; e != null; e = e.next) {
                int i = idx(e.k, table.length);
                table[i] = new E<>(e.k, e.v, table[i]);
            }
    }

    int capacity() { return table.length; }
}

public class CustomMapContains {
    public static void main(String[] args) {
        SimpleMap<Integer, String> m = new SimpleMap<>();
        for (int i = 0; i < 13; i++) m.put(i, i == 5 ? null : "v" + i);
        System.out.println(m.containsKey(5) + " " + m.containsKey(12) + " " + m.containsKey(99));
        System.out.println("resizes=" + m.resizes + " capacity=" + m.capacity());
    }
}
```

```text expect id=custom-map-contains
true true false
resizes=3 capacity=32
```

```java solution id=custom-map-contains
import java.util.Objects;

class SimpleMap<K, V> {
    private static final class E<K, V> {
        final K k; V v; E<K, V> next;
        E(K k, V v, E<K, V> next) { this.k = k; this.v = v; this.next = next; }
    }
    @SuppressWarnings("unchecked")
    private E<K, V>[] table = (E<K, V>[]) new E[4];
    private int size;
    int resizes;

    private int idx(Object k, int len) { int h = Objects.hashCode(k); return (h ^ (h >>> 16)) & (len - 1); }

    void put(K k, V v) {
        int i = idx(k, table.length);
        for (E<K, V> e = table[i]; e != null; e = e.next) if (Objects.equals(e.k, k)) { e.v = v; return; }
        table[i] = new E<>(k, v, table[i]);
        if (++size > table.length * 3 / 4) resize();
    }

    boolean containsKey(K k) {
        for (E<K, V> e = table[idx(k, table.length)]; e != null; e = e.next)
            if (Objects.equals(e.k, k)) return true;
        return false;
    }

    @SuppressWarnings("unchecked")
    private void resize() {
        resizes++;
        E<K, V>[] old = table;
        table = (E<K, V>[]) new E[old.length * 2];
        for (E<K, V> h : old)
            for (E<K, V> e = h; e != null; e = e.next) {
                int i = idx(e.k, table.length);
                table[i] = new E<>(e.k, e.v, table[i]);
            }
    }

    int capacity() { return table.length; }
}

public class CustomMapContains {
    public static void main(String[] args) {
        SimpleMap<Integer, String> m = new SimpleMap<>();
        for (int i = 0; i < 13; i++) m.put(i, i == 5 ? null : "v" + i);
        System.out.println(m.containsKey(5) + " " + m.containsKey(12) + " " + m.containsKey(99));
        System.out.println("resizes=" + m.resizes + " capacity=" + m.capacity());
    }
}
```

## Interview check

- **How do you make an LRU cache O(1) for both get and put?**
  > HashMap from key to node for O(1) lookup, plus a doubly linked list ordered by recency for O(1) move-to-front and eviction from the tail. Sentinel head/tail nodes remove edge cases; nodes store their key so eviction can delete from the map.
- **Why a doubly linked list rather than singly?**
  > Removing an arbitrary node in O(1) needs its predecessor; a `prev` pointer provides it without a traversal.
- **In your custom HashMap, what happens if a key's hashCode changes after insertion?**
  > It stays in the old bucket, so lookups with the new hash miss it and you may insert a duplicate. Keys must be effectively immutable with respect to `equals`/`hashCode`.
- **Why does `wait()` need to be inside `synchronized` and a while loop?**
  > `wait` releases the monitor the caller must hold (otherwise `IllegalMonitorStateException`), and on waking the condition may be false again due to spurious wakeups or another thread getting there first, so it must be re-checked.
- **How would you make your LRU cache thread-safe and why not just use ConcurrentHashMap?**
  > Guard `get` and `put` with one lock because each operation updates both the map and the list atomically; a concurrent map alone leaves the list racy. For high throughput use a segmented design or Caffeine.
