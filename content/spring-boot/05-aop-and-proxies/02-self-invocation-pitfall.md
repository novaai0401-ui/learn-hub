---
title: The self-invocation pitfall
description: Why calling a @Transactional (or @Cacheable, @Async) method from another method of the same bean silently skips the advice, demonstrated with a dynamic proxy, and the four ways to fix it.
minutes: 12
objectives:
  - Demonstrate that this.method() bypasses the proxy
  - Fix self-invocation by splitting beans, self-injection or programmatic transactions
  - Recognise the symptom in production code reviews
---

## Explain it like I'm 10

The extra behaviour Spring adds, like transactions or caching, lives in the proxy that wraps your object. If one method in your class calls another method of the same class, the call never goes through the proxy, so the extra behaviour silently does not happen.

Think of a celebrity's assistant who screens every call. Outsiders always go through the assistant. But if the celebrity talks to themselves in the mirror, the assistant never hears it, so no diary entry is made.

Tiny example: methodA() calls this.methodB(), and methodB is @Transactional. Calling methodA from outside goes through the proxy, but methodB runs with no transaction. The fix is to move methodB to another bean, so the call goes through that bean's proxy.

**Words to know**
- **Self-invocation**: an object calling its own method through this.
- **Advice**: the extra code a proxy runs around a method.
- **@Transactional / @Cacheable / @Async**: annotations that rely on the proxy.
- **this**: a reference to the object itself, not the proxy.
- **Refactor**: change code's structure without changing what it does.
- **Self-injection**: injecting the bean's own proxy into itself, a workaround.

## The bug

```java
@Service
public class ReportService {
    public void generateAll(List<Long> ids) {
        for (Long id : ids) generateOne(id);       // this.generateOne(...)  -> NO transaction!
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void generateOne(Long id) { ... }
}
```

The controller holds the **proxy**; `generateAll` runs on the proxy, the proxy delegates to the **target**, and inside the target
`this` is the target, not the proxy. The interceptor chain is never consulted for `generateOne`.

## See it happen

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Transactional {}

interface ReportService {
    void generateAll();
    @Transactional void generateOne(int id);
}

class ReportServiceImpl implements ReportService {
    ReportService self;                       // used by the fix below
    boolean useSelf;
    public void generateAll() {
        for (int id = 1; id <= 2; id++) {
            if (useSelf) self.generateOne(id); else this.generateOne(id);
        }
    }
    public void generateOne(int id) { System.out.println("    generating report " + id); }
}

public class Main {
    static ReportService txProxy(ReportService target) {
        InvocationHandler h = (p, m, a) -> {
            boolean tx = ReportService.class.getMethod(m.getName(), m.getParameterTypes()).isAnnotationPresent(Transactional.class);
            if (tx) System.out.println("  BEGIN tx for " + m.getName());
            Object r = m.invoke(target, a);
            if (tx) System.out.println("  COMMIT tx for " + m.getName());
            return r;
        };
        return (ReportService) Proxy.newProxyInstance(ReportService.class.getClassLoader(), new Class<?>[]{ReportService.class}, h);
    }

    public static void main(String[] args) {
        ReportServiceImpl target = new ReportServiceImpl();
        ReportService bean = txProxy(target);

        System.out.println("external call to generateOne:");
        bean.generateOne(99);

        System.out.println("generateAll with this.generateOne:");
        bean.generateAll();

        System.out.println("generateAll with self (proxy) reference:");
        target.self = bean; target.useSelf = true;
        bean.generateAll();
    }
}
```

The middle block shows **no** BEGIN/COMMIT: the advice was skipped silently. No error, no warning.

## Fixes, best first

1. **Move the method to another bean** (`ReportWorker.generateOne`). Clean, testable, obvious. This is the answer interviewers want.
2. **Programmatic transactions** with `TransactionTemplate` when you need per-item transactions in a loop:
   ```java
   for (Long id : ids) txTemplate.executeWithoutResult(s -> generateOne(id));
   ```
3. **Self-injection**: `@Autowired @Lazy ReportService self;` and call `self.generateOne(id)`. Works but couples the bean to its own proxy.
4. `AopContext.currentProxy()` with `@EnableAspectJAutoProxy(exposeProxy = true)`, or AspectJ **load/compile-time weaving**
   (weaves advice into the bytecode, so `this` calls are advised). Rarely worth it.

The same pitfall applies to **every proxy-based feature**: `@Cacheable`, `@CacheEvict`, `@Async`, `@Retryable`, `@PreAuthorize`, `@Validated`.

## Exercise: count the transactions

`checkout` calls `reserve` and `charge`, both `@Transactional`. With the self-invocation bug, only external calls are advised.
Fill in `TODO` so `checkout` calls through `self` and the program prints three transactions.

```java exercise id=self-invocation-fix
import java.lang.annotation.*;
import java.lang.reflect.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Transactional {}

interface Shop {
    void checkout();
    @Transactional void reserve();
    @Transactional void charge();
}

class ShopImpl implements Shop {
    Shop self;
    public void checkout() {
        // TODO: call reserve() and charge() through `self` instead of `this`
        this.reserve();
        this.charge();
    }
    public void reserve() { }
    public void charge() { }
}

public class Main {
    static int txCount;

    public static void main(String[] args) {
        ShopImpl target = new ShopImpl();
        InvocationHandler h = (p, m, a) -> {
            if (Shop.class.getMethod(m.getName()).isAnnotationPresent(Transactional.class)) {
                txCount++;
                System.out.println("tx " + txCount + ": " + m.getName());
            }
            return m.invoke(target, a);
        };
        Shop bean = (Shop) Proxy.newProxyInstance(Shop.class.getClassLoader(), new Class<?>[]{Shop.class}, h);
        target.self = bean;
        bean.checkout();
        bean.reserve();
        System.out.println("total transactions: " + txCount);
    }
}
```

```text expect id=self-invocation-fix
tx 1: reserve
tx 2: charge
tx 3: reserve
total transactions: 3
```

```java solution id=self-invocation-fix
import java.lang.annotation.*;
import java.lang.reflect.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Transactional {}

interface Shop {
    void checkout();
    @Transactional void reserve();
    @Transactional void charge();
}

class ShopImpl implements Shop {
    Shop self;
    public void checkout() {
        self.reserve();
        self.charge();
    }
    public void reserve() { }
    public void charge() { }
}

public class Main {
    static int txCount;

    public static void main(String[] args) {
        ShopImpl target = new ShopImpl();
        InvocationHandler h = (p, m, a) -> {
            if (Shop.class.getMethod(m.getName()).isAnnotationPresent(Transactional.class)) {
                txCount++;
                System.out.println("tx " + txCount + ": " + m.getName());
            }
            return m.invoke(target, a);
        };
        Shop bean = (Shop) Proxy.newProxyInstance(Shop.class.getClassLoader(), new Class<?>[]{Shop.class}, h);
        target.self = bean;
        bean.checkout();
        bean.reserve();
        System.out.println("total transactions: " + txCount);
    }
}
```

> **Practice in the workbench:** in `BookService`, add a public non-transactional method that loops over authors and calls
> `applyDiscount` via `this`. Write a test that makes one discount fail and check which updates survived. Then move the loop to a
> new `@Service` and rerun — each call now gets its own transaction boundary.

## Interview check

**Q: Why does `@Transactional` not work when called from the same class?**
> Spring AOP is proxy-based. The internal call goes through `this` (the target), not the proxy, so the `TransactionInterceptor` never runs.

**Q: How do you fix it?**
> Extract the method into a separate bean (preferred), use `TransactionTemplate`, self-inject a `@Lazy` proxy reference, or use AspectJ weaving.

**Q: Would AspectJ compile-time weaving fix it?**
> Yes — the advice is woven into the method bytecode itself, so any call path, including `this.method()`, private and final methods, is advised.

**Q: Does the same apply to `@Async`?**
> Yes. A self-invoked `@Async` method runs synchronously on the caller's thread.
