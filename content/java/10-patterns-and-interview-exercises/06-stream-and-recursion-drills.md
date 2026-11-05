---
title: "Warm-up drills: stream puzzles, Fibonacci and binary search"
description: "The short problems that open many Java interviews: top-N and second-highest salary with streams, first non-repeating character, Fibonacci from naive recursion to memoised and iterative, and an overflow-safe binary search."
minutes: 15
objectives:
  - Solve top-N, second-highest and first-unique questions with streams and explain the edge cases
  - Move Fibonacci from exponential recursion to memoised and O(1)-space iterative versions
  - Write an iterative binary search with the overflow-safe midpoint and lower-bound semantics
---

## Explain it like I'm 10

These short warm-ups open many Java interviews: stream puzzles about salaries and letters, Fibonacci numbers, and binary search. The code is short; the real test is the tricky cases.

Stream puzzles: "top 3 earners?" or "second-highest salary?" The catch: if two people tie for the top, the second-highest distinct salary is the next different number. For "first letter that appears only once", you must remember the order letters appeared.

Fibonacci is 0, 1, 1, 2, 3, 5, 8, each number the sum of the two before. The naive way is asking two friends, who each ask two more, repeating the same questions thousands of times. Writing answers in a notebook (memoisation), or just counting forward, is far faster.

Binary search is "think of a number from 1 to 100; higher or lower?" Each guess halves the range. Find the middle carefully: adding two huge numbers first can overflow.

Example: in "programming", the first letter appearing only once is "p".

Words to know:
- **distinct**: keeping one of each value.
- **Memoisation**: remembering answers already worked out.
- **Recursion**: a method calling itself on a smaller problem.
- **Binary search**: finding a value in a sorted list by halving.
- **Lower bound**: the first position whose value is at least the key.
- **Overflow**: a number too big for its type, wrapping around.

## Stream puzzles interviewers type into a shared editor

These come up in nearly every Java 8+ screen. The answer is short; the follow-up questions are
about the edge cases.

| Prompt | Stream shape | Edge case to say out loud |
|---|---|---|
| Top-N salaries | `sorted(comparing(...).reversed()).limit(n)` | ties: by name? distinct salaries? |
| Second-highest salary | `map(salary).distinct().sorted(reverseOrder()).skip(1).findFirst()` | fewer than 2 distinct values gives `Optional.empty()` |
| First non-repeating char | `groupingBy(identity, LinkedHashMap::new, counting())` | `LinkedHashMap` keeps first-seen order; a `HashMap` does not |
| Duplicates | `filter(x -> !seen.add(x))` with a `HashSet` | a stateful lambda: never in a parallel stream |
| Flatten | `flatMap(List::stream)` | `null` inner lists throw NPE |

```java run
import java.util.*;
import java.util.function.Function;
import java.util.stream.*;

public class StreamPuzzles {
    public static void main(String[] args) {
        String s = "programming";
        Map<Character, Long> counts = s.chars().mapToObj(c -> (char) c)
            .collect(Collectors.groupingBy(Function.identity(), LinkedHashMap::new, Collectors.counting()));
        System.out.println(counts);

        Optional<Character> firstUnique = counts.entrySet().stream()
            .filter(e -> e.getValue() == 1).map(Map.Entry::getKey).findFirst();
        System.out.println("first unique: " + firstUnique.orElse('_'));

        Set<Character> seen = new HashSet<>();
        String dups = s.chars().mapToObj(c -> (char) c).filter(c -> !seen.add(c))
            .distinct().map(String::valueOf).collect(Collectors.joining());
        System.out.println("repeated, in order of second sighting: " + dups);

        List<List<Integer>> nested = List.of(List.of(3, 1), List.of(), List.of(4, 1, 5));
        System.out.println(nested.stream().flatMap(List::stream).sorted().distinct().toList());
    }
}
```

`counts` is printed in first-seen order (`p, r, o, g, a, m, i, n`), which is the only reason
`findFirst` returns `p`, the first letter seen once. In "programming" `r`, `g` and `m` repeat. The
duplicate filter lists them in the order of their *second* occurrence: `r` (index 4), `m` (7),
`g` (10).

## Exercise: top earners and the second-highest salary

Print the top 3 employees by salary (ties broken by name), then the second-highest **distinct**
salary per department (sorted by department), with `none` when a department has fewer than two
distinct salaries.

```java exercise id=top-salaries
import java.util.*;
import java.util.stream.*;

record Emp(String name, String dept, int salary) {}

public class TopSalaries {
    public static void main(String[] args) {
        List<Emp> emps = List.of(
            new Emp("ann", "eng", 180), new Emp("bob", "eng", 150), new Emp("cid", "eng", 180),
            new Emp("dee", "ops", 90), new Emp("eve", "ops", 90), new Emp("fay", "eng", 120),
            new Emp("gus", "hr", 70), new Emp("hal", "hr", 95));
        // TODO 1: top 3 by salary desc, then name asc; print "top: [name=salary, ...]"
        // TODO 2: per dept (TreeMap), second-highest distinct salary or "none"; print "dept -> value"
    }
}
```

```text expect id=top-salaries
top: [ann=180, cid=180, bob=150]
eng -> 150
hr -> 70
ops -> none
```

```java solution id=top-salaries
import java.util.*;
import java.util.stream.*;

record Emp(String name, String dept, int salary) {}

public class TopSalaries {
    public static void main(String[] args) {
        List<Emp> emps = List.of(
            new Emp("ann", "eng", 180), new Emp("bob", "eng", 150), new Emp("cid", "eng", 180),
            new Emp("dee", "ops", 90), new Emp("eve", "ops", 90), new Emp("fay", "eng", 120),
            new Emp("gus", "hr", 70), new Emp("hal", "hr", 95));

        List<String> top = emps.stream()
            .sorted(Comparator.comparingInt(Emp::salary).reversed().thenComparing(Emp::name))
            .limit(3)
            .map(e -> e.name() + "=" + e.salary())
            .toList();
        System.out.println("top: " + top);

        Map<String, List<Integer>> byDept = emps.stream().collect(Collectors.groupingBy(
            Emp::dept, TreeMap::new, Collectors.mapping(Emp::salary, Collectors.toList())));
        byDept.forEach((dept, salaries) -> System.out.println(dept + " -> " + salaries.stream()
            .distinct().sorted(Comparator.reverseOrder()).skip(1).findFirst()
            .map(String::valueOf).orElse("none")));
    }
}
```

`ann` and `cid` tie at 180, so the name tie-break decides. `ops` has two people but one distinct
salary, so `skip(1)` leaves nothing: `none`. Without `distinct()` it would print `90`, the usual
wrong answer.

## Fibonacci: three versions and their costs

| Version | Time | Extra space | Note |
|---|---|---|---|
| Naive recursion | O(phi^n), about 1.6^n | O(n) stack | recomputes the same subproblems |
| Memoised recursion | O(n) | O(n) map + O(n) stack | deep `n` still risks `StackOverflowError` |
| Iterative | O(n) | O(1) | the answer interviewers want last |

`fib(92)` is the largest that fits in a `long`; `fib(93)` overflows silently, so mention
`Math.addExact` or `BigInteger`. Avoid memoising with `HashMap.computeIfAbsent` that recursively
calls itself: modifying the map inside its own mapping function throws
`ConcurrentModificationException` in `HashMap` (Java 9+) and can livelock a `ConcurrentHashMap`.

```java run
import java.util.*;

public class FibVersions {
    static long calls = 0;
    static long naive(int n) { calls++; return n < 2 ? n : naive(n - 1) + naive(n - 2); }

    public static void main(String[] args) {
        System.out.println("naive fib(20) = " + naive(20) + " after " + calls + " calls");

        Map<Integer, Long> memo = new HashMap<>();
        try {
            System.out.println(badMemo(20, memo));
        } catch (ConcurrentModificationException e) {
            System.out.println("recursive computeIfAbsent -> ConcurrentModificationException");
        }

        long a = 0, b = 1;                           // a = fib(i), b = fib(i + 1)
        int i = 0;
        try {
            while (true) { long t = Math.addExact(a, b); a = b; b = t; i++; }
        } catch (ArithmeticException e) {
            System.out.println("largest in a long: fib(" + (i + 1) + ") = " + b);
            System.out.println("fib(" + (i + 2) + ") overflows: " + e.getMessage());
        }
        long wrapped = 0, next = 1;
        for (int k = 0; k < 93; k++) { long t = wrapped + next; wrapped = next; next = t; }
        System.out.println("plain + gives fib(93) = " + wrapped + " (silently wrapped)");
    }

    static long badMemo(int n, Map<Integer, Long> memo) {
        if (n < 2) return n;
        return memo.computeIfAbsent(n, k -> badMemo(k - 1, memo) + badMemo(k - 2, memo));
    }
}
```

The naive version makes 21,891 calls for `fib(20)`: the call count is `2*fib(21) - 1`. The
`addExact` loop stops at the first sum that does not fit, which confirms `fib(92)` as the largest
`long` and `fib(93)` as the first overflow. The plain `+` loop prints a negative "fib(93)" without
any error: that is the silent wrap interviewers want you to name.

## Binary search, written carefully

Use `lo + (hi - lo) / 2` (or `(lo + hi) >>> 1`), never `(lo + hi) / 2`: for indexes above about
1 billion the sum overflows to a negative number. This was a real bug in the JDK's own
`Arrays.binarySearch` until Java 6. `Arrays.binarySearch` returns `-(insertionPoint) - 1` when the
key is missing, and with duplicates it may return any matching index, which is why "first
occurrence" (lower bound) is a common follow-up.

## Exercise: memoised Fibonacci and lower-bound binary search

Implement `fib` with a `long[]` memo (iteratively or recursively, but not with `computeIfAbsent`)
and `lowerBound`, which returns the first index whose value is `>= key` (or `a.length` if none).

```java exercise id=fib-binary-search
import java.util.*;

public class FibAndSearch {
    static long fib(int n) {
        // TODO: O(n) with memoisation or iteration
        return -1;
    }

    static int lowerBound(int[] a, int key) {
        // TODO: half-open [lo, hi), overflow-safe midpoint
        return -1;
    }

    public static void main(String[] args) {
        System.out.println(fib(0) + " " + fib(1) + " " + fib(10) + " " + fib(50) + " " + fib(92));
        int[] a = { 1, 3, 3, 3, 7, 9 };
        for (int key : new int[] { 3, 4, 0, 10, 9 })
            System.out.print(key + "->" + lowerBound(a, key) + " ");
        System.out.println();
        System.out.println("JDK says 3 is at " + (Arrays.binarySearch(a, 3) >= 1 && Arrays.binarySearch(a, 3) <= 3)
            + ", 4 missing -> " + Arrays.binarySearch(a, 4));
    }
}
```

```text expect id=fib-binary-search
0 1 55 12586269025 7540113804746346429
3->1 4->4 0->0 10->6 9->5
JDK says 3 is at true, 4 missing -> -5
```

```java solution id=fib-binary-search
import java.util.*;

public class FibAndSearch {
    static long fib(int n) {
        long[] memo = new long[Math.max(2, n + 1)];
        memo[1] = 1;
        for (int i = 2; i <= n; i++) memo[i] = memo[i - 1] + memo[i - 2];
        return memo[n];
    }

    static int lowerBound(int[] a, int key) {
        int lo = 0, hi = a.length;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (a[mid] < key) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    public static void main(String[] args) {
        System.out.println(fib(0) + " " + fib(1) + " " + fib(10) + " " + fib(50) + " " + fib(92));
        int[] a = { 1, 3, 3, 3, 7, 9 };
        for (int key : new int[] { 3, 4, 0, 10, 9 })
            System.out.print(key + "->" + lowerBound(a, key) + " ");
        System.out.println();
        System.out.println("JDK says 3 is at " + (Arrays.binarySearch(a, 3) >= 1 && Arrays.binarySearch(a, 3) <= 3)
            + ", 4 missing -> " + Arrays.binarySearch(a, 4));
    }
}
```

`4` is missing and would be inserted at index 4, so the JDK returns `-(4) - 1 = -5`, while
`lowerBound` returns the insertion point itself.

## Interview check

- **How do you find the second-highest salary with streams, and what breaks?**
  > `salaries.stream().distinct().sorted(Comparator.reverseOrder()).skip(1).findFirst()`. Without `distinct()`, ties at the top return the top salary again. With fewer than two distinct values the result is `Optional.empty()`, so return an `Optional` or a default, never `.get()`.
- **Why does the first-non-repeating-character answer need a `LinkedHashMap`?**
  > The question is about order of appearance. `groupingBy` defaults to a `HashMap`, whose iteration order has nothing to do with insertion, so `findFirst` would return an arbitrary unique character.
- **What is the complexity of naive recursive Fibonacci and how do you fix it?**
  > Exponential, about 1.6^n calls, because each call recomputes both subtrees. Memoisation makes it O(n) time and space; the iterative two-variable loop is O(n) time and O(1) space. Mention overflow past `fib(92)` for `long`.
- **Why is `(lo + hi) / 2` a bug?**
  > `lo + hi` can exceed `Integer.MAX_VALUE` on large arrays and wrap negative, giving a negative index. `lo + (hi - lo) / 2` or `(lo + hi) >>> 1` avoids the overflow.
- **What does `Arrays.binarySearch` return for a missing key or duplicates?**
  > For a missing key, `-(insertionPoint) - 1`, so the result is always negative and `0` can still mean "found at 0". With duplicates it returns some matching index, not necessarily the first; use a lower-bound search when you need the first.
