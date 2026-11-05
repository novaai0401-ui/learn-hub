---
title: Comparators, TreeMap, LinkedHashMap LRU and fail-fast iterators
description: Comparable vs Comparator, comparator chaining, NavigableMap, building an LRU cache with LinkedHashMap, and ConcurrentModificationException.
minutes: 14
objectives:
  - Implement Comparable and compose Comparators
  - Build an LRU cache with LinkedHashMap access order
  - Explain fail-fast vs fail-safe iteration and remove safely while iterating
---

## Explain it like I'm 10

Three things: telling Java how to sort, building a cache that forgets the thing used longest ago, and why changing a list while walking it fails.

Sorting: a class can have one built-in order, like names in alphabetical order. You can also hand Java separate sorting rules, like "by team, then by highest score, then by name", and combine them.

The cache is like a small desk that holds only 3 books. Every time you read a book it moves to the top of the pile. When a 4th book arrives, the one at the bottom, the one you have not touched for the longest, goes back to the library. That is "least recently used", or LRU.

Example: put a, b, c on the desk, read a, then add d. b gets returned, leaving c, a, d.

Walking through a list is like a teacher counting children in a line. If children leave mid-count, Java stops with an error. Let the counter remove them, or use "remove if".

Words to know:
- **Comparable**: a class's own natural order.
- **Comparator**: a separate, reusable sorting rule.
- **LRU cache**: a cache that throws out the least recently used item first.
- **Iterator**: an object that walks through a collection one item at a time.
- **Fail-fast**: stopping with an error as soon as a change during the walk is spotted.
- **ConcurrentModificationException**: the error for changing a collection mid-walk.

## Comparable vs Comparator

* **`Comparable<T>`**: the class's *natural order*, one `compareTo` inside the class (`String`,
  `Integer`, `LocalDate`).
* **`Comparator<T>`**: an external strategy; many per type, composable with `comparing`,
  `thenComparing`, `reversed`, `nullsFirst`.

Keep `compareTo` **consistent with equals**: `TreeSet`/`TreeMap` use `compareTo`, not `equals`,
so two objects comparing as 0 are treated as duplicates.

```java run
import java.util.*;

record Emp(String name, String dept, int salary) implements Comparable<Emp> {
    @Override public int compareTo(Emp o) { return name.compareTo(o.name); }   // natural: by name
}

public class Ordering {
    public static void main(String[] args) {
        List<Emp> emps = new ArrayList<>(List.of(
            new Emp("Cara", "eng", 120), new Emp("Abe", "ops", 90),
            new Emp("Bo", "eng", 150), new Emp("Dee", "ops", 90)));

        Collections.sort(emps);
        System.out.println(emps.stream().map(Emp::name).toList());

        emps.sort(Comparator.comparing(Emp::dept)
                            .thenComparing(Emp::salary, Comparator.reverseOrder())
                            .thenComparing(Emp::name));
        emps.forEach(e -> System.out.println(e.dept() + " " + e.salary() + " " + e.name()));

        // Never subtract to compare: overflow flips the sign
        Comparator<Integer> broken = (a, b) -> a - b;
        System.out.println("broken says MIN < MAX? " + (broken.compare(Integer.MIN_VALUE, Integer.MAX_VALUE) < 0));
        System.out.println("Integer.compare says " + (Integer.compare(Integer.MIN_VALUE, Integer.MAX_VALUE) < 0));

        // TreeSet with a comparator that ignores case treats "a" and "A" as duplicates
        TreeSet<String> ci = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        ci.addAll(List.of("b", "A", "a", "B", "c"));
        System.out.println(ci);
    }
}
```

## LinkedHashMap as an LRU cache

`LinkedHashMap(capacity, loadFactor, accessOrder=true)` moves an entry to the tail on every
`get`/`put`. Override `removeEldestEntry` to evict the head when over capacity: a complete LRU
cache in a dozen lines with O(1) operations. (Wrap it with `Collections.synchronizedMap` or use
Caffeine for concurrent use.)

```java run
import java.util.*;

class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    LruCache(int capacity) {
        super(16, 0.75f, true);              // true = access order
        this.capacity = capacity;
    }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}

public class LruDemo {
    public static void main(String[] args) {
        LruCache<String, Integer> c = new LruCache<>(3);
        c.put("a", 1); c.put("b", 2); c.put("c", 3);
        c.get("a");                           // a becomes most recently used
        c.put("d", 4);                        // evicts b (least recently used)
        System.out.println(c.keySet());
    }
}
```

## Fail-fast iterators

`ArrayList`, `HashMap` & co keep a `modCount`. Their iterators snapshot it and throw
`ConcurrentModificationException` if the collection is **structurally modified** other than via
the iterator itself. It is best-effort bug detection, *not* a thread-safety mechanism.
Concurrent collections (`ConcurrentHashMap`, `CopyOnWriteArrayList`) have **weakly consistent /
snapshot** iterators that never throw.

```java run
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

public class FailFast {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        try {
            for (Integer n : nums) if (n % 2 == 0) nums.remove(n);
        } catch (ConcurrentModificationException e) {
            System.out.println("CME from for-each + remove");
        }

        nums = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        Iterator<Integer> it = nums.iterator();
        while (it.hasNext()) if (it.next() % 2 == 0) it.remove();   // safe
        System.out.println(nums);

        nums = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        nums.removeIf(n -> n % 3 == 0);                               // idiomatic
        System.out.println(nums);

        List<Integer> cow = new CopyOnWriteArrayList<>(List.of(1, 2, 3));
        for (Integer n : cow) cow.add(n * 10);                        // iterates a snapshot
        System.out.println(cow);
    }
}
```

## Exercise: sort students

Sort by grade descending, then by name ascending. Use `Comparator` composition, not a hand-written
`compare`.

```java exercise id=sort-students
import java.util.*;

record Student(String name, int grade) {}

public class SortStudents {
    public static void main(String[] args) {
        List<Student> s = new ArrayList<>(List.of(
            new Student("Zed", 85), new Student("Amy", 92),
            new Student("Bob", 85), new Student("Cy", 92), new Student("Dan", 70)));
        // TODO: sort
        s.forEach(x -> System.out.println(x.grade() + " " + x.name()));
    }
}
```

```text expect id=sort-students
92 Amy
92 Cy
85 Bob
85 Zed
70 Dan
```

```java solution id=sort-students
import java.util.*;

record Student(String name, int grade) {}

public class SortStudents {
    public static void main(String[] args) {
        List<Student> s = new ArrayList<>(List.of(
            new Student("Zed", 85), new Student("Amy", 92),
            new Student("Bob", 85), new Student("Cy", 92), new Student("Dan", 70)));
        s.sort(Comparator.comparingInt(Student::grade).reversed().thenComparing(Student::name));
        s.forEach(x -> System.out.println(x.grade() + " " + x.name()));
    }
}
```

## Exercise: LRU with capacity 2

Complete `removeEldestEntry` and the constructor so the cache keeps the 2 most recently used keys.

```java exercise id=lru-two
import java.util.*;

class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) {
        super(16, 0.75f, false);   // TODO: access order?
        this.cap = cap;
    }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) {
        return false;              // TODO
    }
}

public class LruTwo {
    public static void main(String[] args) {
        Lru<Integer, String> c = new Lru<>(2);
        c.put(1, "one"); c.put(2, "two");
        c.get(1);
        c.put(3, "three");
        System.out.println(c.keySet());
        c.get(1);
        c.put(4, "four");
        System.out.println(c.keySet());
    }
}
```

```text expect id=lru-two
[1, 3]
[1, 4]
```

```java solution id=lru-two
import java.util.*;

class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) {
        super(16, 0.75f, true);
        this.cap = cap;
    }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) {
        return size() > cap;
    }
}

public class LruTwo {
    public static void main(String[] args) {
        Lru<Integer, String> c = new Lru<>(2);
        c.put(1, "one"); c.put(2, "two");
        c.get(1);
        c.put(3, "three");
        System.out.println(c.keySet());
        c.get(1);
        c.put(4, "four");
        System.out.println(c.keySet());
    }
}
```

## Interview check

- **Comparable vs Comparator?**
  > `Comparable` defines a single natural order inside the class via `compareTo`. `Comparator` is an external, composable ordering; you can have many and use them for classes you don't own.
- **Why is `(a, b) -> a - b` a bad comparator?**
  > Integer overflow: for large magnitudes with opposite signs the subtraction wraps and returns the wrong sign. Use `Integer.compare` or `Comparator.comparingInt`.
- **How would you build an LRU cache quickly?**
  > Extend `LinkedHashMap` with `accessOrder=true` and override `removeEldestEntry` to return `size() > capacity`. By hand: a HashMap of key → node plus a doubly linked list, both O(1).
- **What is a fail-fast iterator?**
  > It detects structural modification via `modCount` and throws `ConcurrentModificationException` on the next `next()`. Best effort, for catching bugs; it is not a concurrency guarantee. Use `Iterator.remove`, `removeIf`, or a concurrent collection.
- **What is special about TreeMap?**
  > A red-black tree: sorted keys, O(log n) operations, and `NavigableMap` methods such as `floorKey`, `ceilingEntry`, `headMap`, `subMap` for range queries. It uses the comparator, not `equals`, to detect duplicate keys.
