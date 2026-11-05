---
title: Streams, collectors and parallel streams
description: Lazy pipelines, intermediate vs terminal ops, reduce, groupingBy/partitioningBy/toMap, flatMap, and when parallel streams hurt.
minutes: 15
objectives:
  - Build lazy stream pipelines and explain short-circuiting
  - Use groupingBy, partitioningBy, toMap and downstream collectors
  - Explain the pitfalls of parallel streams and side effects
---

## Explain it like I'm 10

A stream is a way to process a group of items as a pipeline of steps: keep some, change them, then gather the results. Collectors are the different ways of gathering at the end, like a list, a count or groups.

Think of a factory conveyor belt. Items ride past stations: "keep only the even ones", "square them", "stop after two". Nothing moves until someone at the end presses "go" and asks for the result. Then items travel one at a time all the way along, so the belt can stop early once it has enough.

Example: from 1 to 6, keep evens (2, 4, 6), square them (4, 16, 36), and keep the first two: [4, 16]. The belt never even squares 6.

Collectors are like sorting bins at the end: group orders by customer, total the money per product, or split into "big" and "small" piles.

Parallel streams put several workers on the belt. That only helps for big, simple jobs, and workers sharing one notebook scribble over each other. A belt runs only once.

Words to know:
- **Stream**: a one-time pipeline over a group of items.
- **Intermediate operation**: a lazy step such as filter or map.
- **Terminal operation**: the final step that starts the work, such as collect.
- **Lazy**: does nothing until a result is asked for.
- **Collector**: a rule for gathering results, such as groupingBy.
- **reduce**: combine all items into one value, such as a sum.

## Pipelines are lazy

A stream = **source → zero or more intermediate ops → one terminal op**. Intermediate ops
(`filter`, `map`, `sorted`, `distinct`, `limit`) build a recipe; nothing runs until the terminal
op (`collect`, `forEach`, `reduce`, `count`, `findFirst`, `anyMatch`). Elements flow through the
whole pipeline **one at a time** (vertically), which is why `limit` and `findFirst` can
short-circuit. A stream can be consumed **only once**.

```java run
import java.util.*;
import java.util.stream.*;

public class StreamBasics {
    public static void main(String[] args) {
        List<Integer> out = Stream.of(1, 2, 3, 4, 5, 6)
            .peek(n -> System.out.println("see " + n))
            .filter(n -> n % 2 == 0)
            .map(n -> n * n)
            .limit(2)                                     // stops pulling after two results
            .collect(Collectors.toList());
        System.out.println(out);

        int sum = IntStream.rangeClosed(1, 100).sum();
        OptionalDouble avg = IntStream.of(3, 5, 10).average();
        System.out.println(sum + " " + avg.getAsDouble());

        int product = Stream.of(1, 2, 3, 4).reduce(1, (a, b) -> a * b);
        System.out.println("product " + product);

        List<List<String>> nested = List.of(List.of("a", "b"), List.of("c"), List.of());
        System.out.println(nested.stream().flatMap(List::stream).collect(Collectors.joining("|", "<", ">")));

        Stream<String> s = Stream.of("x");
        s.count();
        try { s.count(); } catch (IllegalStateException e) { System.out.println("stream already consumed"); }
    }
}
```

## Collectors

```java run
import java.util.*;
import java.util.stream.*;

record Order(String customer, String product, int qty, double price) {
    double total() { return qty * price; }
}

public class CollectorsDemo {
    public static void main(String[] args) {
        List<Order> orders = List.of(
            new Order("ann", "pen", 3, 1.5), new Order("bob", "ink", 1, 7.0),
            new Order("ann", "pad", 2, 4.0), new Order("cat", "pen", 10, 1.5),
            new Order("bob", "pen", 1, 1.5));

        // groupingBy into a TreeMap so the printed order is deterministic
        Map<String, Long> countByCustomer = orders.stream()
            .collect(Collectors.groupingBy(Order::customer, TreeMap::new, Collectors.counting()));
        System.out.println(countByCustomer);

        Map<String, Double> revenueByProduct = orders.stream()
            .collect(Collectors.groupingBy(Order::product, TreeMap::new, Collectors.summingDouble(Order::total)));
        System.out.println(revenueByProduct);

        Map<String, List<String>> productsByCustomer = orders.stream()
            .collect(Collectors.groupingBy(Order::customer, TreeMap::new,
                     Collectors.mapping(Order::product, Collectors.toList())));
        System.out.println(productsByCustomer);

        Map<Boolean, List<String>> bigSmall = orders.stream()
            .collect(Collectors.partitioningBy(o -> o.total() >= 5,
                     Collectors.mapping(o -> o.customer() + ":" + o.product(), Collectors.toList())));
        System.out.println(bigSmall);

        // toMap throws on duplicate keys unless you give a merge function
        try {
            orders.stream().collect(Collectors.toMap(Order::customer, Order::qty));
        } catch (IllegalStateException e) {
            System.out.println("duplicate key -> IllegalStateException");
        }
        Map<String, Integer> qty = orders.stream()
            .collect(Collectors.toMap(Order::customer, Order::qty, Integer::sum, TreeMap::new));
        System.out.println(qty);

        Optional<Order> biggest = orders.stream().max(Comparator.comparingDouble(Order::total));
        System.out.println(biggest.map(Order::customer).orElse("-"));

        DoubleSummaryStatistics stats = orders.stream().mapToDouble(Order::total).summaryStatistics();
        System.out.println(stats.getCount() + " " + stats.getMin() + " " + stats.getMax());
    }
}
```

## Parallel streams: caveats

`parallelStream()` splits work across the **common ForkJoinPool** (size = cores - 1), shared by the
whole JVM. It helps only for large, CPU-bound, easily splittable sources (arrays, `ArrayList`,
`IntStream.range`) with cheap merges. It hurts with:

* small data (fork/join overhead dominates), `LinkedList` or `iterate` sources (poor splitting);
* **blocking I/O** in the pipeline (starves the common pool for everyone else);
* **stateful lambdas or shared mutable state** (data races, wrong answers);
* order-dependent ops (`findFirst`, `limit`, `forEachOrdered`, `sorted`) that force coordination.

```java run
import java.util.*;
import java.util.stream.*;

public class ParallelCaveats {
    public static void main(String[] args) {
        // WRONG: side effect into a non-thread-safe list (can lose elements or throw)
        // List<Integer> bad = new ArrayList<>();
        // IntStream.range(0, 10_000).parallel().forEach(bad::add);

        // RIGHT: let the collector handle the merge
        List<Integer> good = IntStream.range(0, 10_000).parallel().boxed().collect(Collectors.toList());
        System.out.println(good.size() + " first=" + good.get(0) + " last=" + good.get(9999)); // encounter order kept

        long sum = IntStream.rangeClosed(1, 1_000_000).parallel().asLongStream().sum();
        System.out.println(sum);

        // reduce needs an associative op and a true identity; 10 is not an identity for +
        // In parallel, the identity is applied once PER CHUNK: with 4 chunks you would get 50, not 20.
        int right = Stream.of(1, 2, 3, 4).reduce(10, Integer::sum);
        int safe = 10 + Stream.of(1, 2, 3, 4).parallel().reduce(0, Integer::sum);   // true identity
        System.out.println("sequential " + right + ", parallel with real identity " + safe);
    }
}
```

## Exercise: group words by length

Group the words by length into a `TreeMap<Integer, List<String>>`, with each list sorted
alphabetically and without duplicates.

```java exercise id=group-by-length
import java.util.*;
import java.util.stream.*;

public class GroupByLength {
    public static void main(String[] args) {
        List<String> words = List.of("stream", "map", "java", "list", "set", "map", "lambda", "jvm");
        Map<Integer, List<String>> byLen = new TreeMap<>();   // TODO: build with a stream
        System.out.println(byLen);
    }
}
```

```text expect id=group-by-length
{3=[jvm, map, set], 4=[java, list], 6=[lambda, stream]}
```

```java solution id=group-by-length
import java.util.*;
import java.util.stream.*;

public class GroupByLength {
    public static void main(String[] args) {
        List<String> words = List.of("stream", "map", "java", "list", "set", "map", "lambda", "jvm");
        Map<Integer, List<String>> byLen = words.stream()
            .distinct()
            .sorted()
            .collect(Collectors.groupingBy(String::length, TreeMap::new, Collectors.toList()));
        System.out.println(byLen);
    }
}
```

## Exercise: department report

For each department (sorted by name) print `dept avg=<average salary> top=<highest paid name>`.
Average is a double.

```java exercise id=dept-report
import java.util.*;
import java.util.stream.*;

record Emp(String name, String dept, int salary) {}

public class DeptReport {
    public static void main(String[] args) {
        List<Emp> emps = List.of(
            new Emp("a", "eng", 100), new Emp("b", "eng", 200),
            new Emp("c", "ops", 50), new Emp("d", "eng", 150), new Emp("e", "ops", 70));
        // TODO: averagingInt and maxBy downstream collectors
    }
}
```

```text expect id=dept-report
eng avg=150.0 top=b
ops avg=60.0 top=e
```

```java solution id=dept-report
import java.util.*;
import java.util.stream.*;

record Emp(String name, String dept, int salary) {}

public class DeptReport {
    public static void main(String[] args) {
        List<Emp> emps = List.of(
            new Emp("a", "eng", 100), new Emp("b", "eng", 200),
            new Emp("c", "ops", 50), new Emp("d", "eng", 150), new Emp("e", "ops", 70));
        Map<String, Double> avg = emps.stream()
            .collect(Collectors.groupingBy(Emp::dept, TreeMap::new, Collectors.averagingInt(Emp::salary)));
        Map<String, Optional<Emp>> top = emps.stream()
            .collect(Collectors.groupingBy(Emp::dept, Collectors.maxBy(Comparator.comparingInt(Emp::salary))));
        avg.forEach((d, a) -> System.out.println(d + " avg=" + a + " top=" + top.get(d).get().name()));
    }
}
```

## Interview check

- **What does it mean that streams are lazy?**
  > Intermediate operations only describe the pipeline; work happens when a terminal operation pulls elements, one at a time through all stages. This enables short-circuiting (`limit`, `findFirst`, `anyMatch`) and fusing of stages.
- **`map` vs `flatMap`?**
  > `map` transforms each element to exactly one element; `flatMap` maps each element to a stream and concatenates them, flattening one level.
- **What happens with duplicate keys in `Collectors.toMap`?**
  > It throws `IllegalStateException`. Supply a merge function (third argument) and optionally a map supplier.
- **When should you use parallel streams?**
  > Rarely: for large CPU-bound workloads on well-splitting sources with stateless, associative operations, after measuring. Avoid with I/O, small data, shared mutable state, or inside servers where the shared common ForkJoinPool is contended.
- **Can you reuse a stream?**
  > No, a second terminal op throws `IllegalStateException`. Create a new stream from the source or use a `Supplier<Stream<T>>`.
