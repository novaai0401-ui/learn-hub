---
title: Method security, CSRF and password encoding
description: "@PreAuthorize and ownership checks, when CSRF protection is needed and how the token works, and why passwords are stored with slow salted hashes via DelegatingPasswordEncoder."
minutes: 14
objectives:
  - Secure service methods with @PreAuthorize and SpEL ownership checks
  - Explain CSRF, the synchronizer token and when it is safe to disable
  - Hash passwords with a salted slow KDF and explain the {id} prefix format
---

## Explain it like I'm 10

This lesson covers three security tools.

- **Method security**: rules on individual methods, like "only the owner may edit this order". Like a diary with a lock that only its owner's key opens.
- **CSRF protection**: stops a sneaky website from making your browser send requests to another site where you are logged in. Like a secret handshake the real form knows but a trickster does not.
- **Password storage**: never store passwords as plain text. Store a slow, salted fingerprint instead. Like keeping a fingerprint of a key rather than a copy of it.

Tiny example: @PreAuthorize("#order.owner == authentication.name") lets Ana edit her order but blocks Bo. A form without the right CSRF token is refused. "cat123" is stored as something like {bcrypt}$2a$10$... and checked by hashing the attempt again.

**Words to know**
- **@PreAuthorize**: checks a rule before a method runs.
- **CSRF**: cross-site request forgery.
- **CSRF token**: a random value the real page includes and the server checks.
- **Hash**: a one-way fingerprint of data.
- **Salt**: random data added before hashing so equal passwords look different.
- **BCrypt**: a deliberately slow password hashing method.
- **DelegatingPasswordEncoder**: picks the hashing method from a prefix like {bcrypt}.

## Method security

```java
@EnableMethodSecurity                            // Boot 3: replaces @EnableGlobalMethodSecurity
@Configuration class MethodSecurityConfig { }

@Service class OrderService {
    @PreAuthorize("hasRole('ADMIN') or #userId == authentication.name")
    public List<Order> ordersOf(String userId) { ... }

    @PostAuthorize("returnObject.owner == authentication.name")
    public Order find(long id) { ... }

    @PreAuthorize("@orderPolicy.canCancel(#id, authentication)")   // delegate to a bean
    public void cancel(long id) { ... }
}
```

URL rules protect endpoints; method security protects **business operations** regardless of the entry point (REST, messaging, scheduled).
It is AOP-based (`AuthorizationManagerBeforeMethodInterceptor`), so the self-invocation rule from module 5 applies.
`hasRole('ADMIN')` checks for the authority `ROLE_ADMIN`; `hasAuthority('SCOPE_x')` checks literally.

## CSRF

A **cross-site request forgery** abuses the fact that browsers attach cookies automatically: a malicious page submits a form to
`bank.example/transfer`, and the victim's session cookie goes along.

Spring's defence (on by default): for state-changing methods (POST/PUT/PATCH/DELETE) the request must carry a token that the attacker's
page cannot read — a hidden form field or `X-XSRF-TOKEN` header matching the token stored server-side (session) or in an `XSRF-TOKEN`
cookie (`CookieCsrfTokenRepository.withHttpOnlyFalse()` for SPAs). `SameSite=Lax/Strict` cookies add a second layer.

Disable CSRF only when authentication is **not** sent automatically by the browser — e.g. a stateless API using `Authorization: Bearer`
headers. If your SPA uses a session cookie, keep CSRF on.

```java run
import java.util.*;

public class Main {
    record Req(String method, String origin, String sessionCookie, String csrfHeader) {}

    static final Map<String, String> SESSION_TOKENS = Map.of("S1", "tok-9f2");

    static String csrfFilter(Req r) {
        if (Set.of("GET", "HEAD", "OPTIONS", "TRACE").contains(r.method())) return "200 safe method";
        String expected = SESSION_TOKENS.get(r.sessionCookie());
        if (expected == null) return "401 no session";
        if (!expected.equals(r.csrfHeader())) return "403 Invalid CSRF token";
        return "200 transfer done";
    }

    public static void main(String[] args) {
        List<Req> reqs = List.of(
                new Req("GET", "https://bank.example", "S1", null),
                new Req("POST", "https://bank.example", "S1", "tok-9f2"),     // own SPA reads token, sends header
                new Req("POST", "https://evil.example", "S1", null),          // forged: cookie auto-attached, no token
                new Req("POST", "https://evil.example", "S1", "guess"));
        for (Req r : reqs) System.out.printf("%-4s from %-20s -> %s%n", r.method(), r.origin(), csrfFilter(r));
    }
}
```

## Password encoding

Never store plaintext or fast hashes (MD5/SHA-256). Use a **slow, salted, adaptive** function: bcrypt (Spring default), scrypt,
Argon2 or PBKDF2.

```java
@Bean PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();   // encodes with bcrypt
}
// stored: {bcrypt}$2a$10$N9qo8uLOickgx2ZMRZoMye...
// {id} prefix lets you migrate algorithms: old {sha256} hashes still verify; upgradeEncoding() re-hashes on next login
```

The JDK ships PBKDF2, so we can show salt + work factor + constant-time verify (a fixed salt keeps the output reproducible here;
real code uses `SecureRandom`):

```java run
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.util.*;

public class Main {
    static String encode(String raw, byte[] salt, int iterations) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(raw.toCharArray(), salt, iterations, 256);
        byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        Base64.Encoder b = Base64.getEncoder();
        return "{pbkdf2}" + iterations + "$" + b.encodeToString(salt) + "$" + b.encodeToString(hash);
    }

    static boolean matches(String raw, String stored) throws Exception {
        String[] p = stored.substring("{pbkdf2}".length()).split("\\$");
        byte[] salt = Base64.getDecoder().decode(p[1]);
        String again = encode(raw, salt, Integer.parseInt(p[0]));
        return MessageDigest.isEqual(again.getBytes(), stored.getBytes());
    }

    public static void main(String[] args) throws Exception {
        byte[] saltA = "salt-for-alice!!".getBytes(), saltB = "salt-for-bob!!!!".getBytes();
        String alice = encode("hunter2", saltA, 10000);
        String bob = encode("hunter2", saltB, 10000);
        System.out.println("same password, same hash? " + alice.equals(bob));
        System.out.println("alice matches hunter2: " + matches("hunter2", alice));
        System.out.println("alice matches hunter3: " + matches("hunter3", alice));
    }
}
```

Different salts make identical passwords hash differently, defeating rainbow tables; the iteration count makes brute force expensive.

## Exercise: delegating password encoder

Implement `matches` that reads the `{id}` prefix and dispatches to the right verifier. Unknown ids must not match.
Also implement `needsUpgrade` that is true for anything not encoded with the current id `pbkdf2`.

```java exercise id=delegating-encoder
import java.util.*;
import java.util.function.*;

public class Main {
    static final Map<String, BiPredicate<String, String>> VERIFIERS = new LinkedHashMap<>();
    static {
        VERIFIERS.put("noop", (raw, hash) -> raw.equals(hash));
        VERIFIERS.put("rev", (raw, hash) -> new StringBuilder(raw).reverse().toString().equals(hash)); // toy "hash"
        VERIFIERS.put("pbkdf2", (raw, hash) -> Integer.toHexString(raw.hashCode()).equals(hash));    // toy stand-in
    }

    static boolean matches(String raw, String stored) {
        // TODO: parse "{id}rest"; look up VERIFIERS by id; false if no prefix or unknown id
        return false;
    }

    static boolean needsUpgrade(String stored) {
        // TODO: true unless stored starts with "{pbkdf2}"
        return false;
    }

    public static void main(String[] args) {
        String[] stored = {"{noop}secret", "{rev}terces", "{pbkdf2}" + Integer.toHexString("secret".hashCode()), "{md4}abc", "secret"};
        for (String s : stored) System.out.println(matches("secret", s) + " upgrade=" + needsUpgrade(s));
    }
}
```

```text expect id=delegating-encoder
true upgrade=true
true upgrade=true
true upgrade=false
false upgrade=true
false upgrade=true
```

```java solution id=delegating-encoder
import java.util.*;
import java.util.function.*;

public class Main {
    static final Map<String, BiPredicate<String, String>> VERIFIERS = new LinkedHashMap<>();
    static {
        VERIFIERS.put("noop", (raw, hash) -> raw.equals(hash));
        VERIFIERS.put("rev", (raw, hash) -> new StringBuilder(raw).reverse().toString().equals(hash));
        VERIFIERS.put("pbkdf2", (raw, hash) -> Integer.toHexString(raw.hashCode()).equals(hash));
    }

    static boolean matches(String raw, String stored) {
        if (!stored.startsWith("{") || stored.indexOf('}') < 0) return false;
        String id = stored.substring(1, stored.indexOf('}'));
        BiPredicate<String, String> v = VERIFIERS.get(id);
        return v != null && v.test(raw, stored.substring(stored.indexOf('}') + 1));
    }

    static boolean needsUpgrade(String stored) {
        return !stored.startsWith("{pbkdf2}");
    }

    public static void main(String[] args) {
        String[] stored = {"{noop}secret", "{rev}terces", "{pbkdf2}" + Integer.toHexString("secret".hashCode()), "{md4}abc", "secret"};
        for (String s : stored) System.out.println(matches("secret", s) + " upgrade=" + needsUpgrade(s));
    }
}
```

## Interview check

**Q: URL security or method security?**
> Both. URL rules are a coarse first gate; `@PreAuthorize` on services enforces business rules (ownership, roles) for every entry point.

**Q: When is it safe to disable CSRF?**
> When the browser does not attach credentials automatically — stateless APIs authenticated by an `Authorization` header. Cookie-based
> sessions (including SPAs) need CSRF protection.

**Q: Why bcrypt and not SHA-256?**
> SHA-256 is designed to be fast (billions per second on GPUs). bcrypt/scrypt/Argon2/PBKDF2 are deliberately slow and salted, with a
> tunable cost to keep up with hardware.

**Q: What is the `{bcrypt}` prefix?**
> `DelegatingPasswordEncoder`'s algorithm id, enabling multiple algorithms side by side and gradual migration via `upgradeEncoding`.

**Q: `hasRole('ADMIN')` vs `hasAuthority('ADMIN')`?**
> `hasRole` adds the `ROLE_` prefix and checks `ROLE_ADMIN`; `hasAuthority` checks the exact string.
