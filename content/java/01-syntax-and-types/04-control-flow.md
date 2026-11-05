---
title: Control flow, switch expressions and arrays
description: if/else, loops, labeled break, classic switch fall-through vs switch expressions, and the array essentials.
minutes: 12
objectives:
  - Use for, enhanced-for, while and do-while idiomatically
  - Explain switch fall-through and write arrow-form switch expressions
  - Create, copy, sort and search arrays with java.util.Arrays
---

## Explain it like I'm 10

Control flow is how a program decides what to do next: repeat a step, skip a step, or pick one path out of many. Arrays are numbered rows of boxes that hold a fixed number of values.

Loops are like a teacher saying "do ten jumping jacks" (repeat a set number of times) or "keep jumping until I whistle" (repeat while something is true). A switch is like a train station board: look at your ticket number and go to that platform.

The old kind of switch has a quirk. If you forget to say "stop here", you walk onto the next platform too, and the next, until you hit a stop sign. The newer arrow style never does that: you go to exactly one platform, and it can hand you back an answer.

Example: an egg carton with 4 cups numbered 0, 1, 2, 3 is an array of length 4. Cup 4 does not exist, so asking for it is an error. The carton cannot grow either; for more eggs you need a new, bigger carton.

Words to know:
- **Loop**: code that repeats (for, while, do-while, for-each).
- **break / continue**: leave the loop now / skip to the next round.
- **Fall-through**: an old switch running into the next case because no break was written.
- **Switch expression**: the arrow form that picks one case and gives back a value.
- **Array**: a fixed-size, numbered row of values, starting at 0.

## Loops

Java has `for`, the enhanced `for-each` (over arrays and any `Iterable`), `while` and `do-while`
(body runs at least once). Conditions must be `boolean` — there is no truthiness: `if (count)`
does not compile.

```java run
public class Loops {
    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) System.out.print(i + " ");
        System.out.println();

        int[] data = {4, 8, 15};
        for (int v : data) System.out.print(v + " ");   // for-each: no index, read-only
        System.out.println();

        int n = 0;
        while (n < 3) n++;
        do { n--; } while (n > 10);                     // executes once
        System.out.println(n);

        // continue / break
        int evens = 0;
        for (int i = 0; i < 10; i++) {
            if (i % 2 != 0) continue;
            if (i > 6) break;
            evens++;
        }
        System.out.println("evens: " + evens);

        // Labeled break exits an outer loop
        outer:
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                if (r * c == 2) { System.out.println("found at " + r + "," + c); break outer; }
            }
        }
    }
}
```

> **Pitfall:** modifying a collection while iterating it with for-each throws
> `ConcurrentModificationException`. Use an explicit `Iterator` and `it.remove()`, or `removeIf`.

## Classic switch: fall-through

The traditional `switch` statement jumps to the matching `case` label and **keeps executing** until
a `break`. Forgetting `break` is a classic bug — and occasionally intentional to share a body.
Switchable types: `byte`, `short`, `char`, `int`, their wrappers, `String`, and `enum`.

```java run
public class ClassicSwitch {
    public static void main(String[] args) {
        for (int day = 1; day <= 4; day++) {
            switch (day) {
                case 1:
                    System.out.print("one ");
                    // no break -> falls through into case 2!
                case 2:
                    System.out.print("two ");
                    break;
                case 3:
                    System.out.print("three ");
                    break;
                default:
                    System.out.print("other ");
            }
            System.out.println("| day " + day);
        }
    }
}
```

## Switch expressions (Java 14)

The arrow form `case X -> ...` has **no fall-through**, can **return a value**, groups labels with
commas, must be **exhaustive** when used as an expression, and uses `yield` to return from a block.

```java run
public class SwitchExpr {
    enum Level { LOW, MEDIUM, HIGH }

    static String describe(Object o) {           // old-style instanceof chain (pattern matching is 16+)
        if (o instanceof Integer) return "int " + o;
        if (o instanceof String) return "str " + ((String) o).length();
        return "other";
    }

    public static void main(String[] args) {
        for (int day = 1; day <= 7; day++) {
            String kind = switch (day) {
                case 1, 7 -> "weekend";
                case 2, 3, 4, 5, 6 -> {
                    String s = "week";
                    yield s + "day";             // yield returns a value from a block
                }
                default -> throw new IllegalArgumentException("bad day " + day);
            };
            System.out.print(kind.charAt(2));
        }
        System.out.println();

        Level lvl = Level.MEDIUM;
        int priority = switch (lvl) {            // exhaustive over enum: no default needed
            case LOW -> 1;
            case MEDIUM -> 5;
            case HIGH -> 10;
        };
        System.out.println(priority);
        System.out.println(describe(42) + ", " + describe("hey") + ", " + describe(1.5));
    }
}
```

## Arrays

Arrays are fixed-length objects with a `length` field, zero-based, bounds-checked
(`ArrayIndexOutOfBoundsException`), and **covariant** (`Integer[]` is an `Object[]`, which leads to
`ArrayStoreException` at runtime). `java.util.Arrays` provides sorting, searching, printing, copying
and filling.

```java run
import java.util.Arrays;

public class ArraysDemo {
    public static void main(String[] args) {
        int[] a = {5, 3, 9, 1};
        Arrays.sort(a);                                      // dual-pivot quicksort for primitives
        System.out.println(Arrays.toString(a));
        System.out.println(Arrays.binarySearch(a, 9));       // needs sorted input

        int[] copy = Arrays.copyOf(a, 6);                    // pads with zeros
        int[] slice = Arrays.copyOfRange(a, 1, 3);
        System.out.println(Arrays.toString(copy) + " " + Arrays.toString(slice));

        int[][] grid = new int[2][3];                        // array of arrays (rows may differ in length)
        grid[1][2] = 7;
        System.out.println(Arrays.deepToString(grid));

        String[] names = {"bob", "alice"};
        Arrays.sort(names);                                  // TimSort (stable) for objects
        System.out.println(Arrays.toString(names) + " " + Arrays.equals(a, new int[]{1, 3, 5, 9}));

        Object[] objs = new Integer[1];                      // covariance...
        try {
            objs[0] = "oops";                                // ...fails at runtime
        } catch (ArrayStoreException e) {
            System.out.println("ArrayStoreException");
        }
        int[] filled = new int[3];
        Arrays.fill(filled, -1);
        System.out.println(Arrays.toString(filled) + " " + Arrays.stream(a).sum());
    }
}
```

## Exercise: FizzBuzz with a switch expression

Print 1..15, one per line, replacing multiples of 3 with `Fizz`, 5 with `Buzz`, both with
`FizzBuzz`. Use a switch expression on `i % 15` (hint: `case 0`, `case 3, 6, 9, 12`,
`case 5, 10`, `default`).

```java exercise id=fizzbuzz-switch
public class FizzBuzz {
    public static void main(String[] args) {
        for (int i = 1; i <= 15; i++) {
            String out = switch (i % 15) {
                // TODO: cases
                default -> String.valueOf(i);
            };
            System.out.println(out);
        }
    }
}
```

```text expect id=fizzbuzz-switch
1
2
Fizz
4
Buzz
Fizz
7
8
Fizz
Buzz
11
Fizz
13
14
FizzBuzz
```

```java solution id=fizzbuzz-switch
public class FizzBuzz {
    public static void main(String[] args) {
        for (int i = 1; i <= 15; i++) {
            String out = switch (i % 15) {
                case 0 -> "FizzBuzz";
                case 3, 6, 9, 12 -> "Fizz";
                case 5, 10 -> "Buzz";
                default -> String.valueOf(i);
            };
            System.out.println(out);
        }
    }
}
```

## Exercise: rotate an array

Rotate an `int[]` right by `k` positions in place using the three-reversal trick
(reverse all, reverse first k, reverse the rest). Handle `k >= length`.

```java exercise id=rotate-array
import java.util.Arrays;

public class Rotate {
    static void reverse(int[] a, int lo, int hi) {
        while (lo < hi) { int t = a[lo]; a[lo++] = a[hi]; a[hi--] = t; }
    }
    static void rotateRight(int[] a, int k) {
        // TODO: normalise k, then three reversals
    }
    public static void main(String[] args) {
        int[] a = {1, 2, 3, 4, 5, 6, 7};
        rotateRight(a, 3);
        System.out.println(Arrays.toString(a));
        int[] b = {1, 2, 3};
        rotateRight(b, 4);
        System.out.println(Arrays.toString(b));
    }
}
```

```text expect id=rotate-array
[5, 6, 7, 1, 2, 3, 4]
[3, 1, 2]
```

```java solution id=rotate-array
import java.util.Arrays;

public class Rotate {
    static void reverse(int[] a, int lo, int hi) {
        while (lo < hi) { int t = a[lo]; a[lo++] = a[hi]; a[hi--] = t; }
    }
    static void rotateRight(int[] a, int k) {
        int n = a.length;
        if (n == 0) return;
        k %= n;
        reverse(a, 0, n - 1);
        reverse(a, 0, k - 1);
        reverse(a, k, n - 1);
    }
    public static void main(String[] args) {
        int[] a = {1, 2, 3, 4, 5, 6, 7};
        rotateRight(a, 3);
        System.out.println(Arrays.toString(a));
        int[] b = {1, 2, 3};
        rotateRight(b, 4);
        System.out.println(Arrays.toString(b));
    }
}
```

## Interview check

- **What is switch fall-through and how do switch expressions change it?**
  > In the classic statement, execution continues into the next `case` until a `break`. Arrow-form cases (`case X ->`) never fall through, can yield a value, and the expression form must be exhaustive.
- **Which types can you switch on?**
  > `byte`, `short`, `char`, `int` and their wrappers, `String` (since 7), `enum`s, and from Java 21 any type with pattern matching. Not `long`, `float`, `double` or `boolean`.
- **Why are Java arrays covariant and why is that dangerous?**
  > `Sub[]` is assignable to `Super[]` so pre-generics code could write polymorphic array utilities. The cost is a runtime `ArrayStoreException` when you store the wrong subtype. Generics fixed this by being invariant.
- **Difference between `Arrays.sort(int[])` and `Arrays.sort(Object[])`?**
  > Primitives use dual-pivot quicksort (unstable is irrelevant, values are indistinguishable); objects use TimSort, a stable merge sort, O(n log n) worst case.
- **How do you break out of nested loops?**
  > A labeled `break outer;`, or extract the loops into a method and `return`. The latter is usually cleaner.
