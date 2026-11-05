---
title: Serialization and deserialization security
description: Serializable, serialVersionUID, transient, custom readObject, why Java serialization is discouraged, ObjectInputFilter, SecureRandom and TLS basics.
minutes: 15
objectives:
  - Round-trip an object through ObjectOutputStream and ObjectInputStream
  - Explain serialVersionUID, transient and what the constructor does (and does not do) on read
  - Defend deserialization with ObjectInputFilter and know safer alternatives
  - Choose SecureRandom over Random for security-sensitive values
---

## Explain it like I'm 10

Serialization turns an object into bytes so it can be saved or sent. Deserialization turns bytes back into an object. Java has a built-in way, but reading bytes from someone you do not trust is dangerous.

Think of flat-pack furniture. Serialization packs a chair into a box with instructions; deserialization builds a chair from a box. Java's built-in builder makes whatever the instructions name, and skips the safety check a normal new chair gets. A trickster can send instructions that combine parts already in your workshop into something harmful. So accept only boxes on an approved list, or use a simpler format like JSON.

Fields marked "transient", like a password, are left out of the box and come back empty. A version number on each box (serialVersionUID) checks that old boxes match the current design.

Also: normal Random is predictable, like dice someone has learned to read. Use SecureRandom for secret codes.

Example: user "ana" with password "s3cret" comes back as "ana" with no password.

Words to know:
- **Serialization / deserialization**: object to bytes / bytes to object.
- **Serializable**: a marker allowing a class to be serialized.
- **transient**: a field that is not saved.
- **serialVersionUID**: a version number for a serializable class.
- **Gadget chain**: existing classes misused together to run attacker code.
- **ObjectInputFilter**: an allow-list for deserialization.
- **SecureRandom**: an unpredictable random generator.

## How built-in serialization works

A class opts in by implementing the **marker interface** `java.io.Serializable`. `ObjectOutputStream`
writes the class descriptor (name + `serialVersionUID`) and every non-`static`, non-`transient`
field, recursively following references (the whole object graph, with shared references and cycles
preserved).

On read, `ObjectInputStream`:

1. Looks up the class by name and compares `serialVersionUID`; a mismatch throws `InvalidClassException`.
2. Allocates the object **without running its constructor**. Only the no-arg constructor of the
   first **non-serializable** superclass runs.
3. Restores fields; `transient` fields get default values (`null`, `0`, `false`).
4. Calls `readObject` / `readResolve` hooks if present.

```java run
import java.io.*;
import java.util.*;

class User implements Serializable {
    private static final long serialVersionUID = 1L;
    final String name;
    final List<String> roles;
    transient String password;          // never written
    transient int loginCount = 99;      // initializer does NOT run on read

    User(String name, List<String> roles, String password) {
        this.name = name; this.roles = roles; this.password = password;
        System.out.println("constructor ran for " + name);
    }
}

public class SerializationDemo {
    static byte[] write(Object o) throws IOException {
        var bytes = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(bytes)) { out.writeObject(o); }
        return bytes.toByteArray();
    }

    static Object read(byte[] data) throws IOException, ClassNotFoundException {
        try (var in = new ObjectInputStream(new ByteArrayInputStream(data))) { return in.readObject(); }
    }

    public static void main(String[] args) throws Exception {
        User u = new User("ana", new ArrayList<>(List.of("admin")), "s3cret");
        User copy = (User) read(write(u));
        System.out.println("name=" + copy.name + " roles=" + copy.roles);
        System.out.println("password=" + copy.password + " loginCount=" + copy.loginCount);
        System.out.println("same object? " + (u == copy) + ", same list? " + (u.roles == copy.roles));
    }
}
```

Note "constructor ran" prints **once**: deserialization bypasses constructors, so any invariant
checks in the constructor are bypassed too. That is the root of most serialization bugs.

## serialVersionUID

If you do not declare it, the JVM computes one from the class shape (fields, methods, interfaces).
Adding a harmless method changes it, so old bytes fail with `InvalidClassException: local class
incompatible`. **Always declare it explicitly** and bump it only when you intentionally break
compatibility. Compatible changes (adding a field) then just leave the new field at its default.

```text
java.io.InvalidClassException: com.acme.User; local class incompatible:
  stream classdesc serialVersionUID = 1, local class serialVersionUID = 2
```

## Custom hooks

| Hook | Use |
|---|---|
| `private void writeObject(ObjectOutputStream)` / `readObject(ObjectInputStream)` | custom format, **validate invariants on read**, re-derive transient fields |
| `Object writeReplace()` / `Object readResolve()` | serialization proxy pattern; keep singletons single |
| `Externalizable` | you write everything; needs a public no-arg constructor |

Enums serialize by name and records deserialize **through their canonical constructor**, so both
are much safer than ordinary classes.

```java exercise id=ser-validate
import java.io.*;

class Range implements Serializable {
    private static final long serialVersionUID = 1L;
    int lo, hi;
    Range(int lo, int hi) {
        if (lo > hi) throw new IllegalArgumentException("lo > hi");
        this.lo = lo; this.hi = hi;
    }

    // TODO: add private void readObject(ObjectInputStream in) that calls
    // in.defaultReadObject() and throws InvalidObjectException("lo > hi") if lo > hi
}

public class SerValidate {
    static byte[] write(Object o) throws IOException {
        var b = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(b)) { out.writeObject(o); }
        return b.toByteArray();
    }
    static Object read(byte[] d) throws Exception {
        try (var in = new ObjectInputStream(new ByteArrayInputStream(d))) { return in.readObject(); }
    }

    public static void main(String[] args) throws Exception {
        Range ok = new Range(1, 5);
        Range r = (Range) read(write(ok));
        System.out.println("ok " + r.lo + ".." + r.hi);

        ok.lo = 10;                       // simulate tampered bytes: invariant broken before writing
        try {
            Range bad = (Range) read(write(ok));
            System.out.println("accepted " + bad.lo + ".." + bad.hi);
        } catch (InvalidObjectException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```text expect id=ser-validate
ok 1..5
rejected: lo > hi
```

```java solution id=ser-validate
import java.io.*;

class Range implements Serializable {
    private static final long serialVersionUID = 1L;
    int lo, hi;
    Range(int lo, int hi) {
        if (lo > hi) throw new IllegalArgumentException("lo > hi");
        this.lo = lo; this.hi = hi;
    }

    private void readObject(ObjectInputStream in) throws IOException, ClassNotFoundException {
        in.defaultReadObject();
        if (lo > hi) throw new InvalidObjectException("lo > hi");
    }
}

public class SerValidate {
    static byte[] write(Object o) throws IOException {
        var b = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(b)) { out.writeObject(o); }
        return b.toByteArray();
    }
    static Object read(byte[] d) throws Exception {
        try (var in = new ObjectInputStream(new ByteArrayInputStream(d))) { return in.readObject(); }
    }

    public static void main(String[] args) throws Exception {
        Range ok = new Range(1, 5);
        Range r = (Range) read(write(ok));
        System.out.println("ok " + r.lo + ".." + r.hi);

        ok.lo = 10;
        try {
            Range bad = (Range) read(write(ok));
            System.out.println("accepted " + bad.lo + ".." + bad.hi);
        } catch (InvalidObjectException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

## Why it is discouraged: gadget chains

`readObject()` instantiates **whatever class the bytes name**, as long as it is on the classpath and
serializable, and runs its `readObject`/`readResolve`/`hashCode` (via `HashMap` keys) code. Attackers
chain such library classes ("gadgets", e.g. old Commons-Collections `InvokerTransformer`) into
remote code execution. Tools like ysoserial generate these payloads. The bug is in *your* code
calling `readObject` on untrusted input, not in the gadget library.

Defences, best first:

1. **Do not deserialize untrusted data with Java serialization.** Use JSON/Protobuf into explicit DTOs.
2. **ObjectInputFilter** (Java 9, JEP 290; context-specific factories in Java 17, JEP 415): an
   allow-list plus limits on depth, array length and total references.
3. Global filter via `-Djdk.serialFilter=com.acme.dto.*;java.base/*;!*`.

```java exercise id=ser-filter
import java.io.*;
import java.util.*;

record Order(String id, int qty) implements Serializable {}

class Evil implements Serializable {
    private static final long serialVersionUID = 1L;
}

public class FilterDemo {
    static byte[] write(Object o) throws IOException {
        var b = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(b)) { out.writeObject(o); }
        return b.toByteArray();
    }

    static Object safeRead(byte[] d) throws Exception {
        try (var in = new ObjectInputStream(new ByteArrayInputStream(d))) {
            // TODO: allow only Order and java.lang.* (String), reject everything else:
            // in.setObjectInputFilter(ObjectInputFilter.Config.createFilter("Order;java.lang.*;!*"));
            return in.readObject();
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("read " + safeRead(write(new Order("A1", 2))));
        try {
            safeRead(write(new Evil()));
            System.out.println("Evil accepted");
        } catch (InvalidClassException e) {
            System.out.println("Evil rejected");
        }
    }
}
```

```text expect id=ser-filter
read Order[id=A1, qty=2]
Evil rejected
```

```java solution id=ser-filter
import java.io.*;
import java.util.*;

record Order(String id, int qty) implements Serializable {}

class Evil implements Serializable {
    private static final long serialVersionUID = 1L;
}

public class FilterDemo {
    static byte[] write(Object o) throws IOException {
        var b = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(b)) { out.writeObject(o); }
        return b.toByteArray();
    }

    static Object safeRead(byte[] d) throws Exception {
        try (var in = new ObjectInputStream(new ByteArrayInputStream(d))) {
            in.setObjectInputFilter(ObjectInputFilter.Config.createFilter("Order;java.lang.*;!*"));
            return in.readObject();
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("read " + safeRead(write(new Order("A1", 2))));
        try {
            safeRead(write(new Evil()));
            System.out.println("Evil accepted");
        } catch (InvalidClassException e) {
            System.out.println("Evil rejected");
        }
    }
}
```

## SecureRandom and TLS basics

`java.util.Random` is a 48-bit linear congruential generator: given a couple of outputs an attacker
can predict the rest. Use `SecureRandom` (OS entropy, CSPRNG) for tokens, session IDs, salts, nonces
and password-reset codes. `ThreadLocalRandom` is fast but equally **not** secure.

```java
SecureRandom rng = new SecureRandom();
byte[] token = new byte[32];
rng.nextBytes(token);
String id = Base64.getUrlEncoder().withoutPadding().encodeToString(token);
```

TLS in Java (JSSE): `SSLContext` built from a **KeyStore** (your private key + certificate chain,
for servers or mTLS) and a **TrustStore** (CAs you trust, default `cacerts`). Common interview
points: enable only TLS 1.2/1.3 (`jdk.tls.disabledAlgorithms`), never install a trust-all
`TrustManager` or disable hostname verification to "fix" `PKIX path building failed`; instead
import the CA into the truststore. Debug with `-Djavax.net.debug=ssl:handshake`.

## Interview check

- **What does `transient` do, and what value does a transient field have after deserialization?**
  > It excludes the field from default serialization. After reading it holds the type default (`null`, `0`, `false`), because field initializers and constructors do not run; re-derive it in `readObject` if needed.
- **Why declare `serialVersionUID` explicitly?**
  > The computed default changes with almost any class edit, breaking compatibility with stored or in-flight bytes via `InvalidClassException`. An explicit value lets compatible changes (added fields) still deserialize.
- **Does a constructor run on deserialization?**
  > No. The object is allocated and only the no-arg constructor of the first non-serializable superclass runs. Validation must be repeated in `readObject` (or use records, which go through the canonical constructor).
- **Why is Java deserialization of untrusted input dangerous and how do you mitigate it?**
  > The stream picks which classes get instantiated and their hooks run, so classpath gadgets can be chained into RCE. Avoid it for untrusted data (use JSON/Protobuf DTOs); otherwise apply an allow-list `ObjectInputFilter` or `jdk.serialFilter` with depth/size limits.
- **Random vs SecureRandom?**
  > `Random` is a predictable LCG suitable for simulations; `SecureRandom` is a CSPRNG seeded from OS entropy and must be used for tokens, keys, salts and IDs that an attacker must not guess.
