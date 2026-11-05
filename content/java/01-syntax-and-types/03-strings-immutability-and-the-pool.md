---
title: Strings, immutability and the string pool
description: Why String is immutable, how the pool and intern() work, == vs equals, and when to reach for StringBuilder.
minutes: 14
objectives:
  - Explain why String is immutable and what that buys the JVM
  - Predict `==` results for literals, concatenations and `new String`
  - Use StringBuilder and the core String API correctly
---

## Explain it like I'm 10

A string is a piece of text, like "hello". In Java a string can never be changed after it is made. Anything that looks like changing it, such as making it uppercase, really makes a new string and leaves the old one as it was.

Think of words carved into a stone tablet. You cannot rub out a letter; to get "HELLO" you carve a fresh tablet. Because tablets never change, everyone can safely share one. So Java keeps a shared shelf (the pool) where identical text written directly in the program is stored just once.

Example: if two parts of your program both write "cat", they point to the same tablet on the shelf. If one part builds "cat" while the program runs, from "ca" plus "t", it gets a new tablet with the same letters. Asking "same tablet?" then says no, but asking "same letters?" says yes. Always ask about the letters.

To build a long text bit by bit, use a notepad you can keep writing on, then make one tablet at the end. Carving a new tablet for every added letter is slow.

Words to know:
- **Immutable**: cannot be changed once created.
- **String pool**: the shared shelf of text written directly in the code.
- **intern**: asking Java for the shelf copy of some text.
- **StringBuilder**: the reusable notepad for building text.
- **equals**: compares the letters, not which object it is.

## String is immutable

A `String` wraps a `final` array of characters (bytes since Java 9's compact strings) and every
"modifying" method (`toUpperCase`, `replace`, `substring`, `+`) returns a **new** `String`. The
original is never changed. Immutability makes strings:

* **safe to share** across threads with no synchronization;
* **safe as `HashMap` keys** — the hash code cannot change after insertion (and it is cached);
* **safe for security-sensitive APIs** — a file path or class name cannot be mutated after a check;
* **poolable** — identical literals can share one instance.

```java run
public class Immutable {
    public static void main(String[] args) {
        String s = "hello";
        s.toUpperCase();                 // result discarded — s is unchanged
        System.out.println(s);
        String t = s.toUpperCase();      // new object
        System.out.println(s + " " + t);

        String a = "java";
        String b = a;
        a = a + "!";                     // a now points to a NEW string; b still "java"
        System.out.println(a + " " + b);

        System.out.println(s.length() + " " + s.charAt(1) + " " + s.indexOf("ll") + " " + s.substring(1, 3));
        System.out.println("  padded ".trim() + "|" + "a,b,,c".split(",").length + "|" + String.join("-", "x", "y"));
        System.out.println("Hello".equalsIgnoreCase("hello") + " " + "b".compareTo("a") + " " + "abc".contains("bc"));
        System.out.println("ab".repeat(3) + " " + "   ".isBlank() + " " + " x ".strip() + "|");
    }
}
```

## The string pool, `==` and `equals`

String **literals** are interned in the **string pool** (a hash table in the heap since Java 7).
Two identical literals are the *same object*. `new String("x")` forces a fresh heap object outside
the pool. Compile-time constant expressions (`"a" + "b"`, `final` variables) are folded and
pooled too; runtime concatenation is not.

```java run
public class Pool {
    public static void main(String[] args) {
        String a = "hello";
        String b = "hello";
        String c = new String("hello");
        String d = "hel" + "lo";                 // constant folding -> pooled
        String part = "hel";
        String e = part + "lo";                  // runtime concat -> new object
        final String fpart = "hel";
        String f = fpart + "lo";                 // final constant -> folded -> pooled

        System.out.println(a == b);              // true
        System.out.println(a == c);              // false
        System.out.println(a.equals(c));         // true
        System.out.println(a == d);              // true
        System.out.println(a == e);              // false
        System.out.println(a == e.intern());     // true: intern returns the pooled instance
        System.out.println(a == f);              // true
    }
}
```

> **Always** compare strings with `equals` (or `equalsIgnoreCase`). `==` only "works" by accident
> of pooling, and it breaks the moment a string comes from user input, a file, or a database.

### `hashCode` is cached

`String.hashCode()` computes `s[0]*31^(n-1) + ... + s[n-1]` once and caches it in a field — only
possible because the content cannot change. This is why strings are the ideal map key.

## StringBuilder: mutable, not thread-safe

Concatenating in a loop with `+` creates a new `String` on every iteration: O(n²) characters
copied. `StringBuilder` grows an internal buffer and copies once at the end. (`StringBuffer` is
the synchronized legacy twin — almost never what you want.) Since Java 9 a single `a + b + c`
expression compiles to one `invokedynamic` call that is already efficient; the problem is only the
*loop*.

```java run
public class Builder {
    public static void main(String[] args) {
        StringBuilder sb = new StringBuilder();
        for (int i = 1; i <= 5; i++) {
            sb.append(i).append(i < 5 ? "," : "");
        }
        System.out.println(sb);                               // 1,2,3,4,5
        System.out.println(sb.length() + " " + sb.reverse()); // reverse is in place
        sb.setLength(0);                                      // clear and reuse
        sb.append("racecar");
        System.out.println(sb.insert(0, "[").append("]").toString());
        System.out.println(sb.indexOf("car") + " " + sb.deleteCharAt(0).charAt(0));

        // Common string utilities
        String csv = "  alice, bob ,carol  ";
        String[] names = csv.trim().split("\\s*,\\s*");
        System.out.println(String.join("|", names));
        System.out.println(String.format("%-6s|%6s|%05d|%.2f", "left", "right", 42, Math.PI));
        System.out.println("Hello World".chars().filter(ch -> ch == 'o').count());
        System.out.println(String.valueOf(3.5) + Integer.parseInt("7") + 'c');
    }
}
```

### Text blocks (Java 15)

Multi-line strings keep their formatting; common leading indentation is stripped.

```java run
public class TextBlock {
    public static void main(String[] args) {
        String json = """
            {
              "name": "learnhub",
              "tracks": 4
            }
            """;
        System.out.print(json);
        System.out.println(json.lines().count());
    }
}
```

## Exercise: reverse words

Reverse the order of words in a sentence (not the characters) using `split` and a
`StringBuilder`. Collapse multiple spaces into one.

```java exercise id=reverse-words
public class ReverseWords {
    static String reverseWords(String s) {
        String[] words = s.trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        // TODO: append words from last to first, separated by a single space
        return sb.toString();
    }
    public static void main(String[] args) {
        System.out.println(reverseWords("the  quick brown   fox"));
        System.out.println(reverseWords("  single "));
        System.out.println(reverseWords("a b"));
    }
}
```

```text expect id=reverse-words
fox brown quick the
single
b a
```

```java solution id=reverse-words
public class ReverseWords {
    static String reverseWords(String s) {
        String[] words = s.trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (int i = words.length - 1; i >= 0; i--) {
            sb.append(words[i]);
            if (i > 0) sb.append(' ');
        }
        return sb.toString();
    }
    public static void main(String[] args) {
        System.out.println(reverseWords("the  quick brown   fox"));
        System.out.println(reverseWords("  single "));
        System.out.println(reverseWords("a b"));
    }
}
```

## Exercise: pool predictions

Fill the five booleans so that the printed result matches the real JVM behaviour. Do not run first;
reason about pooling and constant folding, then verify.

```java exercise id=pool-predict
public class PoolPredict {
    public static void main(String[] args) {
        String a = "ja" + "va";
        String b = "java";
        String prefix = "ja";
        String c = prefix + "va";
        String d = new String("java");
        String e = d.intern();

        boolean p1 = false; // TODO: a == b
        boolean p2 = false; // TODO: b == c
        boolean p3 = false; // TODO: b.equals(c)
        boolean p4 = false; // TODO: b == d
        boolean p5 = false; // TODO: b == e

        System.out.println(p1 == (a == b));
        System.out.println(p2 == (b == c));
        System.out.println(p3 == b.equals(c));
        System.out.println(p4 == (b == d));
        System.out.println(p5 == (b == e));
        System.out.println(p1 + " " + p2 + " " + p3 + " " + p4 + " " + p5);
    }
}
```

```text expect id=pool-predict
true
true
true
true
true
true false true false true
```

```java solution id=pool-predict
public class PoolPredict {
    public static void main(String[] args) {
        String a = "ja" + "va";
        String b = "java";
        String prefix = "ja";
        String c = prefix + "va";
        String d = new String("java");
        String e = d.intern();

        boolean p1 = true;
        boolean p2 = false;
        boolean p3 = true;
        boolean p4 = false;
        boolean p5 = true;

        System.out.println(p1 == (a == b));
        System.out.println(p2 == (b == c));
        System.out.println(p3 == b.equals(c));
        System.out.println(p4 == (b == d));
        System.out.println(p5 == (b == e));
        System.out.println(p1 + " " + p2 + " " + p3 + " " + p4 + " " + p5);
    }
}
```

## Interview check

- **Why is `String` immutable in Java?**
  > Security (paths/class names can't change after validation), thread safety without locks, a cached `hashCode` that makes it a reliable map key, and the string pool, which only works if shared instances cannot be mutated.
- **How many objects does `String s = new String("abc");` create?**
  > Up to two: the literal `"abc"` in the pool (created at class loading if not already present) and the new heap object. `s` refers to the heap copy, not the pooled one.
- **What does `intern()` do?**
  > Returns the canonical pooled instance with the same content, adding the string to the pool if absent. Afterwards `==` with a literal is `true`. Useful for memory deduplication, rarely needed in modern code.
- **`String` vs `StringBuilder` vs `StringBuffer`?**
  > `String` is immutable. `StringBuilder` is mutable and not synchronized — the default for building strings. `StringBuffer` is the synchronized legacy version; it is slower and almost never required because builders rarely cross threads.
- **Is `"a" + "b" == "ab"` true?**
  > Yes: the compiler folds constant expressions into a single literal, which is pooled. If either operand were a non-final variable the concatenation would happen at runtime and produce a fresh object.
