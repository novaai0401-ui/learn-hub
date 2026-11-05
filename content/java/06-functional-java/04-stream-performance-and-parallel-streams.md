---
title: Stream performance, parallel streams and spliterators
description: Boxing costs with Stream<Integer> vs IntStream, laziness and short-circuiting, when parallel streams help, the common ForkJoinPool, and how spliterators split sources.
minutes: 12
objectives:
  - Avoid boxing with primitive streams and mapToInt
  - Explain laziness, operation fusion and short-circuiting
  - Decide when parallel streams help and avoid common-pool and ordering pitfalls
  - Explain how a Spliterator's splittability and characteristics affect parallelism
---

## Explain it like I'm 10

Some ways of using streams are much slower than others. This lesson covers avoiding wrapped numbers, stopping early, and when splitting work across threads helps or hurts.

Wrapped numbers: marbles each in a gift box are slower to carry than loose ones. Primitive streams use loose numbers.

Stopping early: if you only need the first marble bigger than 6, look until you find one and stop. But a "sort them all" step must look at every marble first, so it acts like a gate.

Splitting work: imagine sharing out a pile of homework among friends. A neat stack of numbered pages is easy to split in half again and again. A chain of pages tied one after another must be walked to find the middle, so it splits badly. And if a friend stops to wait for a phone call, they hold up a team that the whole school shares.

Example: 1000 minus the sum of 1 to 10 is 945. Starting every friend's pile at 1000 instead of 0 gives a wrong answer once the work is split.

Words to know:
- **Boxing**: wrapping a plain number in an object.
- **Short-circuiting**: stopping early once the answer is known.
- **Parallel stream**: a stream whose work is split across threads.
- **Common ForkJoinPool**: the shared group of worker threads parallel streams use.
- **Associative**: grouping does not change the answer, as with addition.
- **Spliterator**: the part that walks a source and splits it into chunks.

## Boxing is the first cost

`Stream<Integer>` holds `Integer` objects: every element is an allocation (outside the -128..127
cache) and a pointer chase. `IntStream`/`LongStream`/`DoubleStream` work on primitives and add
`sum`, `average`, `summaryStatistics`. Convert with `mapToInt`, and back with `boxed()` only when
needed.

```java
int total = list.stream().mapToInt(Integer::intValue).sum();    // no boxing in the pipeline
Integer slow = list.stream().reduce(0, Integer::sum);           // boxes on every step
```

## Laziness and short-circuiting

Intermediate ops are lazy and **fused**: each element flows through the whole pipeline before the
next one starts. `findFirst`, `anyMatch`, `limit` stop early. Stateful ops (`sorted`, `distinct`)
must see everything first.

```java run
import java.util.*;
import java.util.stream.*;

public class StreamLaziness {
    public static void main(String[] args) {
        List<String> log = new ArrayList<>();
        Optional<Integer> first = Stream.of(5, 8, 12, 3, 20)
            .peek(n -> log.add("see " + n))
            .filter(n -> n > 6)
            .map(n -> { log.add("map " + n); return n * 10; })
            .findFirst();
        System.out.println(first.get() + " after " + log);

        log.clear();
        Stream.of(3, 1, 2).peek(n -> log.add("a" + n)).sorted().peek(n -> log.add("b" + n)).findFirst();
        System.out.println("sorted is a barrier: " + log);

        IntSummaryStatistics st = IntStream.rangeClosed(1, 100).summaryStatistics();
        System.out.println(st.getSum() + " " + st.getMin() + " " + st.getMax() + " " + st.getAverage());
    }
}
```

## Parallel streams

`parallel()` splits the source with its **Spliterator** and runs chunks on the **common
ForkJoinPool** (size = cores - 1). It helps only when:

- the data is large (N x cost-per-element roughly > 10,000 simple operations),
- the source splits well: `ArrayList`, arrays, `IntStream.range` split in O(1); `LinkedList`,
  `Stream.iterate`, `BufferedReader.lines()` split badly,
- operations are stateless, non-blocking and associative, and
- merging is cheap (`sum` yes, `Collectors.groupingBy` into a `TreeMap` less so; use `groupingByConcurrent` when order does not matter).

Pitfalls interviewers look for:

| Pitfall | Why |
|---|---|
| Blocking I/O inside `parallel()` | starves the **shared** common pool for the whole JVM (including CompletableFuture defaults) |
| Side effects into an `ArrayList` | data race: lost elements or `ArrayIndexOutOfBoundsException`; use `collect` |
| `findFirst`, `limit`, `forEachOrdered` | ordering constraints kill speed-up; `findAny`/`unordered()` relax them |
| Non-associative `reduce` | `(a, b) -> a - b` gives different answers in parallel |
| Running inside a custom `ForkJoinPool` via `pool.submit(() -> s.parallel()...)` | works, but relies on implementation behaviour |

```java exercise id=parallel-safe
import java.util.*;
import java.util.stream.*;

public class ParallelSafe {
    public static void main(String[] args) {
        // BUG 1: shared mutable list filled from a parallel stream (lossy / may throw)
        // TODO: replace with a collect(...) so the result is always complete and ordered
        List<Integer> squares = new ArrayList<>();
        IntStream.rangeClosed(1, 10_000).parallel().forEach(i -> { synchronized (squares) { squares.add(i * i); } });
        Collections.sort(squares);
        System.out.println("count " + squares.size() + ", first " + squares.get(0) + ", last " + squares.get(squares.size() - 1));

        // BUG 2: non-associative reduce gives wrong answers in parallel
        // TODO: compute 1000 minus the sum of 1..10 correctly, using an associative reduction
        int wrongProne = IntStream.rangeClosed(1, 10).reduce(1000, (a, b) -> a - b);
        System.out.println("1000 - sum(1..10) = " + wrongProne);

        // Boxed vs primitive: same answer, very different cost
        long boxed = IntStream.rangeClosed(1, 1000).boxed().reduce(0, Integer::sum);
        long prim = IntStream.rangeClosed(1, 1000).sum();
        System.out.println("boxed == primitive: " + (boxed == prim));
    }
}
```

```text expect id=parallel-safe
count 10000, first 1, last 100000000
1000 - sum(1..10) = 945
boxed == primitive: true
```

```java solution id=parallel-safe
import java.util.*;
import java.util.stream.*;

public class ParallelSafe {
    public static void main(String[] args) {
        List<Integer> squares = IntStream.rangeClosed(1, 10_000).parallel()
            .map(i -> i * i).boxed().collect(Collectors.toList());     // encounter order preserved
        System.out.println("count " + squares.size() + ", first " + squares.get(0) + ", last " + squares.get(squares.size() - 1));

        int result = 1000 - IntStream.rangeClosed(1, 10).parallel().sum();   // identity 0, associative +
        System.out.println("1000 - sum(1..10) = " + result);

        long boxed = IntStream.rangeClosed(1, 1000).boxed().reduce(0, Integer::sum);
        long prim = IntStream.rangeClosed(1, 1000).sum();
        System.out.println("boxed == primitive: " + (boxed == prim));
    }
}
```

The starter happens to print the right answer sequentially; switch the second stream to
`.parallel()` and the identity `1000` is applied in every chunk, producing nonsense. That is the
point: `reduce(identity, op)` requires `identity` to be a true identity and `op` associative.

## Spliterators

A `Spliterator` is the iterator behind every stream: `tryAdvance` (one element),
`forEachRemaining`, `trySplit` (hand half to another task) and `characteristics()`:

| Characteristic | Lets the framework |
|---|---|
| `SIZED` / `SUBSIZED` | pre-size arrays, split evenly, skip counting |
| `ORDERED` | must respect encounter order |
| `DISTINCT`, `SORTED` | skip `distinct()`/`sorted()` work |
| `IMMUTABLE` / `CONCURRENT` | safe against modification during traversal |

`ArrayList`'s spliterator splits by index halves (balanced); a custom `Iterator` wrapped with
`Spliterators.spliteratorUnknownSize` splits into growing batches and parallelizes poorly.

```java run
import java.util.*;

public class SplitDemo {
    public static void main(String[] args) {
        List<Integer> list = new ArrayList<>();
        for (int i = 0; i < 16; i++) list.add(i);
        Spliterator<Integer> right = list.spliterator();
        Spliterator<Integer> left = right.trySplit();
        System.out.println("left size " + left.estimateSize() + ", right size " + right.estimateSize());
        System.out.println("SIZED? " + right.hasCharacteristics(Spliterator.SIZED)
            + " ORDERED? " + right.hasCharacteristics(Spliterator.ORDERED));
        left.tryAdvance(x -> System.out.println("left starts at " + x));
        right.tryAdvance(x -> System.out.println("right starts at " + x));

        Spliterator<Integer> linked = new LinkedList<>(list).spliterator();
        System.out.println("LinkedList SUBSIZED? " + linked.hasCharacteristics(Spliterator.SUBSIZED));
    }
}
```

## Interview check

- **Why prefer IntStream over Stream<Integer>?**
  > It avoids boxing allocation and unboxing per element and offers primitive terminal ops like sum and summaryStatistics, often several times faster with less GC.
- **When does a parallel stream make things slower?**
  > Small data, cheap per-element work, poorly splitting sources like LinkedList or iterate, ordering constraints, expensive merges, or blocking work that starves the common pool.
- **Which pool runs parallel streams and why does it matter?**
  > The common ForkJoinPool, shared JVM-wide with CompletableFuture's default async executor. Blocking tasks in it slow unrelated code.
- **What are the requirements for reduce in parallel?**
  > The identity must be a true identity for the operator, and the accumulator/combiner must be associative and stateless.
- **What is a Spliterator?**
  > The source abstraction behind streams that can traverse and split itself; its characteristics (SIZED, ORDERED, SUBSIZED...) let the framework split evenly and skip unnecessary work.
