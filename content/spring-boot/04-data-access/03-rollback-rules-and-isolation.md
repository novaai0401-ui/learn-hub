---
title: Rollback rules, isolation and read-only
description: Why checked exceptions commit by default, how rollbackFor/noRollbackFor are matched, what each isolation level prevents, and what readOnly and timeout really do.
minutes: 13
objectives:
  - Predict commit vs rollback for any exception type and rule set
  - Map isolation levels to the anomalies they prevent
  - Know the pitfalls of readOnly, timeout and optimistic locking with @Version
---

## Explain it like I'm 10

This lesson answers: which errors undo a transaction, how much one transaction sees of others running at the same time, and what readOnly and timeout really change.

Think of a cake sale. If you drop the cake (a sudden unexpected error), the sale is cancelled. But if you just run out of change (an expected, "checked" problem), Spring by default still keeps the sale, unless you have said otherwise. Isolation is how much you can see of other stalls' sales while they are still counting.

Tiny example: a method throws IllegalStateException, a runtime error, so it rolls back. It throws IOException, a checked error, so it commits, unless you write rollbackFor = IOException.class. At READ COMMITTED you never see another transaction's unsaved changes.

**Words to know**
- **Rollback**: undoing all changes in a transaction.
- **Runtime (unchecked) exception**: an error the compiler does not force you to handle; rolls back by default.
- **Checked exception**: an error you must declare; commits by default.
- **rollbackFor / noRollbackFor**: change which errors roll back.
- **Isolation level**: how strictly transactions are separated.
- **Dirty read / non-repeatable read / phantom**: seeing uncommitted data, a value changing, or new rows appearing.
- **readOnly / timeout**: hints that a transaction will not write, and a limit on how long it may run.

## Default rollback rule

Spring rolls back on **`RuntimeException` and `Error`** only. A checked exception **commits** the transaction (an EJB legacy:
checked exceptions were "business outcomes"). Override with:

```java
@Transactional(rollbackFor = InsufficientFundsException.class,   // checked, but must roll back
               noRollbackFor = NotificationFailedException.class) // runtime, but keep the data
public void transfer(...) throws InsufficientFundsException { ... }
```

When several rules match, the one whose exception class is **closest in the hierarchy** (fewest superclass hops) wins.
This is exactly what `RuleBasedTransactionAttribute` does:

```java run
import java.util.*;

class InsufficientFundsException extends Exception { }
class NotificationFailedException extends RuntimeException { }
class SmtpTimeoutException extends NotificationFailedException { }
class DataCorruptException extends SmtpTimeoutException { }

public class Main {
    record Rule(Class<?> type, boolean rollback) {}

    static int depth(Class<?> ex, Class<?> rule) {
        int d = 0;
        for (Class<?> c = ex; c != null; c = c.getSuperclass(), d++) if (c == rule) return d;
        return -1;
    }

    static boolean rollbackOn(Throwable ex, List<Rule> rules) {
        Rule winner = null; int best = Integer.MAX_VALUE;
        for (Rule r : rules) {
            int d = depth(ex.getClass(), r.type());
            if (d >= 0 && d < best) { best = d; winner = r; }
        }
        if (winner != null) return winner.rollback();
        return ex instanceof RuntimeException || ex instanceof Error;   // default
    }

    public static void main(String[] args) {
        List<Rule> none = List.of();
        List<Rule> rules = List.of(new Rule(InsufficientFundsException.class, true),
                new Rule(NotificationFailedException.class, false), new Rule(DataCorruptException.class, true));
        Throwable[] samples = { new IllegalStateException(), new InsufficientFundsException(),
                new SmtpTimeoutException(), new DataCorruptException() };
        for (Throwable t : samples)
            System.out.printf("%-28s default=%-8s withRules=%s%n", t.getClass().getSimpleName(),
                    rollbackOn(t, none) ? "ROLLBACK" : "COMMIT", rollbackOn(t, rules) ? "ROLLBACK" : "COMMIT");
    }
}
```

Two more traps:

* **Catching the exception inside the method** means the interceptor never sees it, so it commits. Either rethrow or call
  `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.
* `@Transactional` on a **private** method, or a method called from the same class, is ignored — the proxy is bypassed (module 5).

## Isolation levels

| Level | Dirty read | Non-repeatable read | Phantom read | Notes |
|---|---|---|---|---|
| `READ_UNCOMMITTED` | possible | possible | possible | Postgres treats it as READ_COMMITTED |
| `READ_COMMITTED` | prevented | possible | possible | Postgres / Oracle / SQL Server default |
| `REPEATABLE_READ` | prevented | prevented | possible (InnoDB: mostly prevented) | MySQL InnoDB default |
| `SERIALIZABLE` | prevented | prevented | prevented | retry on serialization failure |

`Isolation.DEFAULT` means "whatever the database's default is". Setting a level on a method that **joins** an existing transaction
has no effect — isolation applies only when the transaction starts.

Lost updates (two users read price 100, both write) are not solved by READ_COMMITTED. Use **optimistic locking**:

```java
@Entity class Book { @Id Long id; @Version long version; BigDecimal price; }
// UPDATE book SET price=?, version=version+1 WHERE id=? AND version=?   -> 0 rows => ObjectOptimisticLockingFailureException
```

or pessimistic `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT … FOR UPDATE`).

## readOnly and timeout

* `readOnly = true` is a **hint**: Hibernate sets `FlushMode.MANUAL` (no dirty checking, no flush), skips snapshot copies, and the JDBC
  driver may route to a replica. It does not stop a native `UPDATE` on every database.
* `timeout = 5` (seconds) is checked by Spring/JPA when statements execute; it is not a wall-clock kill of your Java code.

## Exercise: commit or rollback?

Implement `decide` for the default rules plus a single optional `rollbackFor` class (matching subclasses). Print the decision.

```java exercise id=rollback-decision
import java.io.IOException;
import java.io.FileNotFoundException;

public class Main {
    static String decide(Throwable ex, Class<? extends Throwable> rollbackFor) {
        // TODO: rollbackFor matches (isInstance) -> ROLLBACK
        //       otherwise RuntimeException or Error -> ROLLBACK, else COMMIT
        return "COMMIT";
    }

    public static void main(String[] args) {
        System.out.println(decide(new IllegalArgumentException(), null));
        System.out.println(decide(new IOException(), null));
        System.out.println(decide(new FileNotFoundException(), IOException.class));
        System.out.println(decide(new OutOfMemoryError(), null));
        System.out.println(decide(new Exception(), IOException.class));
    }
}
```

```text expect id=rollback-decision
ROLLBACK
COMMIT
ROLLBACK
ROLLBACK
COMMIT
```

```java solution id=rollback-decision
import java.io.IOException;
import java.io.FileNotFoundException;

public class Main {
    static String decide(Throwable ex, Class<? extends Throwable> rollbackFor) {
        if (rollbackFor != null && rollbackFor.isInstance(ex)) return "ROLLBACK";
        if (ex instanceof RuntimeException || ex instanceof Error) return "ROLLBACK";
        return "COMMIT";
    }

    public static void main(String[] args) {
        System.out.println(decide(new IllegalArgumentException(), null));
        System.out.println(decide(new IOException(), null));
        System.out.println(decide(new FileNotFoundException(), IOException.class));
        System.out.println(decide(new OutOfMemoryError(), null));
        System.out.println(decide(new Exception(), IOException.class));
    }
}
```

> **Practice in the workbench:** remove `@Disabled` from `Lab04_TransactionRollback`, implement the range check in
> `BookService.applyDiscount` (after the bulk update, as the lab says) and run `mvn -Dtest=Lab04* test`. Then change the exception
> to a checked one and watch the test fail — fix it with `rollbackFor`. Finally run `mvn -Dtest=Lab05* test` to see `@Version`
> raise `ObjectOptimisticLockingFailureException`.

## Interview check

**Q: Why did my transaction commit even though the method threw?**
> The exception was checked (default rule only rolls back on unchecked), or it was caught inside the method, or the method was
> not actually proxied (private, final, self-invoked).

**Q: Which wins: `rollbackFor = Exception.class` or `noRollbackFor = MyRuntimeException.class` for a `MyRuntimeException`?**
> The rule closest in the exception's class hierarchy: `noRollbackFor = MyRuntimeException.class` (depth 0) beats `Exception` (depth 2+).

**Q: Does `@Transactional(isolation = SERIALIZABLE)` work on an inner method?**
> Only if that method starts the transaction. Joining an existing one keeps its isolation (Spring can be told to validate this with
> `validateExistingTransaction`).

**Q: How do you prevent lost updates?**
> `@Version` optimistic locking (retry on conflict) for low contention; `PESSIMISTIC_WRITE` / `SELECT … FOR UPDATE` for hot rows; or an
> atomic `UPDATE … SET stock = stock - 1 WHERE stock > 0`.

**Q: What does `readOnly = true` buy you?**
> No flush or dirty checking in Hibernate, lower memory, possible replica routing and DB-side optimisations. It is a hint, not a security control.
