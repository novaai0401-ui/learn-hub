---
title: Seams and breaking dependencies
description: Getting untestable code under test with minimal, safe edits.
minutes: 11
objectives:
  - Define seam and enabling point
  - Apply extract and override, and parameterize constructor
  - Use sprout and wrap to add behaviour
---

## Explain it like I'm 10

A seam is a place where you can change what code does without editing that code, so you can test it. Old code often reaches straight into databases, clocks and networks, making it hard to test. Breaking those dependencies at seams lets you test and change safely.

Think of a lamp wired straight into the wall versus one with a plug. With a plug you can unplug it and test it on a battery. A seam is like adding a plug.

Tiny example: `sendBill()` calls the real email server. Pass the email sender in as a parameter instead, and in a test you hand in a fake that just counts messages: 1 sent, check passed.

Words to know:
- **Seam**: a spot where behaviour can be swapped without editing the code there.
- **Dependency**: something your code needs, like a database or a clock.
- **Extract and override**: move the awkward call into its own method, then override it in a test subclass.
- **Sprout / wrap**: add new behaviour in a new tested function instead of inside the messy one.
- **Parameterize constructor**: pass a dependency in when the object is created.

## Seams

A **seam** is a place where behaviour can change without editing that place. The **enabling point** is where you pick which behaviour. Common seams: parameters, constructor injection, module mocks, subclass overrides.

```typescript run
// Before: hard-wired, untestable
// function isWeekendSale() { return new Date().getDay() === 6; }

// Parameterize with a default: existing callers do not change
function isWeekendSale(now: () => Date = () => new Date()) {
  return now().getUTCDay() === 6;
}
console.log(isWeekendSale(() => new Date(Date.UTC(2026, 9, 31))));  // a Saturday
console.log(isWeekendSale(() => new Date(Date.UTC(2026, 10, 2))));  // a Monday
```

## Extract and override

```java run
public class Main {
    static class Invoicer {
        String send(int cents) { return post("amount=" + cents); }
        protected String post(String body) { throw new IllegalStateException("real network"); }
    }
    static class TestInvoicer extends Invoicer {
        @Override protected String post(String body) { return "captured " + body; }
    }
    public static void main(String[] args) {
        System.out.println(new TestInvoicer().send(250));
    }
}
```

This is a temporary tool: it gets tests in place so you can move to real injection.

## Adding behaviour without touching the mess

- **Sprout**: write new logic as a new tested function and call it from one line in the old code.
- **Wrap**: rename the old function, and create a new one with the old name that calls it plus the new step.

Python tests also use `unittest.mock.patch`, a seam at the module's name lookup. Patch where the name is **used**, not defined.

## Exercise: wrap

Without editing `pay`, add audit logging: `wrapWithAudit(fn, log)` returns a function that behaves the same and pushes `pay:<amount>`.

```typescript exercise id=wrap
const pay = (amount: number) => `paid ${amount}`;
function wrapWithAudit(fn: (n: number) => string, log: string[]) {
  return fn; // TODO
}
const log: string[] = [];
const audited = wrapWithAudit(pay, log);
console.log(audited(5));
console.log(log.join());
```

```text expect id=wrap
paid 5
pay:5
```

```typescript solution id=wrap
const pay = (amount: number) => `paid ${amount}`;
function wrapWithAudit(fn: (n: number) => string, log: string[]) {
  return (amount: number) => {
    log.push(`pay:${amount}`);
    return fn(amount);
  };
}
const log: string[] = [];
const audited = wrapWithAudit(pay, log);
console.log(audited(5));
console.log(log.join());
```

## Exercise: parameterize constructor (Java)

`Invoicer` builds its own mailer, so tests would hit the real thing. Add a constructor taking a `Mailer`, and keep the no-argument constructor so existing callers do not change. That is the classic minimal seam.

```java exercise id=ctorseam
public class Main {
    interface Mailer { String post(String body); }
    static class RealMailer implements Mailer {
        public String post(String body) { throw new IllegalStateException("real network"); }
    }
    static class Invoicer {
        private final Mailer mailer = new RealMailer(); // TODO: two constructors
        String send(int cents) { return mailer.post("amount=" + cents); }
    }
    public static void main(String[] args) throws Exception {
        System.out.println(Invoicer.class.getDeclaredConstructors().length);
        Mailer fake = body -> "captured " + body;
        try {
            Invoicer tested = Invoicer.class.getDeclaredConstructor(Mailer.class).newInstance(fake);
            System.out.println(tested.send(250));
        } catch (NoSuchMethodException e) { System.out.println("no seam"); }
        new Invoicer(); // old callers still compile
    }
}
```

```text expect id=ctorseam
2
captured amount=250
```

```java solution id=ctorseam
public class Main {
    interface Mailer { String post(String body); }
    static class RealMailer implements Mailer {
        public String post(String body) { throw new IllegalStateException("real network"); }
    }
    static class Invoicer {
        private final Mailer mailer;
        Invoicer() { this(new RealMailer()); }
        Invoicer(Mailer mailer) { this.mailer = mailer; }
        String send(int cents) { return mailer.post("amount=" + cents); }
    }
    public static void main(String[] args) throws Exception {
        System.out.println(Invoicer.class.getDeclaredConstructors().length);
        Mailer fake = body -> "captured " + body;
        try {
            Invoicer tested = Invoicer.class.getDeclaredConstructor(Mailer.class).newInstance(fake);
            System.out.println(tested.send(250));
        } catch (NoSuchMethodException e) { System.out.println("no seam"); }
        new Invoicer(); // old callers still compile
    }
}
```

## Interview check

**Q: What is a seam?**
> A place to alter behaviour without editing there, controlled from an enabling point.

**Q: Sprout versus wrap?**
> Sprout adds a new function called from old code. Wrap surrounds old code with new behaviour.

**Q: How do you test a class that constructs its own DB client?**
> Parameterize the constructor with a default, keeping callers unchanged, and pass a fake in tests.

**Q: Where do you patch in Python?**
> Where the name is looked up: `orders.send`, not `mailer.send`, if orders did `from mailer import send`.

**Q: Why is extract and override only a stepping stone?**
> It depends on inheritance and hides the dependency. Prefer explicit injection once covered.
