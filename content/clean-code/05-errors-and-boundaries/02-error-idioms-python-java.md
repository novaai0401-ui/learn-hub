---
title: Error idioms in Python and Java
description: EAFP, context managers, checked exceptions and try-with-resources.
minutes: 9
objectives:
  - Contrast EAFP with LBYL
  - Clean up with context managers and try-with-resources
  - Explain the checked exception debate
---

## Explain it like I'm 10

Different languages have their own habits for dealing with errors. Python likes to just try the thing and catch the problem; Java has special rules about which errors a method must declare, and a neat way to always close files. Knowing these habits stops errors from silently disappearing.

Think of two ways to cross a room in the dark. One is "look before you leap": check every step with a torch. The other is "easier to ask forgiveness": walk and catch yourself if you trip. Python usually prefers the second.

Tiny example: in Python, `open("notes.txt")` inside `try` and catch `FileNotFoundError`, rather than first checking the file exists, because it could vanish between the check and the open.

Words to know:
- **EAFP**: "easier to ask forgiveness than permission", try first and handle failure.
- **LBYL**: "look before you leap", check first.
- **`raise ... from e`**: Python's way to keep the original error as the cause.
- **Checked exception**: a Java error the method must declare or handle.
- **try-with-resources**: Java code that closes a resource automatically, keeping any close error as a "suppressed" one.
- **`__exit__`**: the Python method that runs when a `with` block ends; returning True hides the error.

## Python

Python favours **EAFP** (easier to ask forgiveness than permission) over **LBYL** (look before you leap). LBYL can also race: the file may vanish
between the check and the open. `raise ... from` keeps causes, and `with` guarantees cleanup.

```python run
class ConfigError(Exception):
    pass

def port(settings):
    try:
        return int(settings["port"])
    except KeyError as e:
        raise ConfigError("port is missing") from e

class Resource:
    def __enter__(self):
        print("open")
        return self
    def __exit__(self, *exc):
        print("close")
        return False

try:
    with Resource():
        port({})
except ConfigError as e:
    print(e, "| cause:", type(e.__cause__).__name__)
```

Order matters: `close` prints before the handler runs, because leaving the `with` unwinds first.

## Java

Java has **checked** exceptions, which force callers to handle or declare them. They make failures explicit but leak implementation through signatures
(an interface that throws `SQLException` tells the world about SQL) and work badly with lambdas. Common modern practice is to translate them at the
boundary into unchecked domain exceptions. `try-with-resources` is the equivalent of `with`.

```java run
public class Main {
    static class Res implements AutoCloseable {
        Res() { System.out.println("open"); }
        public void close() { System.out.println("close"); }
    }
    static class StoreException extends RuntimeException {
        StoreException(String m, Throwable cause) { super(m, cause); }
    }
    static void save() {
        try (Res r = new Res()) {
            throw new java.io.IOException("disk full");
        } catch (java.io.IOException e) {
            throw new StoreException("save failed", e);
        }
    }
    public static void main(String[] args) {
        try { save(); }
        catch (StoreException e) { System.out.println(e.getMessage() + " | " + e.getCause().getMessage()); }
    }
}
```

## TypeScript cleanup

Use `try/finally`. Explicit resource management (`using`) exists in TypeScript 5.2 and later; check your target runtime before relying on it.

```typescript exercise id=finally
const log: string[] = [];
function withLock(work: () => string) {
  log.push("lock");
  const out = work(); // TODO: must unlock even if work throws
  log.push("unlock");
  return out;
}
try { withLock(() => { throw new Error("boom"); }); } catch { log.push("caught"); }
console.log(log.join(" "));
```

```text expect id=finally
lock unlock caught
```

```typescript solution id=finally
const log: string[] = [];
function withLock(work: () => string) {
  log.push("lock");
  try {
    return work();
  } finally {
    log.push("unlock");
  }
}
try { withLock(() => { throw new Error("boom"); }); } catch { log.push("caught"); }
console.log(log.join(" "));
```

## Exercise: the exception that vanished (Java)

With a hand-written `finally`, a failing `close()` replaces the body's exception, and the real cause is lost. Rewrite `work` with try-with-resources so the body's failure survives and the close failure is attached as suppressed.

```java exercise id=suppressed
public class Main {
    static class Res implements AutoCloseable {
        public void close() throws Exception { throw new Exception("close failed"); }
    }
    static void work() throws Exception {
        Res r = new Res(); // TODO: use try-with-resources
        try { throw new IllegalStateException("body failed"); }
        finally { r.close(); }
    }
    public static void main(String[] args) {
        try { work(); }
        catch (Exception e) {
            String extra = e.getSuppressed().length > 0 ? e.getSuppressed()[0].getMessage() : "none";
            System.out.println(e.getMessage() + " | suppressed: " + extra);
        }
    }
}
```

```text expect id=suppressed
body failed | suppressed: close failed
```

```java solution id=suppressed
public class Main {
    static class Res implements AutoCloseable {
        public void close() throws Exception { throw new Exception("close failed"); }
    }
    static void work() throws Exception {
        try (Res r = new Res()) {
            throw new IllegalStateException("body failed");
        }
    }
    public static void main(String[] args) {
        try { work(); }
        catch (Exception e) {
            String extra = e.getSuppressed().length > 0 ? e.getSuppressed()[0].getMessage() : "none";
            System.out.println(e.getMessage() + " | suppressed: " + extra);
        }
    }
}
```

## Interview check

**Q: EAFP versus LBYL?**
> EAFP tries and handles the exception; LBYL checks first. EAFP avoids time-of-check races and is Python's idiom.

**Q: What does `from e` do?**
> Sets `__cause__`, so the traceback shows the original failure.

**Q: Why do many teams avoid checked exceptions?**
> They leak implementation through interfaces, encourage empty catches, and compose poorly with lambdas.

**Q: What does try-with-resources do with a close failure?**
> If the body already threw, the close exception is attached as suppressed rather than replacing the original.

**Q: In Python, what does returning True from `__exit__` do?**
> Suppresses the exception. Doing that unintentionally is a nasty bug.
