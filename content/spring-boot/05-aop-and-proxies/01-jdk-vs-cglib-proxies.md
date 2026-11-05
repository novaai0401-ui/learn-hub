---
title: JDK dynamic proxies vs CGLIB
description: How Spring wraps a bean in a proxy, the difference between interface-based JDK proxies and subclass-based CGLIB proxies, and what can and cannot be intercepted.
minutes: 12
objectives:
  - Build a JDK dynamic proxy with java.lang.reflect.Proxy and an InvocationHandler
  - Explain when Spring uses JDK proxies vs CGLIB and why Boot defaults to CGLIB
  - List what a proxy cannot intercept (final, private, static, self-calls)
---

## Explain it like I'm 10

Spring often does not hand you your object directly. It hands you a stand-in, called a proxy, that adds extra behaviour like starting a transaction, then passes the call to your real object.

Think of a celebrity with a personal assistant. You call the assistant, who checks the diary, then puts you through. You think you are talking to the celebrity, but every call goes through the assistant first.

Tiny example: you call orderService.place(). The proxy opens a transaction, calls the real place(), then commits. There are two ways to build it. A JDK proxy pretends to be the same interface. A CGLIB proxy is a generated subclass of your class, so it cannot override final or private methods, and those calls get no extra behaviour.

**Words to know**
- **Proxy**: an object that stands in for another and adds behaviour around calls.
- **AOP (aspect-oriented programming)**: adding shared behaviour, like logging, around many methods.
- **JDK dynamic proxy**: a proxy built from an interface.
- **CGLIB proxy**: a proxy built as a subclass of the class.
- **Interface**: a list of methods a class promises to provide.
- **Intercept**: catch a call so extra code can run before and after.
- **final**: a Java keyword that stops a method being overridden.

## The proxy is the bean

When a bean needs cross-cutting behaviour (`@Transactional`, `@Cacheable`, `@Async`, `@PreAuthorize`, an `@Aspect`), a
`BeanPostProcessor` (`AnnotationAwareAspectJAutoProxyCreator`) replaces it **after initialisation** with a proxy. Everyone who
injects the bean gets the proxy; the proxy holds the real object (the *target*) and a chain of interceptors (*advice*).

```
caller ──> proxy ──> [TransactionInterceptor] ──> [CacheInterceptor] ──> target.method()
```

## Two ways to build a proxy

| | JDK dynamic proxy | CGLIB (ByteBuddy-like subclass) |
|---|---|---|
| Mechanism | `java.lang.reflect.Proxy` implements the bean's **interfaces** | Generates a **subclass** of the bean class at runtime |
| Requires | at least one interface | non-final class, non-private constructor |
| Injectable as | the interface only | the class or its interfaces |
| Cannot intercept | methods not on the interface | `final`, `private`, `static` methods |
| Spring Boot default | used only if `spring.aop.proxy-target-class=false` | **default** (`proxyTargetClass = true` since Boot 2.0) |

Boot defaults to CGLIB because injecting by concrete class (`@Autowired OrderService`) would otherwise fail with
"bean is of type `jdk.proxy2.$Proxy42`".

The JDK version needs nothing but the standard library:

```java run
import java.lang.reflect.*;
import java.util.*;

interface OrderService {
    String place(String item);
    int count();
}

class DefaultOrderService implements OrderService {
    private int n;
    public String place(String item) { n++; return "order#" + n + " " + item; }
    public int count() { return n; }
}

public class Main {
    @SuppressWarnings("unchecked")
    static <T> T proxy(T target, Class<T> iface, List<String> log) {
        InvocationHandler h = (proxy, method, args) -> {
            log.add("before " + method.getName() + Arrays.toString(args == null ? new Object[0] : args));
            try {
                Object result = method.invoke(target, args);
                log.add("after  " + method.getName() + " -> " + result);
                return result;
            } catch (InvocationTargetException e) {
                throw e.getCause();          // unwrap, exactly as Spring does
            }
        };
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, h);
    }

    public static void main(String[] args) {
        List<String> log = new ArrayList<>();
        OrderService svc = proxy(new DefaultOrderService(), OrderService.class, log);
        svc.place("book");
        svc.place("pen");
        svc.count();
        log.forEach(System.out::println);
        System.out.println("is proxy: " + Proxy.isProxyClass(svc.getClass()));
        System.out.println("instanceof DefaultOrderService: " + (svc instanceof DefaultOrderService));
    }
}
```

The last line prints `false`: a JDK proxy is **not** the implementation class, which is why injecting `DefaultOrderService`
would fail without CGLIB.

## How CGLIB works (conceptually)

```java
// generated at runtime, roughly:
class OrderService$$SpringCGLIB$$0 extends OrderService {
    MethodInterceptor[] chain; OrderService target;
    @Override public String place(String item) { return invokeChain(chain, target, "place", item); }
    // final methods cannot be overridden -> called directly on the proxy instance, NOT the target!
}
```

Because the proxy is a subclass, a `final` method runs on the proxy object itself, whose fields are never initialised — a classic
`NullPointerException` source. Kotlin classes are final by default, hence the `kotlin-spring` (all-open) compiler plugin.

## Exercise: a timing interceptor that only applies to annotated methods

Write an `InvocationHandler` that logs `"[audited] <method>"` only for methods whose **interface** declaration carries
`@Audited`, and always delegates to the target.

```java exercise id=annotated-proxy
import java.lang.annotation.*;
import java.lang.reflect.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Audited {}

interface Account {
    @Audited void withdraw(int amount);
    int balance();
}

class SimpleAccount implements Account {
    private int balance = 100;
    public void withdraw(int amount) { balance -= amount; }
    public int balance() { return balance; }
}

public class Main {
    static Account wrap(Account target) {
        InvocationHandler h = (proxy, method, args) -> {
            // TODO: if method has @Audited, print "[audited] " + method.getName()
            return method.invoke(target, args);
        };
        return (Account) Proxy.newProxyInstance(Account.class.getClassLoader(), new Class<?>[]{Account.class}, h);
    }

    public static void main(String[] args) {
        Account a = wrap(new SimpleAccount());
        a.withdraw(30);
        a.withdraw(20);
        System.out.println("balance " + a.balance());
    }
}
```

```text expect id=annotated-proxy
[audited] withdraw
[audited] withdraw
balance 50
```

```java solution id=annotated-proxy
import java.lang.annotation.*;
import java.lang.reflect.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Audited {}

interface Account {
    @Audited void withdraw(int amount);
    int balance();
}

class SimpleAccount implements Account {
    private int balance = 100;
    public void withdraw(int amount) { balance -= amount; }
    public int balance() { return balance; }
}

public class Main {
    static Account wrap(Account target) {
        InvocationHandler h = (proxy, method, args) -> {
            if (method.isAnnotationPresent(Audited.class)) System.out.println("[audited] " + method.getName());
            return method.invoke(target, args);
        };
        return (Account) Proxy.newProxyInstance(Account.class.getClassLoader(), new Class<?>[]{Account.class}, h);
    }

    public static void main(String[] args) {
        Account a = wrap(new SimpleAccount());
        a.withdraw(30);
        a.withdraw(20);
        System.out.println("balance " + a.balance());
    }
}
```

## Interview check

**Q: JDK proxy or CGLIB — which does Spring Boot use?**
> CGLIB by default (`spring.aop.proxy-target-class=true`). Plain Spring Framework uses a JDK proxy when the bean implements an interface.

**Q: Why can't `@Transactional` work on a `final` or `private` method?**
> A CGLIB subclass cannot override them, and a JDK proxy only exposes interface methods, so the call never passes through the interceptor.

**Q: When is the proxy created?**
> In `postProcessAfterInitialization` of a `BeanPostProcessor`, after `@PostConstruct`. So calling a transactional method from
> `@PostConstruct` runs on the raw target without a transaction.

**Q: Why is `InvocationTargetException` unwrapped?**
> `Method.invoke` wraps whatever the target threw. Spring rethrows the cause so callers (and rollback rules) see the original exception type.
