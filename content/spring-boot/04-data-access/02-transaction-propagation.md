---
title: "@Transactional propagation"
description: What a transaction manager does on each @Transactional call, and how REQUIRED, REQUIRES_NEW, NESTED, SUPPORTS, MANDATORY and NEVER decide whether to join, suspend or start a transaction.
minutes: 14
objectives:
  - Describe what PlatformTransactionManager does around a @Transactional method
  - Predict the outcome of REQUIRED vs REQUIRES_NEW when an inner call fails
  - Explain the "rollback-only" UnexpectedRollbackException trap
---

## Explain it like I'm 10

A transaction makes several database changes all-or-nothing. When one transactional method calls another, propagation decides: join the existing transaction, pause it and start a fresh one, or refuse.

Think of a group project. REQUIRED means "if a group is already working, join it; otherwise start one". REQUIRES_NEW means "set the group's work aside, do my own separate piece, then come back". MANDATORY means "I only work inside an existing group". NEVER means "I refuse to work inside a group".

Tiny example: placeOrder runs in a transaction and calls logAudit with REQUIRES_NEW. If placeOrder later fails and rolls back, the audit row is still saved. But if an inner REQUIRED method fails, it marks the shared transaction "rollback only", and the outer commit fails even if you caught the error.

**Words to know**
- **Transaction**: a group of changes that commit or roll back together.
- **@Transactional**: marks a method to run inside a transaction.
- **Transaction manager**: the Spring component that starts, commits and rolls back.
- **Propagation**: the rule for how a method relates to an existing transaction.
- **REQUIRED / REQUIRES_NEW / NESTED**: join, start a separate one, or use a savepoint inside the current one.
- **SUPPORTS / MANDATORY / NEVER**: join if one exists, require one, or forbid one.
- **Rollback-only**: a mark that forces the transaction to roll back.

## What the interceptor actually does

`@Transactional` is implemented by `TransactionInterceptor`, which wraps your bean in a proxy (module 5). On every call:

```
txStatus = transactionManager.getTransaction(definition)   // join, suspend+begin, or begin
try {
    result = invoke target method
} catch (Throwable ex) {
    if (rollbackOn(ex)) transactionManager.rollback(txStatus)  // or mark rollback-only if joined
    else                transactionManager.commit(txStatus)
    throw ex
}
transactionManager.commit(txStatus)                         // only really commits if this call began the tx
```

The physical transaction (a JDBC `Connection` with `autoCommit=false`) is bound to the **current thread** via
`TransactionSynchronizationManager`. That is why a transaction does not follow you into `@Async` methods or new threads.

## Propagation levels

| Propagation | Existing tx present | No tx present |
|---|---|---|
| `REQUIRED` (default) | join it | begin new |
| `REQUIRES_NEW` | **suspend** it, begin independent tx | begin new |
| `NESTED` | savepoint inside it (JDBC only) | begin new |
| `SUPPORTS` | join | run without |
| `NOT_SUPPORTED` | suspend, run without | run without |
| `MANDATORY` | join | throw `IllegalTransactionStateException` |
| `NEVER` | throw | run without |

A runnable model of a thread-bound transaction manager:

```java run
import java.util.*;

public class Main {
    enum Propagation { REQUIRED, REQUIRES_NEW, MANDATORY, NEVER }

    static final class Tx { final int id; boolean rollbackOnly; Tx(int id) { this.id = id; } }
    static final Deque<Tx> suspended = new ArrayDeque<>();
    static Tx current; static int seq;

    interface Body { void run() throws Exception; }

    static void tx(String name, Propagation p, Body body) throws Exception {
        boolean began = false; Tx outer = null;
        switch (p) {
            case REQUIRED -> { if (current == null) { current = new Tx(++seq); began = true; } }
            case REQUIRES_NEW -> { outer = current; if (outer != null) suspended.push(outer); current = new Tx(++seq); began = true; }
            case MANDATORY -> { if (current == null) throw new IllegalStateException("No existing transaction found for MANDATORY"); }
            case NEVER -> { if (current != null) throw new IllegalStateException("Existing transaction found for NEVER"); }
        }
        Tx mine = current;
        System.out.println(name + (began ? " begins" : " joins") + (mine == null ? " (no tx)" : " tx" + mine.id));
        try {
            body.run();
            if (began) System.out.println("  tx" + mine.id + (mine.rollbackOnly ? " ROLLBACK (was marked rollback-only)" : " COMMIT"));
        } catch (RuntimeException e) {
            if (began) System.out.println("  tx" + mine.id + " ROLLBACK because " + e.getMessage());
            else if (mine != null) { mine.rollbackOnly = true; System.out.println("  " + name + " marks tx" + mine.id + " rollback-only"); }
            throw e;
        } finally {
            if (began) current = (p == Propagation.REQUIRES_NEW && outer != null) ? suspended.pop() : null;
        }
    }

    public static void main(String[] args) throws Exception {
        tx("placeOrder", Propagation.REQUIRED, () -> {
            tx("saveOrder", Propagation.REQUIRED, () -> {});
            tx("auditLog", Propagation.REQUIRES_NEW, () -> {});
        });
        System.out.println("---");
        tx("placeOrder", Propagation.REQUIRED, () -> {
            tx("auditLog", Propagation.REQUIRES_NEW, () -> {});
            try { tx("charge", Propagation.REQUIRES_NEW, () -> { throw new RuntimeException("card declined"); }); }
            catch (RuntimeException e) { System.out.println("  placeOrder caught: " + e.getMessage()); }
        });
        System.out.println("---");
        try { tx("internalOnly", Propagation.MANDATORY, () -> {}); }
        catch (IllegalStateException e) { System.out.println(e.getMessage()); }
    }
}
```

Note in the second run: `charge` rolled back **its own** transaction, the outer one carried on and committed.

## The rollback-only trap

If the inner call is `REQUIRED` (joined) and throws, the inner interceptor cannot roll back a transaction it did not start,
so it **marks it rollback-only**. If the outer method catches the exception and returns normally, the outer commit attempt
discovers the flag and throws:

```
org.springframework.transaction.UnexpectedRollbackException:
  Transaction silently rolled back because it has been marked as rollback-only
```

Fixes: let the exception propagate, use `REQUIRES_NEW` (independent work like audit logs), or `NESTED` (savepoint) when you
really want "try this part, keep the rest".

## Exercise: catch a joined failure

Using the same model, run `placeOrder` (REQUIRED) that calls `charge` (REQUIRED) which throws, catching the exception in
`placeOrder`. Make the outer commit detect the rollback-only flag. Fill in the `TODO` in `tx`.

```java exercise id=rollback-only
import java.util.*;

public class Main {
    static final class Tx { final int id; boolean rollbackOnly; Tx(int id) { this.id = id; } }
    static Tx current; static int seq;

    interface Body { void run(); }

    static void required(String name, Body body) {
        boolean began = current == null;
        if (began) current = new Tx(++seq);
        Tx mine = current;
        System.out.println(name + (began ? " begins" : " joins") + " tx" + mine.id);
        try {
            body.run();
            if (began) System.out.println("tx" + mine.id + " COMMIT");
            // TODO: if began and mine.rollbackOnly, print "UnexpectedRollbackException: tx<id> marked rollback-only" instead of COMMIT
        } catch (RuntimeException e) {
            if (began) System.out.println("tx" + mine.id + " ROLLBACK");
            else { mine.rollbackOnly = true; System.out.println(name + " marks rollback-only"); }
            throw e;
        } finally {
            if (began) current = null;
        }
    }

    public static void main(String[] args) {
        required("placeOrder", () -> {
            try { required("charge", () -> { throw new RuntimeException("declined"); }); }
            catch (RuntimeException e) { System.out.println("placeOrder swallowed: " + e.getMessage()); }
        });
    }
}
```

```text expect id=rollback-only
placeOrder begins tx1
charge joins tx1
charge marks rollback-only
placeOrder swallowed: declined
UnexpectedRollbackException: tx1 marked rollback-only
```

```java solution id=rollback-only
import java.util.*;

public class Main {
    static final class Tx { final int id; boolean rollbackOnly; Tx(int id) { this.id = id; } }
    static Tx current; static int seq;

    interface Body { void run(); }

    static void required(String name, Body body) {
        boolean began = current == null;
        if (began) current = new Tx(++seq);
        Tx mine = current;
        System.out.println(name + (began ? " begins" : " joins") + " tx" + mine.id);
        try {
            body.run();
            if (began) {
                if (mine.rollbackOnly) System.out.println("UnexpectedRollbackException: tx" + mine.id + " marked rollback-only");
                else System.out.println("tx" + mine.id + " COMMIT");
            }
        } catch (RuntimeException e) {
            if (began) System.out.println("tx" + mine.id + " ROLLBACK");
            else { mine.rollbackOnly = true; System.out.println(name + " marks rollback-only"); }
            throw e;
        } finally {
            if (began) current = null;
        }
    }

    public static void main(String[] args) {
        required("placeOrder", () -> {
            try { required("charge", () -> { throw new RuntimeException("declined"); }); }
            catch (RuntimeException e) { System.out.println("placeOrder swallowed: " + e.getMessage()); }
        });
    }
}
```

## Interview check

**Q: Default propagation, and what it means?**
> `REQUIRED`: join the caller's transaction if there is one, otherwise start one. Inner and outer are one physical transaction.

**Q: When would you use `REQUIRES_NEW`?**
> For work that must commit regardless of the caller's outcome — audit logs, outbox/attempt records, sequence allocation.
> It suspends the outer transaction and takes a **second connection** from the pool, so heavy use can exhaust the pool (deadlock under load).

**Q: What causes `UnexpectedRollbackException`?**
> An inner `REQUIRED` method threw a rollback-triggering exception, marking the shared transaction rollback-only, and an outer
> method caught it and tried to commit.

**Q: `NESTED` vs `REQUIRES_NEW`?**
> `NESTED` uses a JDBC savepoint in the **same** transaction: inner rollback undoes only its part, but an outer rollback undoes everything.
> `REQUIRES_NEW` is fully independent. `NESTED` is not supported by `JpaTransactionManager` with Hibernate by default.

**Q: Does a transaction propagate to an `@Async` method?**
> No. Transaction state is thread-bound; the async method runs on another thread with its own (or no) transaction.
