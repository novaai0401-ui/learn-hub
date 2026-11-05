---
title: Hello, Java and the primitive types
description: How a Java program is compiled and run, the eight primitives, literals, casting and integer overflow.
minutes: 12
objectives:
  - Explain the javac → bytecode → JVM pipeline
  - Name the eight primitives, their sizes and default values
  - Predict the result of widening, narrowing and overflow
---

## Explain it like I'm 10

A computer cannot read the words we write in a program. Java solves this in two steps: first a translator turns your program into a neat set of in-between instructions, and then a helper program on each computer follows those instructions. Inside the program, the simplest pieces of information are plain numbers, single letters and yes/no answers.

Think of a recipe written in a universal picture language. Any kitchen in the world that has a picture-reading cook can make the dish.
Each simple value lives in a box of a fixed size. A small box holds numbers only up to 127. If you squeeze 200 into it, the number gets chopped and comes out strange. If you count past the biggest number a box can hold, it wraps around to the most negative number, like an odometer rolling over, except it lands on the most negative number, not zero.

Example: 7 sweets shared by 2 kids gives 3 each with 1 left over, because whole-number division drops the fraction.

Words to know:
- **Bytecode**: the in-between instructions the translator produces, the same for every computer.
- **JVM**: the program on your computer that reads bytecode and runs it.
- **Primitive**: a simple value such as a number, a letter or true/false, not a bigger object.
- **Cast**: telling Java to move a value into a different-sized box, even if some of it gets cut off.
- **Overflow**: going past the biggest number a box can hold, so it wraps around.

## Source → bytecode → JVM

Java is **compiled to bytecode** (`javac Hello.java` produces `Hello.class`) and the bytecode is
executed by the **JVM**, which interprets it and JIT-compiles hot paths to native code. That is why
Java is "write once, run anywhere": the `.class` file is portable, the JVM is platform-specific.

Every program starts at `public static void main(String[] args)`. The file name must match the
single `public` class it contains.

```java run
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello, Java");
        int x = 40;
        x += 2;
        System.out.println("x is " + x);     // string concatenation with +
        System.out.printf("%d squared is %d%n", x, x * x);
    }
}
```

> `System.out.println` prints and adds a newline. `print` does not. `printf` uses C-style
> format specifiers; `%n` is the platform line separator.

## The eight primitives

Primitives are **values, not objects**: they live directly in a local variable slot or a field,
have no methods, and can never be `null`.

| Type | Size | Range / values | Default (field) |
|---|---|---|---|
| `byte` | 8-bit | -128 … 127 | `0` |
| `short` | 16-bit | -32,768 … 32,767 | `0` |
| `int` | 32-bit | ±2.1 billion | `0` |
| `long` | 64-bit | ±9.2 × 10^18 (literal suffix `L`) | `0L` |
| `float` | 32-bit IEEE 754 | ~7 significant digits (suffix `f`) | `0.0f` |
| `double` | 64-bit IEEE 754 | ~15 significant digits | `0.0` |
| `char` | 16-bit unsigned | UTF-16 code unit `'\u0000'` … `'￿'` | `'\u0000'` |
| `boolean` | JVM-dependent | `true` / `false` | `false` |

**Local variables have no default**: reading an unassigned local is a compile error. Fields and
array elements get the defaults above.

```java run
public class Primitives {
    static int counter;          // field: defaults to 0
    static boolean flag;         // field: defaults to false

    public static void main(String[] args) {
        System.out.println(counter + " " + flag);

        long big = 3_000_000_000L;      // underscores are legal in literals
        int hex = 0xFF, bin = 0b1010;
        char c = 'A';
        System.out.println(big + " " + hex + " " + bin + " " + c + " " + (int) c);

        double d = 0.1 + 0.2;
        System.out.println(d);                 // 0.30000000000000004 — binary floating point
        System.out.println(d == 0.3);          // false
        System.out.println(Math.abs(d - 0.3) < 1e-9);

        int[] arr = new int[3];
        System.out.println(arr[0] + " " + arr.length);
    }
}
```

## Widening, narrowing, promotion and overflow

* **Widening** (`int → long → float → double`) is implicit.
* **Narrowing** needs an explicit cast and *truncates*: `(int) 3.99` is `3`, `(byte) 200` is `-56`.
* **Binary numeric promotion**: `byte`/`short`/`char` operands are promoted to `int` before
  arithmetic, so `byte b = 1; b = b + 1;` does not compile (`int` to `byte`), but `b += 1` does
  because compound assignment includes an implicit cast.
* **Integer division truncates** toward zero; `%` keeps the sign of the dividend.
* **Overflow wraps silently**: `Integer.MAX_VALUE + 1` is `Integer.MIN_VALUE`. Use
  `Math.addExact` when you want an exception instead.

```java run
public class Casting {
    public static void main(String[] args) {
        System.out.println((int) 3.99);
        System.out.println((byte) 200);
        System.out.println(7 / 2 + " " + 7 % 2 + " " + (-7) % 2 + " " + 7 / 2.0);

        byte b = 10;
        b += 5;                                // compound assignment casts back
        System.out.println(b);

        int max = Integer.MAX_VALUE;
        System.out.println(max + 1);           // wraps
        System.out.println((long) max + 1);    // promote first, then add
        try {
            Math.addExact(max, 1);
        } catch (ArithmeticException e) {
            System.out.println("caught: " + e.getMessage());
        }

        char ch = 'a';
        ch++;                                  // char arithmetic
        System.out.println(ch + " " + (char) (ch + 1) + " " + (ch + 1));
    }
}
```

> **Interview trap:** `System.out.println('a' + 'b')` prints `195`, not `ab`, because `char + char`
> is `int` arithmetic. `"" + 'a' + 'b'` prints `ab`: once a `String` is on the left, `+` concatenates.

## Exercise: predict and print

Complete the program so it prints the expected output. Each TODO is a single expression; think
about promotion, truncation and overflow before running.

```java exercise id=prim-predict
public class Predict {
    public static void main(String[] args) {
        int a = 17, b = 5;
        // TODO: integer quotient and remainder on one line separated by a space
        System.out.println(a / b + " " + a % b);
        // TODO: a divided by b as a double (3.4)
        System.out.println(0);
        // TODO: cast 300 to a byte and print it
        System.out.println(0);
        // TODO: print Integer.MIN_VALUE - 1 (observe the wrap)
        System.out.println(0);
        // TODO: print the char two positions after 'x'
        System.out.println('?');
    }
}
```

```text expect id=prim-predict
3 2
3.4
44
2147483647
z
```

```java solution id=prim-predict
public class Predict {
    public static void main(String[] args) {
        int a = 17, b = 5;
        System.out.println(a / b + " " + a % b);
        System.out.println((double) a / b);
        System.out.println((byte) 300);
        System.out.println(Integer.MIN_VALUE - 1);
        System.out.println((char) ('x' + 2));
    }
}
```

## Exercise: safe average without overflow

`(lo + hi) / 2` overflows when both are large. Implement `mid` two ways: with `long` promotion and
with the classic `lo + (hi - lo) / 2`, and show that the naive version is wrong.

```java exercise id=safe-mid
public class SafeMid {
    static int naive(int lo, int hi) { return (lo + hi) / 2; }
    static int viaLong(int lo, int hi) {
        // TODO: promote to long, average, cast back
        return 0;
    }
    static int viaDiff(int lo, int hi) {
        // TODO: lo + (hi - lo) / 2
        return 0;
    }
    public static void main(String[] args) {
        int lo = 2_000_000_000, hi = 2_100_000_000;
        System.out.println(naive(lo, hi) < 0);
        System.out.println(viaLong(lo, hi));
        System.out.println(viaDiff(lo, hi));
    }
}
```

```text expect id=safe-mid
true
2050000000
2050000000
```

```java solution id=safe-mid
public class SafeMid {
    static int naive(int lo, int hi) { return (lo + hi) / 2; }
    static int viaLong(int lo, int hi) { return (int) (((long) lo + hi) / 2); }
    static int viaDiff(int lo, int hi) { return lo + (hi - lo) / 2; }
    public static void main(String[] args) {
        int lo = 2_000_000_000, hi = 2_100_000_000;
        System.out.println(naive(lo, hi) < 0);
        System.out.println(viaLong(lo, hi));
        System.out.println(viaDiff(lo, hi));
    }
}
```

## Interview check

- **Is Java compiled or interpreted?**
  > Both. `javac` compiles source to platform-independent bytecode; the JVM interprets it and the JIT compiler turns hot methods into native code at runtime. (GraalVM native-image is the AOT exception.)
- **Why does `0.1 + 0.2 == 0.3` evaluate to `false`?**
  > `double` is binary floating point; 0.1 and 0.2 have no exact binary representation, so the sum is 0.30000000000000004. Compare with a tolerance, or use `BigDecimal` for money.
- **What happens on `int` overflow?**
  > It wraps around silently (two's complement). No exception. `Math.addExact`/`multiplyExact` throw `ArithmeticException` if you need detection.
- **Why does `byte b = 1; b = b + 1;` fail to compile but `b += 1` works?**
  > `b + 1` is promoted to `int`, and assigning `int` to `byte` needs an explicit cast. Compound assignment operators include an implicit narrowing cast by language rule.
- **What is the default value of a local `int`?**
  > There is none. Using an uninitialized local is a compile-time error ("variable might not have been initialized"). Only fields and array elements get zero defaults.
