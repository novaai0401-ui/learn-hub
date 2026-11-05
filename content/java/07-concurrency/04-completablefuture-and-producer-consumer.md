---
title: CompletableFuture and producer-consumer
description: Composing async work with thenApply/thenCompose/thenCombine/allOf, error handling, and the BlockingQueue producer-consumer pattern with poison pills.
minutes: 15
objectives:
  - Chain and combine CompletableFutures and handle failures
  - Explain which executor async stages run on
  - Implement producer-consumer with a bounded BlockingQueue
---

## Explain it like I'm 10

Two ideas here. CompletableFuture lets you plan "when this job finishes, do that next" without standing around waiting. Producer-consumer is a pattern where some threads make work items and others use them, passing them through a shared queue.

CompletableFuture is like ordering pizza and leaving instructions: "when it arrives, cut it, then put half in the fridge". You can also say "when the pizza and the drinks have both arrived, set the table", or "if the shop is closed, make sandwiches instead".

Producer-consumer is a bakery belt with room for 5 trays. Bakers put trays on; packers take them off. Belt full: bakers wait. Belt empty: packers wait. That waiting stops anyone being buried in trays. To say "done for the day", bakers put one special "STOP" tray on the belt per packer: a poison pill.

Example: a price of 100 and a tax rate of 0.2 arrive separately and are combined into 120.

Words to know:
- **Asynchronous**: started now, finished later, without blocking you.
- **CompletableFuture**: a future you can attach next steps to.
- **thenApply / thenCompose / thenCombine**: change the result / chain another async step / join two results.
- **exceptionally**: a fallback if a step failed.
- **BlockingQueue**: put waits when full, take waits when empty.
- **Back-pressure**: slowing producers so the system is not flooded.
- **Poison pill**: a special item telling a consumer to stop.

## CompletableFuture

`Future.get()` blocks; `CompletableFuture` lets you describe *what happens next*.

| Method | Like | Use |
|---|---|---|
| `supplyAsync(supplier, executor)` | start | run a task asynchronously |
| `thenApply(fn)` | `map` | transform the result |
| `thenCompose(fn)` | `flatMap` | next step itself returns a CF (dependent call) |
| `thenCombine(other, bifn)` | zip | two independent results |
| `allOf(...)` / `anyOf(...)` | join all / race | fan-out / fan-in |
| `exceptionally(fn)` / `handle(bifn)` / `whenComplete` | catch | recover or observe failures |
| `orTimeout` / `completeOnTimeout` (Java 9) | timeout | bound latency |

Without an executor argument, `*Async` methods use the **common ForkJoinPool**; pass your own
executor for blocking I/O. Non-async `thenX` stages run on whichever thread completed the
previous stage (or the caller if it was already complete).

```java run
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.*;

public class CfDemo {
    static CompletableFuture<String> fetchUser(int id, Executor ex) {
        return CompletableFuture.supplyAsync(() -> "user" + id, ex);
    }
    static CompletableFuture<Integer> fetchScore(String user, Executor ex) {
        return CompletableFuture.supplyAsync(() -> user.length() * 10, ex);
    }

    public static void main(String[] args) {
        ExecutorService ex = Executors.newFixedThreadPool(4);
        try {
            String r = fetchUser(7, ex)
                .thenCompose(u -> fetchScore(u, ex))          // dependent async call
                .thenApply(s -> "score=" + s)
                .join();
            System.out.println(r);

            CompletableFuture<Integer> price = CompletableFuture.supplyAsync(() -> 100, ex);
            CompletableFuture<Double> rate = CompletableFuture.supplyAsync(() -> 0.2, ex);
            System.out.println("with tax " + price.thenCombine(rate, (p, t) -> p * (1 + t)).join());

            List<CompletableFuture<String>> all = IntStream.rangeClosed(1, 4)
                .mapToObj(i -> fetchUser(i, ex)).collect(Collectors.toList());
            CompletableFuture.allOf(all.toArray(new CompletableFuture[0])).join();
            System.out.println(all.stream().map(CompletableFuture::join).collect(Collectors.toList()));

            String recovered = CompletableFuture.<String>supplyAsync(() -> { throw new IllegalStateException("down"); }, ex)
                .exceptionally(e -> "fallback (" + e.getCause().getMessage() + ")")
                .join();
            System.out.println(recovered);

            String handled = CompletableFuture.supplyAsync(() -> 10 / 0, ex)
                .handle((v, e) -> e == null ? "ok " + v : "failed: " + e.getCause().getClass().getSimpleName())
                .join();
            System.out.println(handled);

            try {
                CompletableFuture.supplyAsync(() -> { throw new IllegalArgumentException("x"); }, ex).join();
            } catch (CompletionException e) {
                System.out.println("join wraps in CompletionException; get() would wrap in ExecutionException");
            }

            String slow = CompletableFuture.supplyAsync(() -> { sleep(2000); return "slow"; }, ex)
                .completeOnTimeout("default-on-timeout", 50, TimeUnit.MILLISECONDS)
                .join();
            System.out.println(slow);
        } finally {
            ex.shutdownNow();
        }
    }

    static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
}
```

## Producer-consumer with BlockingQueue

A **bounded** `BlockingQueue` decouples producers from consumers and gives **back-pressure**:
`put` blocks when full, `take` blocks when empty. Shut consumers down with a **poison pill** (one
sentinel per consumer) or via interruption. This replaces hand-rolled `wait`/`notifyAll` code.

```java run
import java.util.*;
import java.util.concurrent.*;

public class ProducerConsumer {
    private static final int POISON = -1;

    public static void main(String[] args) throws Exception {
        BlockingQueue<Integer> queue = new ArrayBlockingQueue<>(5);   // bounded = back-pressure
        int consumers = 2;
        ExecutorService pool = Executors.newFixedThreadPool(consumers + 1);

        Future<?> producer = pool.submit(() -> {
            try {
                for (int i = 1; i <= 20; i++) queue.put(i);           // blocks when full
                for (int c = 0; c < consumers; c++) queue.put(POISON);
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });

        List<Future<Integer>> sums = new ArrayList<>();
        for (int c = 0; c < consumers; c++) {
            sums.add(pool.submit(() -> {
                int sum = 0;
                while (true) {
                    int item = queue.take();                          // blocks when empty
                    if (item == POISON) return sum;
                    sum += item * item;
                }
            }));
        }

        producer.get();
        int total = 0;
        for (Future<Integer> f : sums) total += f.get();              // split between consumers varies,
        System.out.println("sum of squares 1..20 = " + total);       // the total does not
        pool.shutdown();
    }
}
```

> The `wait()`/`notify()` version: always call them inside `synchronized` on the same monitor, and
> always `wait()` in a **`while`** loop re-checking the condition (spurious wakeups, and another
> consumer may have taken the item). Prefer `notifyAll` unless you can prove `notify` is safe.

## Exercise: combine async results

Using `supplyAsync` with the given executor, fetch the price (`price(sku)`) and the stock
(`stock(sku)`) for each SKU **concurrently**, combine them into `"<sku>: <price> x <stock>"`, and
print in SKU order.

```java exercise id=cf-combine
import java.util.*;
import java.util.concurrent.*;

public class CfCombine {
    static int price(String sku) { return sku.length() * 3; }
    static int stock(String sku) { return sku.charAt(0) - 'a'; }

    public static void main(String[] args) {
        ExecutorService ex = Executors.newFixedThreadPool(4);
        List<String> skus = List.of("apple", "kiwi", "melon");
        List<CompletableFuture<String>> results = new ArrayList<>();
        // TODO: for each sku, supplyAsync price and stock, thenCombine into the line
        for (CompletableFuture<String> f : results) System.out.println(f.join());
        ex.shutdown();
    }
}
```

```text expect id=cf-combine
apple: 15 x 0
kiwi: 12 x 10
melon: 15 x 12
```

```java solution id=cf-combine
import java.util.*;
import java.util.concurrent.*;

public class CfCombine {
    static int price(String sku) { return sku.length() * 3; }
    static int stock(String sku) { return sku.charAt(0) - 'a'; }

    public static void main(String[] args) {
        ExecutorService ex = Executors.newFixedThreadPool(4);
        List<String> skus = List.of("apple", "kiwi", "melon");
        List<CompletableFuture<String>> results = new ArrayList<>();
        for (String sku : skus) {
            CompletableFuture<Integer> p = CompletableFuture.supplyAsync(() -> price(sku), ex);
            CompletableFuture<Integer> s = CompletableFuture.supplyAsync(() -> stock(sku), ex);
            results.add(p.thenCombine(s, (pr, st) -> sku + ": " + pr + " x " + st));
        }
        for (CompletableFuture<String> f : results) System.out.println(f.join());
        ex.shutdown();
    }
}
```

## Exercise: pipeline with a poison pill

The producer puts the words, then a poison pill `"STOP"`. The single consumer must upper-case each
word into `out` and stop at the pill. Implement the consumer loop.

```java exercise id=poison-pill
import java.util.*;
import java.util.concurrent.*;

public class PoisonPill {
    public static void main(String[] args) throws Exception {
        BlockingQueue<String> q = new LinkedBlockingQueue<>(2);
        List<String> out = new ArrayList<>();
        Thread producer = new Thread(() -> {
            try {
                for (String w : List.of("a", "bb", "ccc", "dd")) q.put(w);
                q.put("STOP");
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread consumer = new Thread(() -> {
            // TODO: take until "STOP", adding upper-cased words to out
        });
        producer.start(); consumer.start();
        producer.join(); consumer.join();
        System.out.println(out);
    }
}
```

```text expect id=poison-pill
[A, BB, CCC, DD]
```

```java solution id=poison-pill
import java.util.*;
import java.util.concurrent.*;

public class PoisonPill {
    public static void main(String[] args) throws Exception {
        BlockingQueue<String> q = new LinkedBlockingQueue<>(2);
        List<String> out = new ArrayList<>();
        Thread producer = new Thread(() -> {
            try {
                for (String w : List.of("a", "bb", "ccc", "dd")) q.put(w);
                q.put("STOP");
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread consumer = new Thread(() -> {
            try {
                while (true) {
                    String w = q.take();
                    if (w.equals("STOP")) break;
                    out.add(w.toUpperCase());
                }
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        producer.start(); consumer.start();
        producer.join(); consumer.join();
        System.out.println(out);
    }
}
```

## Interview check

- **`thenApply` vs `thenCompose`?**
  > `thenApply` maps the result synchronously (`T -> U`); `thenCompose` chains a function returning another `CompletableFuture` (`T -> CF<U>`) and flattens it, like `flatMap`.
- **Which thread runs a CompletableFuture stage?**
  > `*Async` variants run on the given executor or the common ForkJoinPool. Non-async stages run on the thread that completed the previous stage, or the calling thread if it was already done. Use a dedicated executor for blocking work.
- **How do you handle errors in a CompletableFuture chain?**
  > `exceptionally` to recover with a value, `handle` to see both result and exception, `whenComplete` to observe without changing. Exceptions arrive wrapped in `CompletionException`; `join` throws it unchecked, `get` throws `ExecutionException`.
- **Why use a bounded queue in producer-consumer?**
  > It applies back-pressure: fast producers block instead of exhausting memory, and it caps latency. Unbounded queues hide overload until OOM.
- **Why must `wait()` be called in a loop?**
  > Spurious wakeups are allowed, and between `notify` and re-acquiring the monitor another thread may change the condition. Re-check it in a `while` before proceeding.
