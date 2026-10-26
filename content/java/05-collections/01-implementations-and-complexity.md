---
title: Implementations and their complexities
description: ArrayList vs LinkedList vs ArrayDeque, HashSet/LinkedHashSet/TreeSet, the Map family, and Big-O for each.
minutes: 13
objectives:
  - Pick the right List, Set, Map and Queue implementation for a workload
  - Quote the Big-O of common operations
  - Recognise immutable and unmodifiable collections
---

## The hierarchy at a glance

```
Iterable
└── Collection
    ├── List      ArrayList, LinkedList, (Vector, CopyOnWriteArrayList)
    ├── Set       HashSet, LinkedHashSet, TreeSet (SortedSet/NavigableSet), EnumSet
    └── Queue     ArrayDeque, PriorityQueue, LinkedList, BlockingQueue impls
Map (not a Collection)  HashMap, LinkedHashMap, TreeMap, EnumMap, ConcurrentHashMap
```

| Operation | ArrayList | LinkedList | HashMap / HashSet | TreeMap / TreeSet | PriorityQueue |
|---|---|---|---|---|---|
| get(i) / lookup | O(1) | O(n) | O(1) avg | O(log n) | peek O(1) |
| add at end / put | O(1) amortized | O(1) | O(1) avg | O(log n) | offer O(log n) |
| insert/remove in middle | O(n) | O(1) *at a known node*, O(n) to find it | n/a | O(log n) | remove(Object) O(n) |
| contains | O(n) | O(n) | O(1) avg | O(log n) | O(n) |
| ordering | insertion | insertion | none | sorted | heap (only head ordered) |

> In practice **ArrayList beats LinkedList almost always**: contiguous memory is cache-friendly and
> each LinkedList node costs ~24+ bytes of overhead. Use **ArrayDeque** for stacks and queues,
> not `Stack` (synchronized, extends Vector) or `LinkedList`.

```java run
import java.util.*;

public class Implementations {
    public static void main(String[] args) {
        List<String> words = List.of("pear", "apple", "fig", "apple", "kiwi");

        System.out.println(new HashSet<>(words).size());          // dedupe; order unspecified
        System.out.println(new LinkedHashSet<>(words));           // insertion order kept
        System.out.println(new TreeSet<>(words));                 // sorted

        Deque<Integer> stack = new ArrayDeque<>();
        stack.push(1); stack.push(2); stack.push(3);
        System.out.println("pop " + stack.pop() + " peek " + stack.peek());

        Queue<Integer> fifo = new ArrayDeque<>(List.of(1, 2, 3));
        fifo.offer(4);
        System.out.println("poll " + fifo.poll() + " rest " + fifo);

        PriorityQueue<Integer> pq = new PriorityQueue<>(Comparator.reverseOrder());
        pq.addAll(List.of(5, 1, 9, 3));
        StringBuilder sb = new StringBuilder();
        while (!pq.isEmpty()) sb.append(pq.poll()).append(' ');
        System.out.println("max-heap drain: " + sb.toString().trim());

        TreeMap<Integer, String> grades = new TreeMap<>(Map.of(90, "A", 80, "B", 70, "C"));
        System.out.println(grades.floorEntry(85).getValue() + " " + grades.ceilingKey(71) + " " + grades.headMap(80));

        // Immutable factories (Java 9+) reject nulls and mutation
        try {
            List.of(1, 2).add(3);
        } catch (UnsupportedOperationException e) {
            System.out.println("List.of is immutable");
        }
        List<Integer> backing = new ArrayList<>(List.of(1, 2));
        List<Integer> view = Collections.unmodifiableList(backing);
        backing.add(3);
        System.out.println("unmodifiable VIEW sees " + view);      // a view, not a copy
    }
}
```

### `remove(int)` vs `remove(Object)`

`List<Integer>.remove(1)` removes **index 1**; `remove(Integer.valueOf(1))` removes the value. A
classic trick question.

## Exercise: top-K frequent

Return the `k` most frequent words, ordered by descending frequency then alphabetically. Use a
`HashMap` for counting and sort the entries (or use a `PriorityQueue`).

```java exercise id=top-k
import java.util.*;

public class TopK {
    static List<String> topK(String[] words, int k) {
        // TODO
        return new ArrayList<>();
    }

    public static void main(String[] args) {
        String[] w = { "to", "be", "or", "not", "to", "be", "that", "is", "to" };
        System.out.println(topK(w, 2));
        System.out.println(topK(w, 4));
    }
}
```

```text expect id=top-k
[to, be]
[to, be, is, not]
```

```java solution id=top-k
import java.util.*;

public class TopK {
    static List<String> topK(String[] words, int k) {
        Map<String, Integer> counts = new HashMap<>();
        for (String w : words) counts.merge(w, 1, Integer::sum);
        List<String> keys = new ArrayList<>(counts.keySet());
        keys.sort(Comparator.<String>comparingInt(counts::get).reversed().thenComparing(Comparator.naturalOrder()));
        return keys.subList(0, Math.min(k, keys.size()));
    }

    public static void main(String[] args) {
        String[] w = { "to", "be", "or", "not", "to", "be", "that", "is", "to" };
        System.out.println(topK(w, 2));
        System.out.println(topK(w, 4));
    }
}
```

## Exercise: remove by index vs value

Starting from `[10, 1, 20, 1, 30]`, remove the element at index 1, then remove the first
occurrence of the **value** 1, and print the list after each step.

```java exercise id=remove-index-value
import java.util.*;

public class RemoveIndexValue {
    public static void main(String[] args) {
        List<Integer> list = new ArrayList<>(List.of(10, 1, 20, 1, 30));
        // TODO: remove index 1, print; remove value 1, print
        System.out.println(list);
    }
}
```

```text expect id=remove-index-value
[10, 20, 1, 30]
[10, 20, 30]
```

```java solution id=remove-index-value
import java.util.*;

public class RemoveIndexValue {
    public static void main(String[] args) {
        List<Integer> list = new ArrayList<>(List.of(10, 1, 20, 1, 30));
        list.remove(1);
        System.out.println(list);
        list.remove(Integer.valueOf(1));
        System.out.println(list);
    }
}
```

## Interview check

- **ArrayList vs LinkedList?**
  > ArrayList is a resizable array: O(1) random access, amortized O(1) append, O(n) middle insert, and excellent cache locality. LinkedList is a doubly linked list: O(n) access, O(1) insert only at a node you already hold, high per-node overhead. ArrayList wins in nearly all real workloads.
- **How does ArrayList grow?**
  > When full it allocates a new array about 1.5x the old capacity and copies elements, which is why append is amortized O(1). Pre-size with `new ArrayList<>(n)` when you know the size.
- **HashSet vs LinkedHashSet vs TreeSet?**
  > HashSet: O(1) average, no order. LinkedHashSet: same plus insertion order via a linked list. TreeSet: red-black tree, O(log n), sorted, supports range queries (`floor`, `headSet`).
- **What does `Collections.unmodifiableList` return?**
  > A read-only *view*: mutations through it throw, but changes to the backing list are visible. `List.copyOf` / `List.of` produce truly immutable copies that also reject nulls.
- **Why use ArrayDeque instead of Stack?**
  > `Stack` extends the synchronized `Vector` (needless locking) and exposes index-based methods that break the stack abstraction. `ArrayDeque` is faster and implements `Deque`.
