---
title: Primitive obsession and illegal states
description: Value objects, and modelling so that bad states cannot be represented.
minutes: 10
objectives:
  - Replace primitives with value types
  - Replace boolean soup with a union
---

## Explain it like I'm 10

Types can stop bugs before the program even runs, if you design them so that wrong combinations simply cannot be written. Using plain strings and numbers for everything lets mistakes slip through, because the computer cannot tell an email from a name.

Think of a shape-sorter toy. The square block only fits the square hole, so a toddler cannot put it in the wrong place. Good types are shaped holes for your data.

Tiny example: an order with `isPaid: true` and `isCancelled: true` at the same time makes no sense, yet two booleans allow it. A single status that is exactly one of "pending", "paid" or "cancelled" makes the nonsense impossible.

Words to know:
- **Primitive obsession**: using raw strings and numbers where a small meaningful type would be safer.
- **Illegal state**: a combination of values that should never happen.
- **Union type**: a type that is exactly one of a few named options.
- **Value object**: a small type like `Email` or `Money` that checks itself when created and is compared by value.

Where the picture stops working: types only check what you model; a wrongly modelled rule is still a bug.

## Illegal states

If a type permits a combination that makes no sense, a bug will eventually produce it. `{ loading: true, error: "x", data: {...} }` is representable, but meaningless.
A union permits only real states.

```typescript run
type Fetch<T> =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed"; error: string }
  | { state: "done"; data: T };

function view(f: Fetch<string>) {
  switch (f.state) {
    case "idle": return "-";
    case "loading": return "...";
    case "failed": return `error: ${f.error}`;
    case "done": return f.data;
  }
}
console.log(view({ state: "loading" }), view({ state: "done", data: "ok" }));
```

Four booleans give 16 combinations; if only 4 are valid, 12 are bugs waiting.

## Value objects

Money as a float invites rounding errors: `0.1 + 0.2` is not `0.3`. Money as a value type keeps integer minor units and a currency, and forbids adding rupees to dollars.

```typescript run
class Money {
  private constructor(readonly minor: number, readonly currency: string) {}
  static of(minor: number, currency: string) {
    if (!Number.isInteger(minor)) throw new Error("minor units must be integer");
    return new Money(minor, currency);
  }
  plus(other: Money) {
    if (other.currency !== this.currency) throw new Error("currency mismatch");
    return new Money(this.minor + other.minor, this.currency);
  }
  toString() { return `${(this.minor / 100).toFixed(2)} ${this.currency}`; }
}
console.log(0.1 + 0.2 === 0.3, String(Money.of(10, "INR").plus(Money.of(20, "INR"))));
try { Money.of(1, "INR").plus(Money.of(1, "USD")); } catch (e) { console.log((e as Error).message); }
```

## Exercise: boolean soup to a union

Replace the flags with one `state` union, keeping the outputs.

```typescript exercise id=soup
type Conn = { connecting: boolean; connected: boolean; failed: boolean };
function label(c: Conn) {
  if (c.failed) return "failed";
  if (c.connected) return "online";
  if (c.connecting) return "connecting";
  return "offline";
}
const states: Conn[] = [
  { connecting: false, connected: false, failed: false },
  { connecting: true, connected: false, failed: false },
  { connecting: false, connected: true, failed: false },
  { connecting: false, connected: false, failed: true },
];
console.log(states.map(label).join()); // TODO: rewrite using ConnState strings
console.log(typeof states[0]);
```

```text expect id=soup
offline,connecting,online,failed
string
```

```typescript solution id=soup
type ConnState = "offline" | "connecting" | "online" | "failed";
const label = (state: ConnState) => state;
const states: ConnState[] = ["offline", "connecting", "online", "failed"];
console.log(states.map(label).join());
console.log(typeof states[0]);
```

## Exercise: value object in Java

Java records give value semantics for free. Turn `Money` into a record whose `plus` refuses mixed currencies. The checks use real `equals` and reflection, so a plain class fails.

```java exercise id=moneyrec
public class Main {
    // TODO: make this a record Money(long minor, String currency)
    static final class Money {
        final long minor; final String currency;
        Money(long minor, String currency) { this.minor = minor; this.currency = currency; }
        Money plus(Money other) { return new Money(minor + other.minor, currency); }
    }
    public static void main(String[] args) {
        Money a = new Money(10, "INR");
        System.out.println(a.plus(new Money(20, "INR")).minor);
        System.out.println(new Money(1, "INR").equals(new Money(1, "INR")));
        try { a.plus(new Money(1, "USD")); System.out.println("no check"); }
        catch (IllegalArgumentException e) { System.out.println(e.getMessage()); }
        System.out.println(Money.class.isRecord());
    }
}
```

```text expect id=moneyrec
30
true
currency mismatch
true
```

```java solution id=moneyrec
public class Main {
    record Money(long minor, String currency) {
        Money plus(Money other) {
            if (!currency.equals(other.currency)) throw new IllegalArgumentException("currency mismatch");
            return new Money(minor + other.minor, currency);
        }
    }
    public static void main(String[] args) {
        Money a = new Money(10, "INR");
        System.out.println(a.plus(new Money(20, "INR")).minor);
        System.out.println(new Money(1, "INR").equals(new Money(1, "INR")));
        try { a.plus(new Money(1, "USD")); System.out.println("no check"); }
        catch (IllegalArgumentException e) { System.out.println(e.getMessage()); }
        System.out.println(Money.class.isRecord());
    }
}
```

## Interview check

**Q: What is primitive obsession?**
> Using strings and numbers for domain concepts, losing validation and meaning.

**Q: What does "make illegal states unrepresentable" mean?**
> Design types so invalid combinations do not type-check, removing the need for runtime checks.

**Q: Why not floats for money?**
> Binary floats cannot represent most decimals exactly. Use integer minor units or a decimal type.

**Q: What makes a value object?**
> Immutable, compared by value, self-validating, with behaviour of its own.

**Q: What is the cost of branding primitives?**
> More types and conversion at edges. Apply to concepts where mix-ups are expensive, like IDs and money.
