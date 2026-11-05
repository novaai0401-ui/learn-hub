---
title: Parameters, flags and side effects
description: Argument lists, boolean flags, command-query separation and output arguments.
minutes: 12
objectives:
  - Replace flag arguments with named operations
  - Group parameters that travel together
  - Separate commands from queries
---

## Explain it like I'm 10

Every input a function takes is one more thing a reader has to understand, and some inputs are sneaky. A true or false switch often means the function secretly does two jobs. And a function that both changes things and answers a question is harder to trust.

Imagine asking a friend, "What time is it?" and they also quietly reset your alarm. You only wanted an answer. Questions should not change anything; commands should be clearly commands.

Tiny example: `print(report, true)` makes you wonder what `true` means. Two functions, `printDraft(report)` and `printFinal(report)`, need no guessing.

Words to know:
- **Parameter**: an input you hand to a function.
- **Flag argument**: a true or false input that switches the function's behaviour.
- **Side effect**: a change the function makes outside itself, like saving or printing.
- **Command-query separation**: a function either does something or answers something, not both.
- **Output argument**: an input the function changes to pass back a result.
- **Builder**: a helper object for setting many optional values one by one, used often in Java.

## Parameters are a reader cost

`createUser("a", true, false, 3)` tells a call-site reader nothing. Three fixes, in order of preference: remove the
parameter, group related ones into an object, or use named options.

A **boolean flag** usually means two functions in one. The caller already knows which branch it wants, so offer
two names.

```typescript run
// Before
function render(doc: string, draft: boolean) {
  return draft ? `[DRAFT] ${doc}` : doc.toUpperCase();
}
console.log(render("q3", true), render("q3", false));

// After
const renderDraft = (doc: string) => `[DRAFT] ${doc}`;
const renderFinal = (doc: string) => doc.toUpperCase();
console.log(renderDraft("q3"), renderFinal("q3"));
```

Python has keyword-only arguments, and Java has neither named arguments nor defaults, so it reaches for builders or
records:

```python run
def send(message, *, retries=3, urgent=False):
    return f"{message} retries={retries} urgent={urgent}"

print(send("hi", urgent=True))
try:
    send("hi", 5)
except TypeError:
    print("positional retries rejected")
```

```java run
public class Main {
    record SendOptions(int retries, boolean urgent) {
        static SendOptions defaults() { return new SendOptions(3, false); }
        SendOptions withUrgent(boolean value) { return new SendOptions(retries, value); }
    }
    static String send(String message, SendOptions o) {
        return message + " retries=" + o.retries() + " urgent=" + o.urgent();
    }
    public static void main(String[] args) {
        System.out.println(send("hi", SendOptions.defaults().withUrgent(true)));
    }
}
```

## Command-query separation

Bertrand Meyer's rule: a function either **answers a question** or **changes something**, not both. Reading a value should
be safe to do twice. Pragmatic exceptions exist: `stack.pop()`, `map.computeIfAbsent`, and atomic compare-and-set, where
splitting would create a race.

```typescript run
// Hidden mutation inside a "query"
const seen: string[] = [];
function isNewBad(id: string) { if (seen.includes(id)) return false; seen.push(id); return true; }
console.log(isNewBad("a"), isNewBad("a")); // same question, different answers
```

## Output arguments

Mutating an argument (`fill(result)`) hides the data flow. Return the value instead, unless a hot path justifies buffer
reuse and says so.

## Exercise: remove the flag

Replace `price(order, true/false)` with `retailPrice` and `wholesalePrice`.

```typescript exercise id=flag
function price(cents: number, wholesale: boolean) {
  return wholesale ? Math.round(cents * 0.8) : cents + 100;
}
const retailPrice = (c: number) => price(c, false); // TODO: no flag left anywhere
const wholesalePrice = (c: number) => price(c, true);
console.log(retailPrice(1000), wholesalePrice(1000));
console.log(typeof price);
```

```text expect id=flag
1100 800
undefined
```

```typescript solution id=flag
const retailPrice = (cents: number) => cents + 100;
const wholesalePrice = (cents: number) => Math.round(cents * 0.8);
console.log(retailPrice(1000), wholesalePrice(1000));
console.log(typeof price);
```

## Exercise: separate command from query

`takeNext` mixes read and write. Provide `peek()` and `advance()` on the queue.

```typescript exercise id=cqs
class Queue {
  private items = ["a", "b"];
  takeNext() { return this.items.shift(); }
  // TODO: peek(): read only. advance(): remove first, returns nothing
  peek(): string | undefined { return undefined; }
  advance(): void {}
}
const q = new Queue();
console.log(q.peek(), q.peek());
q.advance();
console.log(q.peek());
```

```text expect id=cqs
a a
b
```

```typescript solution id=cqs
class Queue {
  private items = ["a", "b"];
  peek(): string | undefined { return this.items[0]; }
  advance(): void { this.items.shift(); }
}
const q = new Queue();
console.log(q.peek(), q.peek());
q.advance();
console.log(q.peek());
```

## Exercise: remove the flag in Java

Java has no `typeof` for a missing name, so this check lists the class's own methods by reflection. Replace `price(int, boolean)` with `retailPrice(int)` and `wholesalePrice(int)`.

```java exercise id=flagjava
import java.util.*;

public class Main {
    static int price(int cents, boolean wholesale) { return wholesale ? cents * 80 / 100 : cents + 100; } // TODO
    public static void main(String[] args) throws Exception {
        List<String> names = new ArrayList<>();
        for (var m : Main.class.getDeclaredMethods())
            if (!m.getName().equals("main") && !m.isSynthetic()) names.add(m.getName());
        Collections.sort(names);
        System.out.println(names);
        for (String n : names)
            if (!n.equals("price")) System.out.println(n + " " + Main.class.getDeclaredMethod(n, int.class).invoke(null, 1000));
    }
}
```

```text expect id=flagjava
[retailPrice, wholesalePrice]
retailPrice 1100
wholesalePrice 800
```

```java solution id=flagjava
import java.util.*;

public class Main {
    static int retailPrice(int cents) { return cents + 100; }
    static int wholesalePrice(int cents) { return cents * 80 / 100; }
    public static void main(String[] args) throws Exception {
        List<String> names = new ArrayList<>();
        for (var m : Main.class.getDeclaredMethods())
            if (!m.getName().equals("main") && !m.isSynthetic()) names.add(m.getName());
        Collections.sort(names);
        System.out.println(names);
        for (String n : names)
            if (!n.equals("price")) System.out.println(n + " " + Main.class.getDeclaredMethod(n, int.class).invoke(null, 1000));
    }
}
```

## Interview check

**Q: Why is a boolean parameter a smell?**
> The call site reads poorly and the function has two behaviours. Two named functions, or an enum, are clearer.

**Q: State command-query separation and an exception.**
> Questions do not change state; commands return nothing. Exception: atomic operations such as pop or compare-and-set, where separate calls would race.

**Q: How do you handle many optional parameters in Java?**
> A builder, or a record with `with` methods. Telescoping constructors do not scale.

**Q: What does `*` do in a Python signature?**
> Everything after it is keyword-only, which makes call sites self-describing.

**Q: How many parameters is too many?**
> No magic number. Beyond about three, ask whether some belong together or whether the function does too much.
