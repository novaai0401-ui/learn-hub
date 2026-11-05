---
title: Lambdas, functional interfaces and method references
description: The java.util.function catalogue, effectively-final capture, the four kinds of method reference, and composing functions.
minutes: 12
objectives:
  - Name the core functional interfaces and their shapes
  - Explain effectively-final capture and how lambdas differ from anonymous classes
  - Use all four forms of method reference and compose functions
---

## Explain it like I'm 10

A lambda is a tiny piece of behaviour you can pass around like a value, such as "double this number". Java needs to know what shape that behaviour has, so it uses functional interfaces: named shapes like "takes one thing, gives back one thing" or "takes one thing, answers yes or no".

Think of a cookie factory with swappable machine parts. One slot takes a "shaper" part, another takes a "checker" part that says yes or no to each cookie. A lambda is the part you clip into the slot. You can also join parts together: "double it, then add 3".

Example: double-then-add-3 turns 5 into 13. Add-3-then-double turns 5 into 16. Same parts, different order.

A method reference is a short way to clip in an existing tool by name, like "use the to-uppercase tool".

A lambda can use numbers from around it only if those numbers never change afterwards, because it keeps its own copy.

Words to know:
- **Lambda**: a short, nameless function, like "x becomes x times 2".
- **Functional interface**: an interface with exactly one job, which a lambda fills.
- **Supplier, Consumer, Function, Predicate**: makes a value / uses a value / turns one value into another / answers yes or no.
- **Method reference**: naming an existing method to use as a lambda.
- **Compose**: joining small functions into a bigger one.
- **Effectively final**: never reassigned after it is set.

## Functional interfaces

A **functional interface** has exactly one abstract method (default and static methods don't
count). `@FunctionalInterface` makes the compiler enforce it. A lambda is an implementation of
that single method.

| Interface | Shape | Example |
|---|---|---|
| `Supplier<T>` | `() -> T` | `ArrayList::new` |
| `Consumer<T>` | `T -> void` | `System.out::println` |
| `Function<T,R>` | `T -> R` | `String::length` |
| `BiFunction<T,U,R>` | `(T,U) -> R` | `Math::max` |
| `Predicate<T>` | `T -> boolean` | `String::isEmpty` |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T -> T` / `(T,T) -> T` | `Integer::sum` |
| Primitive variants | `IntPredicate`, `ToIntFunction`, `IntBinaryOperator`... | avoid boxing |

```java run
import java.util.*;
import java.util.function.*;

@FunctionalInterface
interface Validator<T> {
    boolean validate(T t);
    default Validator<T> and(Validator<T> other) { return t -> validate(t) && other.validate(t); }
}

public class Lambdas {
    public static void main(String[] args) {
        Function<Integer, Integer> twice = x -> x * 2;
        Function<Integer, Integer> plus3 = x -> x + 3;
        System.out.println(twice.andThen(plus3).apply(5) + " " + twice.compose(plus3).apply(5));

        Predicate<String> nonEmpty = s -> !s.isEmpty();
        Predicate<String> shortStr = s -> s.length() < 5;
        System.out.println(nonEmpty.and(shortStr).test("java") + " " + nonEmpty.negate().test(""));

        Validator<String> v = ((Validator<String>) s -> s.contains("@")).and(s -> s.endsWith(".com"));
        System.out.println(v.validate("a@b.com") + " " + v.validate("a@b.org"));

        // Method references: static, bound instance, unbound instance, constructor
        Function<String, Integer> parse = Integer::parseInt;        // static
        String prefix = "id-";
        Function<String, String> concat = prefix::concat;            // bound to an object
        Function<String, String> upper = String::toUpperCase;        // unbound: first arg is receiver
        Supplier<List<String>> mk = ArrayList::new;                  // constructor
        List<String> list = mk.get();
        list.add(concat.apply(upper.apply("x")));
        System.out.println(parse.apply("41") + 1 + " " + list);

        // Capture requires effectively final locals
        int base = 10;
        IntUnaryOperator addBase = n -> n + base;
        // base++;    // would make the lambda above a compile error
        System.out.println(addBase.applyAsInt(5));
    }
}
```

## Lambda vs anonymous class

| | Lambda | Anonymous class |
|---|---|---|
| `this` | the enclosing instance | the anonymous object |
| Target | functional interface only | any interface or class |
| State | no fields of its own | can declare fields |
| Implementation | `invokedynamic` + `LambdaMetafactory`, no extra `.class` file | a separate `Outer$1.class` |

Captured variables must be **effectively final** because the lambda copies the value; allowing
mutation would invite data races on stack variables that may no longer exist. To accumulate,
use a stream reduction, an `AtomicInteger`, or a one-element array (a code smell).

## Exercise: compose a pipeline

Build `normalize` as a `Function<String, String>` that trims, then lower-cases, then replaces
spaces with `-`, by composing three functions with `andThen`. Build `isValid` as a `Predicate`
that is true when the string is non-empty **and** at most 12 characters.

```java exercise id=compose-pipeline
import java.util.function.*;

public class ComposePipeline {
    public static void main(String[] args) {
        Function<String, String> trim = String::trim;
        Function<String, String> lower = String::toLowerCase;
        Function<String, String> dash = s -> s.replace(' ', '-');
        Function<String, String> normalize = Function.identity();   // TODO

        Predicate<String> nonEmpty = s -> !s.isEmpty();
        Predicate<String> notLong = s -> s.length() <= 12;
        Predicate<String> isValid = s -> true;                      // TODO

        for (String in : new String[] { "  Hello World ", "   ", "A Very Long Title" }) {
            String out = normalize.apply(in);
            System.out.println("[" + out + "] " + isValid.test(out));
        }
    }
}
```

```text expect id=compose-pipeline
[hello-world] true
[] false
[a-very-long-title] false
```

```java solution id=compose-pipeline
import java.util.function.*;

public class ComposePipeline {
    public static void main(String[] args) {
        Function<String, String> trim = String::trim;
        Function<String, String> lower = String::toLowerCase;
        Function<String, String> dash = s -> s.replace(' ', '-');
        Function<String, String> normalize = trim.andThen(lower).andThen(dash);

        Predicate<String> nonEmpty = s -> !s.isEmpty();
        Predicate<String> notLong = s -> s.length() <= 12;
        Predicate<String> isValid = nonEmpty.and(notLong);

        for (String in : new String[] { "  Hello World ", "   ", "A Very Long Title" }) {
            String out = normalize.apply(in);
            System.out.println("[" + out + "] " + isValid.test(out));
        }
    }
}
```

## Interview check

- **What is a functional interface?**
  > An interface with exactly one abstract method, so it can be the target type of a lambda or method reference. Default/static methods and `Object` methods like `equals` don't count.
- **Why must captured variables be effectively final?**
  > Lambdas capture values, not variables; the local may be gone when the lambda runs on another thread. Disallowing mutation avoids surprising semantics and races.
- **What are the four kinds of method reference?**
  > Static (`Integer::parseInt`), bound instance (`str::concat`), unbound instance where the first parameter is the receiver (`String::toUpperCase`), and constructor (`ArrayList::new`).
- **How does `this` differ in a lambda and an anonymous class?**
  > In a lambda `this` is the enclosing instance (lambdas are lexically scoped); in an anonymous class it is the anonymous object itself.
- **Why do `IntPredicate` and friends exist?**
  > To avoid autoboxing cost and allocation for primitives in hot code paths, since generics can't take primitives.
