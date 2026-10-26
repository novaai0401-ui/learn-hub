---
title: var, text blocks and switch expressions
description: Local type inference and its limits, multi-line text blocks, arrow-form switch expressions with yield, and the Java LTS timeline.
minutes: 11
objectives:
  - Use var where it improves readability and know where it is illegal
  - Write text blocks and understand their indentation rules
  - Replace fall-through switch statements with switch expressions
---

## The LTS timeline (what to say you know)

| Release | Headline features |
|---|---|
| 8 (2014) | lambdas, streams, `Optional`, `java.time`, default methods |
| 11 | `var` in lambdas, `HttpClient`, `String.isBlank/strip/lines/repeat`, single-file `java Foo.java` |
| 17 | records, sealed classes, text blocks, switch expressions, `instanceof` pattern matching |
| 21 | virtual threads, pattern matching for `switch`, record patterns, sequenced collections |
| 25 (Sept 2025) | current LTS: scoped values, flexible constructor bodies, compact source files and instance `main`, module imports |

## `var` (Java 10)

`var` infers a **local variable's** static type from its initializer. It is still statically
typed; it is not `Object` or JavaScript's `var`.

```java run
import java.util.*;

public class VarDemo {
    public static void main(String[] args) {
        var names = new ArrayList<String>();          // ArrayList<String>
        names.add("ada");
        var map = new TreeMap<String, List<Integer>>();
        map.computeIfAbsent("a", k -> new ArrayList<>()).add(1);
        for (var e : map.entrySet()) System.out.println(e.getKey() + "=" + e.getValue());

        var n = 10;          // int
        var l = 10L;         // long
        var d = 1.0 / 4;     // double
        System.out.println(n + l + d);

        var list = new ArrayList<>();                 // pitfall: ArrayList<Object> with the diamond
        list.add(1); list.add("two");
        System.out.println(list);

        // Not allowed: var x;  var y = null;  var arr = {1,2};  fields, parameters, return types
    }
}
```

Guideline: use `var` when the type is obvious from the right-hand side (`new`, a well-named
factory); avoid it when it hides an important type (`var result = service.process();`).

## Text blocks (Java 15)

`"""` opens a text block (content starts on the **next** line). Incidental indentation, measured by
the least-indented line **including the closing delimiter**, is stripped. Trailing spaces are
stripped; use `\s` to keep one, and `\` at line end to join lines.

```java run
public class TextBlocks {
    public static void main(String[] args) {
        String json = """
            {
              "name": "Ada",
              "langs": ["java", "sql"]
            }
            """;
        System.out.print(json);

        String sql = """
            SELECT id, name \
            FROM users \
            WHERE active = true""";
        System.out.println(sql);

        String template = """
            Hello %s, you have %d messages.""".formatted("Bo", 3);
        System.out.println(template);
    }
}
```

## Switch expressions (Java 14)

Arrow labels don't fall through, multiple constants share a label, the switch **yields a value**,
and for enums the compiler checks **exhaustiveness** (no `default` needed, compile error if a
constant is missing). Use `yield` to return from a block.

```java run
enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

public class SwitchExpr {
    static int letters(Day d) {
        return switch (d) {
            case MON, FRI, SUN -> 6;
            case TUE -> 7;
            case THU, SAT -> 8;
            case WED -> {
                int len = "WEDNESDAY".length();
                yield len;
            }
        };
    }

    static String oldStyle(int code) {
        String s;
        switch (code) {                    // classic statement: forgetting break falls through
            case 1: s = "one"; break;
            case 2: s = "two";             // falls through!
            case 3: s = "three"; break;
            default: s = "many";
        }
        return s;
    }

    public static void main(String[] args) {
        for (Day d : Day.values()) System.out.print(d + "=" + letters(d) + " ");
        System.out.println();
        System.out.println(oldStyle(2) + " (fall-through bug)");

        String kind = switch ("b") {
            case "a", "e", "i", "o", "u" -> "vowel";
            default -> "consonant";
        };
        System.out.println(kind);
    }
}
```

## Exercise: HTTP status classes

Rewrite `classify` as a single switch **expression** returning `"success"` for 200/201/204,
`"redirect"` for 301/302, `"client error"` for 400/401/403/404/418 (418 is a 4xx code, so it is a client error), `"server error"` for 500/502/503, and `"unknown"` otherwise.

```java exercise id=switch-status
public class SwitchStatus {
    static String classify(int code) {
        // TODO: return switch (code) { ... };
        return "";
    }

    public static void main(String[] args) {
        for (int c : new int[] { 200, 204, 302, 404, 500, 418, 999 })
            System.out.println(c + " " + classify(c));
    }
}
```

```text expect id=switch-status
200 success
204 success
302 redirect
404 client error
500 server error
418 client error
999 unknown
```

```java solution id=switch-status
public class SwitchStatus {
    static String classify(int code) {
        return switch (code) {
            case 200, 201, 204 -> "success";
            case 301, 302 -> "redirect";
            case 400, 401, 403, 404, 418 -> "client error";
            case 500, 502, 503 -> "server error";
            default -> "unknown";
        };
    }

    public static void main(String[] args) {
        for (int c : new int[] { 200, 204, 302, 404, 500, 418, 999 })
            System.out.println(c + " " + classify(c));
    }
}
```

## Interview check

- **Is `var` dynamic typing?**
  > No. The compiler infers a fixed static type at compile time; the variable can't later hold an unrelated type. It works only for local variables with initializers (and lambda parameters since 11).
- **Where can't you use `var`?**
  > Fields, method parameters, return types, without an initializer, with a `null` initializer, array initializers like `{1,2}`, and lambdas without a target type.
- **What does a switch expression add over a switch statement?**
  > It yields a value, uses non-fall-through arrow labels, allows comma-separated constants, and must be exhaustive, which the compiler checks for enums and sealed types.
- **How is indentation handled in text blocks?**
  > The common leading whitespace across all content lines and the closing `"""` line is removed; trailing whitespace is stripped. Moving the closing delimiter left keeps more indentation.
