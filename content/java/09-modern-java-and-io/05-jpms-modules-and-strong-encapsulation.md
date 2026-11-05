---
title: JPMS modules and strong encapsulation
description: module-info.java, requires/exports/opens, automatic and unnamed modules, strong encapsulation since Java 17 and --add-opens for reflection frameworks.
minutes: 11
objectives:
  - Write a module-info.java with requires, exports, opens and uses/provides
  - Explain exports vs opens and why frameworks need opens
  - Diagnose InaccessibleObjectException and fix it properly or with --add-opens
  - Describe unnamed and automatic modules for gradual migration
---

## Explain it like I'm 10

The Java module system lets a library say clearly what it needs and what it shares. Before modules, every public class in every jar was usable by anyone, and missing pieces only showed up while the program ran.

Think of a block of flats. Each flat (a module) has a door sign listing the flats it visits (requires) and the rooms guests may enter (exports). Some rooms are opened only to inspectors, who may look in every drawer, even private ones (opens). Frameworks like Jackson and Hibernate are those inspectors.

Since Java 17, Java's own flats are firmly locked. Old tools that wandered into private rooms are now turned away with an error. The real fix is updating the tool; a command-line flag can open the room as a stopgap.

Example: an exported but not opened package can be used normally, but only its public parts inspected. An opened but not exported package can only be inspected at runtime.

Most apps still run as one big "unnamed" flat on the classpath.

Words to know:
- **Module**: named packages with declared needs and exports.
- **module-info.java**: the file describing a module.
- **requires / exports**: needs another module / shares packages.
- **opens**: allows deep reflection, including private members.
- **Strong encapsulation**: blocking access to anything not exported or opened.
- **--add-opens**: a flag that opens a package anyway.

## Why modules

Before Java 9 the classpath was a flat list: any public class was usable by anyone, duplicates
silently shadowed each other, and missing jars surfaced as `NoClassDefFoundError` at runtime. The
Java Platform Module System (JPMS, Java 9) adds **reliable configuration** (dependencies checked at
startup) and **strong encapsulation** (only exported packages are accessible). It also enables
`jlink` to build a trimmed runtime image.

```java
// src/com.acme.orders/module-info.java
module com.acme.orders {
    requires java.sql;                      // readability
    requires transitive com.acme.money;     // callers of orders also read money
    requires static lombok;                 // compile-time only

    exports com.acme.orders.api;            // public types usable at compile AND run time
    exports com.acme.orders.spi to com.acme.billing;   // qualified export

    opens com.acme.orders.model to com.fasterxml.jackson.databind, org.hibernate.orm.core;
                                            // deep reflection (private fields) at RUN time only

    uses com.acme.orders.spi.PriceRule;     // ServiceLoader consumer
    provides com.acme.orders.spi.PriceRule with com.acme.orders.internal.DefaultRule;
}
```

| Directive | Compile-time access | Runtime reflective access to private members |
|---|---|---|
| (nothing) | no | no |
| `exports p` | public types | public members only |
| `opens p` | no | yes, all members (`setAccessible(true)`) |
| `open module m {}` | per exports | every package open |

## Strong encapsulation and `--add-opens`

Since **Java 16** (JEP 396) JDK internals are strongly encapsulated by default, and in **Java 17**
(JEP 403) the `--illegal-access` escape hatch stopped working (the flag is ignored with a warning). Old libraries that reflect into the JDK
then fail:

```text
java.lang.reflect.InaccessibleObjectException: Unable to make field private final byte[]
java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @1b6d3586
```

Fixes in order of preference: upgrade the library; use a public API; and only then open the package
on the command line (or in the jar manifest `Add-Opens:`):

```text
java --add-opens java.base/java.lang=ALL-UNNAMED -jar app.jar
java --add-exports java.base/sun.nio.ch=ALL-UNNAMED ...     # compile/run access to non-exported public types
```

## Migration modes

- **Unnamed module**: everything on the classpath. It reads every module and exports everything, so
  most Spring Boot apps still run this way.
- **Automatic module**: a plain jar on the **module path**. Its name comes from
  `Automatic-Module-Name` in the manifest or the jar filename; it exports and opens all packages and
  reads all modules. Libraries should set `Automatic-Module-Name` to reserve a stable name.
- **Split packages** (same package in two modules) are illegal on the module path, a common blocker.

The runnable cell inspects the module system at runtime (your class is in the unnamed module).

```java run
import java.lang.reflect.*;

public class ModuleIntrospect {
    public static void main(String[] args) throws Exception {
        Module mine = ModuleIntrospect.class.getModule();
        Module base = String.class.getModule();
        System.out.println("my module named? " + mine.isNamed());
        System.out.println("String is in " + base.getName());
        System.out.println("java.base exports java.lang: " + base.isExported("java.lang"));
        System.out.println("java.base opens java.lang to me: " + base.isOpen("java.lang", mine));
        System.out.println("java.base exports jdk.internal.misc: " + base.isExported("jdk.internal.misc"));

        Field value = String.class.getDeclaredField("value");
        try {
            value.setAccessible(true);
            System.out.println("opened (running with --add-opens)");
        } catch (InaccessibleObjectException e) {
            System.out.println("setAccessible on String.value -> InaccessibleObjectException");
        }
    }
}
```

```java exercise id=module-access
import java.util.*;

public class ModuleAccess {
    // A tiny model of a module descriptor.
    record Mod(String name, Set<String> exports, Set<String> opens) {}

    // Return one of: "compile+reflect-private", "compile+reflect-public", "reflect-private-only", "none"
    static String access(Mod m, String pkg) {
        // TODO: exported AND open -> "compile+reflect-private"; exported only -> "compile+reflect-public";
        //       open only -> "reflect-private-only"; neither -> "none"
        return "none";
    }

    public static void main(String[] args) {
        Mod orders = new Mod("com.acme.orders",
            Set.of("com.acme.orders.api"),
            Set.of("com.acme.orders.model"));
        for (String p : List.of("com.acme.orders.api", "com.acme.orders.model", "com.acme.orders.internal")) {
            System.out.println(p + " -> " + access(orders, p));
        }
        Mod open = new Mod("legacy", Set.of("legacy.api"), Set.of("legacy.api", "legacy.impl"));
        System.out.println("legacy.api -> " + access(open, "legacy.api"));
    }
}
```

```text expect id=module-access
com.acme.orders.api -> compile+reflect-public
com.acme.orders.model -> reflect-private-only
com.acme.orders.internal -> none
legacy.api -> compile+reflect-private
```

```java solution id=module-access
import java.util.*;

public class ModuleAccess {
    record Mod(String name, Set<String> exports, Set<String> opens) {}

    static String access(Mod m, String pkg) {
        boolean ex = m.exports().contains(pkg), op = m.opens().contains(pkg);
        if (ex && op) return "compile+reflect-private";
        if (ex) return "compile+reflect-public";
        if (op) return "reflect-private-only";
        return "none";
    }

    public static void main(String[] args) {
        Mod orders = new Mod("com.acme.orders",
            Set.of("com.acme.orders.api"),
            Set.of("com.acme.orders.model"));
        for (String p : List.of("com.acme.orders.api", "com.acme.orders.model", "com.acme.orders.internal")) {
            System.out.println(p + " -> " + access(orders, p));
        }
        Mod open = new Mod("legacy", Set.of("legacy.api"), Set.of("legacy.api", "legacy.impl"));
        System.out.println("legacy.api -> " + access(open, "legacy.api"));
    }
}
```

## Interview check

- **exports vs opens?**
  > `exports` grants compile-time and runtime access to public types of a package. `opens` grants runtime deep reflection (including private members) but no compile-time access. Frameworks like Jackson and Hibernate need `opens` on model packages.
- **What changed in Java 16/17 for reflection into the JDK?**
  > JDK internals became strongly encapsulated by default (16) and `--illegal-access` became a no-op (17), so reflective access throws `InaccessibleObjectException` unless the package is opened with `--add-opens`.
- **What is an automatic module?**
  > A non-modular jar placed on the module path; it gets a name from `Automatic-Module-Name` or the filename, exports/opens everything and reads all modules, easing bottom-up migration.
- **Is `--add-opens` a fix?**
  > It is a workaround that keeps the app running; the real fix is upgrading the library or using supported APIs, because the internals can change in any release.
- **What does `requires transitive` do?**
  > It makes modules that read yours also read the dependency, used when the dependency's types appear in your exported API.
