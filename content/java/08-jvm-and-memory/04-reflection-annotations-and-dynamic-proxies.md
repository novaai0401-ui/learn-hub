---
title: Reflection, annotations and dynamic proxies
description: Inspecting and invoking members at runtime, writing custom annotations with retention and targets, processing them via reflection, and building JDK dynamic proxies.
minutes: 15
objectives:
  - Read classes, fields and methods reflectively and invoke them
  - Define a custom annotation and choose the right @Retention and @Target
  - Write a runtime annotation processor (a mini validator)
  - Build a logging proxy with java.lang.reflect.Proxy and explain how Spring AOP uses it
---

## Explain it like I'm 10

Reflection lets a program look at itself while it runs: list a class's fields, read private values, call methods by name. Annotations are labels stuck on code that tools can read. Dynamic proxies are stand-in objects that catch every call and can do extra work before passing it on.

Reflection is an X-ray of a toy: you see every part, even hidden ones, and can press buttons from inside. Powerful, but slower, and it skips safety checks.

Annotations are sticky notes like "must not be blank" on a name box. Some notes are thrown away after compiling; others stay so code can read them while running.

A proxy is a receptionist in front of a manager: every visitor talks to the receptionist, who logs the visit, passes the message on, and logs the answer. Spring uses this to add things like transactions around your methods.

Example: a validator reads the notes on a sign-up form and reports that a 16-year-old fails the "at least 18" rule.

Where the picture stops working: if the manager calls one of their own methods directly, the receptionist never sees it, so that method's note is skipped.

Words to know:
- **Reflection**: inspecting and using classes at runtime.
- **Annotation**: a label such as @NotBlank attached to code.
- **Retention**: how long an annotation is kept.
- **Dynamic proxy**: a runtime-made object intercepting calls to an interface.
- **InvocationHandler**: the code run for each intercepted call.

## Reflection in one page

`Class<?>` is the entry point: `obj.getClass()`, `Foo.class`, or `Class.forName("com.acme.Foo")`.

| API | Returns |
|---|---|
| `getDeclaredFields()` / `getDeclaredMethods()` | members declared **in this class**, any visibility, no inherited |
| `getFields()` / `getMethods()` | **public** members including inherited |
| `getDeclaredConstructor(...).newInstance(...)` | create an instance |
| `field.setAccessible(true)` | bypass `private` (blocked across JPMS modules unless the package is `opens`) |
| `method.invoke(target, args)` | call; exceptions are wrapped in `InvocationTargetException` |

Declared-member order is **not specified**, so sort by name when output matters.

```java run
import java.lang.reflect.*;
import java.util.*;

class Account {
    private String owner = "ana";
    private long balance = 100;
    public long getBalance() { return balance; }
    private void audit(String msg) { System.out.println("audit: " + msg); }
}

public class ReflectionDemo {
    public static void main(String[] args) throws Exception {
        Class<?> c = Account.class;
        Object acct = c.getDeclaredConstructor().newInstance();

        Field[] fields = c.getDeclaredFields();
        Arrays.sort(fields, Comparator.comparing(Field::getName));
        for (Field f : fields) {
            f.setAccessible(true);
            System.out.println(Modifier.toString(f.getModifiers()) + " " + f.getType().getSimpleName()
                + " " + f.getName() + " = " + f.get(acct));
        }

        Field bal = c.getDeclaredField("balance");
        bal.setAccessible(true);
        bal.setLong(acct, 500);                                // private write
        System.out.println("getBalance() = " + c.getMethod("getBalance").invoke(acct));

        Method audit = c.getDeclaredMethod("audit", String.class);
        audit.setAccessible(true);
        audit.invoke(acct, "reflective call");

        try {
            c.getMethod("audit", String.class);               // getMethod sees only public
        } catch (NoSuchMethodException e) {
            System.out.println("getMethod cannot see private audit");
        }
    }
}
```

**Costs:** reflective calls skip compile-time checks, are slower before JIT inflation (modern JDKs
implement `Method.invoke` with method handles, JEP 416), break encapsulation, and need `opens` under
JPMS. Frameworks cache `Method` objects or generate bytecode/`MethodHandle`s for hot paths.

## Custom annotations

```java
@Retention(RetentionPolicy.RUNTIME)     // SOURCE: compiler only (@Override); CLASS: in bytecode, not reflective (default)
@Target({ElementType.FIELD})            // where it may appear
@interface NotBlank { String message() default "must not be blank"; }
```

| Retention | Visible to | Example |
|---|---|---|
| `SOURCE` | compiler / annotation processors (APT) | `@Override`, Lombok |
| `CLASS` (default) | bytecode tools, not reflection | some bytecode instrumenters |
| `RUNTIME` | `getAnnotation()` at runtime | `@Autowired`, `@Entity`, `@Test` |

Annotation members are limited to primitives, `String`, `Class`, enums, other annotations and
arrays of those. `@Inherited` makes **class** annotations inherit to subclasses (not methods).
Compile-time processors (`javax.annotation.processing.Processor`, used by MapStruct, Dagger) generate
code instead of reflecting at runtime.

```java exercise id=mini-validator
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
@interface NotBlank { String message() default "must not be blank"; }

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
@interface Min { int value(); }

class SignUp {
    @NotBlank String username;
    @NotBlank(message = "email required") String email;
    @Min(18) int age;
    SignUp(String u, String e, int a) { username = u; email = e; age = a; }
}

public class MiniValidator {
    // Return "field: message" errors, sorted by field name.
    // @NotBlank -> error if null or blank, using message()
    // @Min(n)   -> error "must be >= n" if the int field is below n
    static List<String> validate(Object o) throws IllegalAccessException {
        List<String> errors = new ArrayList<>();
        Field[] fields = o.getClass().getDeclaredFields();
        Arrays.sort(fields, Comparator.comparing(Field::getName));
        for (Field f : fields) {
            f.setAccessible(true);
            // TODO: read annotations with f.getAnnotation(...) and add errors
        }
        return errors;
    }

    public static void main(String[] args) throws Exception {
        System.out.println(validate(new SignUp("ana", "a@x.io", 30)));
        System.out.println(validate(new SignUp(" ", null, 16)));
    }
}
```

```text expect id=mini-validator
[]
[age: must be >= 18, email: email required, username: must not be blank]
```

```java solution id=mini-validator
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
@interface NotBlank { String message() default "must not be blank"; }

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
@interface Min { int value(); }

class SignUp {
    @NotBlank String username;
    @NotBlank(message = "email required") String email;
    @Min(18) int age;
    SignUp(String u, String e, int a) { username = u; email = e; age = a; }
}

public class MiniValidator {
    static List<String> validate(Object o) throws IllegalAccessException {
        List<String> errors = new ArrayList<>();
        Field[] fields = o.getClass().getDeclaredFields();
        Arrays.sort(fields, Comparator.comparing(Field::getName));
        for (Field f : fields) {
            f.setAccessible(true);
            NotBlank nb = f.getAnnotation(NotBlank.class);
            if (nb != null) {
                Object v = f.get(o);
                if (v == null || v.toString().isBlank()) errors.add(f.getName() + ": " + nb.message());
            }
            Min min = f.getAnnotation(Min.class);
            if (min != null && f.getInt(o) < min.value()) {
                errors.add(f.getName() + ": must be >= " + min.value());
            }
        }
        return errors;
    }

    public static void main(String[] args) throws Exception {
        System.out.println(validate(new SignUp("ana", "a@x.io", 30)));
        System.out.println(validate(new SignUp(" ", null, 16)));
    }
}
```

## Dynamic proxies

`Proxy.newProxyInstance(loader, interfaces, handler)` generates a class at runtime implementing the
given **interfaces**; every call goes to `InvocationHandler.invoke(proxy, method, args)`. This is how
Spring AOP wraps interface-based beans for `@Transactional`, `@Cacheable` and retries. For classes
without interfaces Spring uses CGLIB/ByteBuddy **subclassing** (so `final` methods cannot be advised).

Classic gotcha: **self-invocation** (`this.other()` inside the bean) bypasses the proxy, so the
annotation on `other()` has no effect.

```java exercise id=logging-proxy
import java.lang.reflect.*;
import java.util.*;

interface Calculator {
    int add(int a, int b);
    int divide(int a, int b);
}

class RealCalculator implements Calculator {
    public int add(int a, int b) { return a + b; }
    public int divide(int a, int b) { return a / b; }
}

public class LoggingProxy {
    @SuppressWarnings("unchecked")
    static <T> T logging(T target, Class<T> iface) {
        InvocationHandler h = (proxy, method, args) -> {
            // TODO: print "-> name[args]" before, "<- result" after,
            // and on failure print "!! ExceptionSimpleName" and rethrow the ORIGINAL cause
            return method.invoke(target, args);
        };
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, h);
    }

    public static void main(String[] args) {
        Calculator c = logging(new RealCalculator(), Calculator.class);
        System.out.println("sum " + c.add(2, 3));
        try {
            c.divide(1, 0);
        } catch (ArithmeticException e) {
            System.out.println("caller saw ArithmeticException");
        }
        System.out.println("is proxy? " + Proxy.isProxyClass(c.getClass()));
    }
}
```

```text expect id=logging-proxy
-> add[2, 3]
<- 5
sum 5
-> divide[1, 0]
!! ArithmeticException
caller saw ArithmeticException
is proxy? true
```

```java solution id=logging-proxy
import java.lang.reflect.*;
import java.util.*;

interface Calculator {
    int add(int a, int b);
    int divide(int a, int b);
}

class RealCalculator implements Calculator {
    public int add(int a, int b) { return a + b; }
    public int divide(int a, int b) { return a / b; }
}

public class LoggingProxy {
    @SuppressWarnings("unchecked")
    static <T> T logging(T target, Class<T> iface) {
        InvocationHandler h = (proxy, method, args) -> {
            System.out.println("-> " + method.getName() + Arrays.toString(args));
            try {
                Object result = method.invoke(target, args);
                System.out.println("<- " + result);
                return result;
            } catch (InvocationTargetException e) {
                System.out.println("!! " + e.getCause().getClass().getSimpleName());
                throw e.getCause();
            }
        };
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, h);
    }

    public static void main(String[] args) {
        Calculator c = logging(new RealCalculator(), Calculator.class);
        System.out.println("sum " + c.add(2, 3));
        try {
            c.divide(1, 0);
        } catch (ArithmeticException e) {
            System.out.println("caller saw ArithmeticException");
        }
        System.out.println("is proxy? " + Proxy.isProxyClass(c.getClass()));
    }
}
```

> Why unwrap? `method.invoke` wraps the target's exception in `InvocationTargetException`. If the
> handler throws that checked exception from an interface method that does not declare it, the caller
> gets an `UndeclaredThrowableException` instead of the real `ArithmeticException`.

## Interview check

- **`getDeclaredMethods()` vs `getMethods()`?**
  > Declared: all visibilities, only this class. `getMethods`: public only, including inherited from superclasses and interfaces.
- **What do the three retention policies mean?**
  > SOURCE is discarded by the compiler, CLASS is kept in the class file but invisible to reflection (the default), RUNTIME is readable via `getAnnotation` at runtime. Runtime frameworks need RUNTIME.
- **How does a JDK dynamic proxy work and what are its limits?**
  > It generates a class implementing given interfaces and routes every call to an `InvocationHandler`. It can only proxy interfaces; class-based proxies need CGLIB/ByteBuddy subclassing, which cannot intercept final or private methods.
- **Why does `@Transactional` sometimes not work?**
  > Calls from inside the same bean (`this.method()`) skip the proxy; also private/final methods are not intercepted by subclass proxies, and checked exceptions do not trigger rollback by default.
- **Downsides of reflection?**
  > Lost compile-time safety, slower cold calls, broken encapsulation, and strong encapsulation under JPMS requires `opens`/`--add-opens`. Cache reflective lookups or use MethodHandles/codegen.
