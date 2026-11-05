---
title: Custom exceptions and exception best practices
description: Designing an exception hierarchy, carrying context, stack trace cost, exceptions vs return values, and the cost of exceptions as control flow.
minutes: 11
objectives:
  - Write custom checked and unchecked exceptions with context fields and causes
  - Explain why exceptions are expensive and when not to use them
  - Apply fail-fast, exception translation and the "throw early, catch late" rule
---

## Explain it like I'm 10

Java has many ready-made problem types, but sometimes you want your own, with a clear name and useful details attached, such as "not enough money, short by 40 cents". These are custom exceptions. This lesson also covers good habits for using exceptions well.

Think of a hospital. A general "patient is unwell" note is not very helpful. A note that says "broken arm, left side, room 12" lets the right doctor act fast. A custom exception is that detailed note, and a family of related notes (all "payment problems") lets one desk handle them all or a specialist handle one kind.

Example: charging order o2 with 10 cents when it costs 50 throws "insufficient funds, short by 40".

Exceptions are slow to create, because Java writes down the whole trail of method calls that led there. So do not use them for normal, expected answers, such as "is this text a number?". Return a plain answer instead.

Good habits: check inputs early, handle problems where you can fix them, and keep the original cause.

Words to know:
- **Custom exception**: your own exception class, usually with extra detail fields.
- **Stack trace**: the recorded list of method calls that led to the problem.
- **Fail fast**: reject bad input right at the start.
- **Exception translation**: turning a low-level problem into one that makes sense at your level.
- **Interrupt**: a signal asking a thread to stop; restore it if you catch it.

## Designing a custom exception

Extend `RuntimeException` (unchecked) or `Exception` (checked). Always provide the standard
constructors (`message`, `message + cause`) so callers can chain. Add **fields for context** the
handler needs (an error code, the offending ID) rather than parsing the message. Give your
application a small hierarchy with a common base so callers can catch broadly or narrowly.

```java run
// Base type for the domain: callers can catch everything from this layer at once
class PaymentException extends RuntimeException {
    private final String orderId;
    PaymentException(String orderId, String message) { this(orderId, message, null); }
    PaymentException(String orderId, String message, Throwable cause) {
        super(message, cause);
        this.orderId = orderId;
    }
    String orderId() { return orderId; }
}

class InsufficientFundsException extends PaymentException {
    private final long shortfallCents;
    InsufficientFundsException(String orderId, long shortfallCents) {
        super(orderId, "short by " + shortfallCents + " cents");
        this.shortfallCents = shortfallCents;
    }
    long shortfallCents() { return shortfallCents; }
}

class GatewayException extends PaymentException {
    GatewayException(String orderId, Throwable cause) { super(orderId, "gateway failure", cause); }
}

public class CustomExceptions {
    static void charge(String orderId, long balance, long amount, boolean gatewayUp) {
        if (!gatewayUp) throw new GatewayException(orderId, new java.io.IOException("timeout"));
        if (balance < amount) throw new InsufficientFundsException(orderId, amount - balance);
        System.out.println("charged " + orderId);
    }

    public static void main(String[] args) {
        charge("o1", 100, 50, true);
        try {
            charge("o2", 10, 50, true);
        } catch (InsufficientFundsException e) {                        // specific first
            System.out.println(e.orderId() + ": " + e.getMessage() + " / " + e.shortfallCents());
        }
        try {
            charge("o3", 100, 50, false);
        } catch (PaymentException e) {                                  // broad catch via base type
            System.out.println(e.orderId() + ": " + e.getMessage() + " <- " + e.getCause().getMessage());
        }
    }
}
```

## Exceptions are expensive — mostly the stack trace

Creating a `Throwable` calls `fillInStackTrace()`, which walks the whole call stack. Throwing
and unwinding is also slower than a normal return. Consequences:

* Do not use exceptions for ordinary control flow (e.g. catching `NumberFormatException` to test
  "is this numeric" in a hot loop, or `ArrayIndexOutOfBounds` to end iteration).
* For high-frequency, expected failures return a result type (`Optional`, a sealed result, a
  boolean) instead.
* If you *must* throw frequently with a known type, override `fillInStackTrace` to a no-op or use
  the protected constructor with `writableStackTrace = false`.

```java run
import java.util.Optional;

class Fast extends RuntimeException {
    Fast(String msg) { super(msg, null, false, false); }     // no suppression, no stack trace
}

public class ExceptionCost {
    // Control flow via exception: works, but wasteful and hides intent
    static boolean isIntViaException(String s) {
        try { Integer.parseInt(s); return true; } catch (NumberFormatException e) { return false; }
    }
    // Explicit result instead of an exception
    static Optional<Integer> tryParse(String s) {
        if (s == null || s.isEmpty()) return Optional.empty();
        int i = s.charAt(0) == '-' ? 1 : 0;
        if (i == s.length()) return Optional.empty();
        for (; i < s.length(); i++) if (!Character.isDigit(s.charAt(i))) return Optional.empty();
        return Optional.of(Integer.parseInt(s));
    }

    public static void main(String[] args) {
        System.out.println(isIntViaException("12") + " " + isIntViaException("1x"));
        System.out.println(tryParse("-34").orElse(0) + " " + tryParse("abc").isPresent());

        Fast f = new Fast("cheap");
        System.out.println(f.getStackTrace().length + " frames, message=" + f.getMessage());
        RuntimeException full = new RuntimeException("normal");
        System.out.println(full.getStackTrace().length > 0);
    }
}
```

## Best practices interviewers listen for

1. **Throw early, catch late.** Validate arguments at the top of a method (fail fast with
   `IllegalArgumentException`/`Objects.requireNonNull`); handle exceptions where you can actually
   do something (retry, fallback, translate to an HTTP status).
2. **Preserve the cause** when wrapping. Never `throw new X(e.getMessage())` — the stack is gone.
3. **Don't log and rethrow** the same exception at every layer; it floods the log with duplicates.
4. **Restore the interrupt**: `catch (InterruptedException e) { Thread.currentThread().interrupt(); ... }`.
5. **Prefer standard exceptions**: `IllegalArgumentException`, `IllegalStateException`,
   `UnsupportedOperationException`, `NoSuchElementException` are understood by every reader.
6. **Exceptions should be exceptional**: expected outcomes get a return type.

```java run
import java.util.Objects;

public class FailFast {
    static String greet(String name, int times) {
        Objects.requireNonNull(name, "name");                           // NPE with a useful message
        if (times < 1) throw new IllegalArgumentException("times must be >= 1, got " + times);
        return name.repeat(times);
    }

    public static void main(String[] args) {
        System.out.println(greet("hi", 2));
        try { greet(null, 1); } catch (NullPointerException e) { System.out.println("NPE: " + e.getMessage()); }
        try { greet("x", 0); } catch (IllegalArgumentException e) { System.out.println("IAE: " + e.getMessage()); }

        // Restoring the interrupt flag is the correct way to "handle" InterruptedException
        Thread.currentThread().interrupt();
        try {
            Thread.sleep(10);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();                         // re-assert for callers
            System.out.println("interrupted, flag restored: " + Thread.currentThread().isInterrupted());
        }
        Thread.interrupted();   // clear it so the demo ends cleanly
    }
}
```

## Exercise: a validation exception with context

Create `ValidationException extends RuntimeException` carrying a `field` name. `validateUser`
throws it for an empty name (`field="name"`, message `"must not be empty"`) or an age below 18
(`field="age"`, message `"must be >= 18"`). The handler prints `field: message`.

```java exercise id=validation-exception
class ValidationException extends RuntimeException {
    // TODO: private final String field; constructor (field, message); getter field()
    ValidationException(String message) { super(message); }
}

public class Validate {
    static void validateUser(String name, int age) {
        // TODO: throw ValidationException with the right field and message
    }

    public static void main(String[] args) {
        String[] names = { "ann", "", "bob" };
        int[] ages = { 30, 25, 12 };
        for (int i = 0; i < names.length; i++) {
            try {
                validateUser(names[i], ages[i]);
                System.out.println("valid " + names[i]);
            } catch (ValidationException e) {
                System.out.println(e.field() + ": " + e.getMessage());
            }
        }
    }
}
```

```text expect id=validation-exception
valid ann
name: must not be empty
age: must be >= 18
```

```java solution id=validation-exception
class ValidationException extends RuntimeException {
    private final String field;
    ValidationException(String field, String message) { super(message); this.field = field; }
    String field() { return field; }
}

public class Validate {
    static void validateUser(String name, int age) {
        if (name == null || name.isEmpty()) throw new ValidationException("name", "must not be empty");
        if (age < 18) throw new ValidationException("age", "must be >= 18");
    }

    public static void main(String[] args) {
        String[] names = { "ann", "", "bob" };
        int[] ages = { 30, 25, 12 };
        for (int i = 0; i < names.length; i++) {
            try {
                validateUser(names[i], ages[i]);
                System.out.println("valid " + names[i]);
            } catch (ValidationException e) {
                System.out.println(e.field() + ": " + e.getMessage());
            }
        }
    }
}
```

## Exercise: retry with exception translation

`fetch` fails with a checked `java.io.IOException` the first `failures` times. Implement
`fetchWithRetry(maxAttempts)`: retry on `IOException`; if all attempts fail, throw an unchecked
`ServiceUnavailableException("gave up after N attempts")` with the last `IOException` as cause.

```java exercise id=retry-translate
import java.io.IOException;

class ServiceUnavailableException extends RuntimeException {
    ServiceUnavailableException(String msg, Throwable cause) { super(msg, cause); }
}

public class Retry {
    static int failures;
    static String fetch() throws IOException {
        if (failures > 0) { failures--; throw new IOException("flaky"); }
        return "payload";
    }

    static String fetchWithRetry(int maxAttempts) {
        // TODO: loop maxAttempts times; return on success; after the loop throw ServiceUnavailableException
        return "";
    }

    public static void main(String[] args) {
        failures = 2;
        System.out.println(fetchWithRetry(3));
        failures = 5;
        try {
            fetchWithRetry(3);
        } catch (ServiceUnavailableException e) {
            System.out.println(e.getMessage() + " / cause: " + e.getCause().getMessage());
        }
    }
}
```

```text expect id=retry-translate
payload
gave up after 3 attempts / cause: flaky
```

```java solution id=retry-translate
import java.io.IOException;

class ServiceUnavailableException extends RuntimeException {
    ServiceUnavailableException(String msg, Throwable cause) { super(msg, cause); }
}

public class Retry {
    static int failures;
    static String fetch() throws IOException {
        if (failures > 0) { failures--; throw new IOException("flaky"); }
        return "payload";
    }

    static String fetchWithRetry(int maxAttempts) {
        IOException last = null;
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return fetch();
            } catch (IOException e) {
                last = e;
            }
        }
        throw new ServiceUnavailableException("gave up after " + maxAttempts + " attempts", last);
    }

    public static void main(String[] args) {
        failures = 2;
        System.out.println(fetchWithRetry(3));
        failures = 5;
        try {
            fetchWithRetry(3);
        } catch (ServiceUnavailableException e) {
            System.out.println(e.getMessage() + " / cause: " + e.getCause().getMessage());
        }
    }
}
```

## Interview check

- **Why are exceptions expensive?**
  > Construction captures the entire stack trace (`fillInStackTrace`), and unwinding the stack defeats JIT optimizations. Throwing in a hot path can be orders of magnitude slower than a normal return. Pre-allocated or stackless exceptions mitigate this.
- **How should a custom exception be structured?**
  > Extend `RuntimeException` or `Exception` deliberately, provide `(message)` and `(message, cause)` constructors, add typed fields for context the handler needs, and group related exceptions under a common base class.
- **What is exception translation?**
  > Catching a low-level exception (`SQLException`) and rethrowing one meaningful at your abstraction (`DataAccessException`), always passing the original as the cause. It keeps implementation details from leaking through the API.
- **What should you do when catching `InterruptedException`?**
  > Either propagate it or call `Thread.currentThread().interrupt()` before handling, so the interrupt flag is restored and higher-level code (executors, loops) can see the cancellation request.
- **Is it OK to use exceptions for control flow?**
  > No. It is slow, obscures intent, and couples unrelated code paths. Use return values, `Optional`, or explicit checks for expected conditions.
