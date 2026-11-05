---
title: JWT bearer tokens with HMAC
description: The structure of a JWT, signing and verifying HS256 with the JDK's Mac, claim validation (exp, iss, aud), and how Spring's resource server does the same — plus the classic JWT mistakes.
minutes: 15
objectives:
  - Build and verify an HS256 JWT with javax.crypto.Mac
  - Validate exp/iss claims and use constant-time comparison
  - Configure oauth2ResourceServer().jwt() and map scopes to authorities
---

## Explain it like I'm 10

A JWT is a small signed pass that proves who you are. The server checks the signature and the details on the pass, like expiry, instead of looking you up every time.

Think of a theme park wristband. It is printed with your name, your ticket type and today's date, plus a special stamp only the park can make. Staff check the stamp is real and the date is today. They do not phone the ticket office each time.

Tiny example: the token has three parts separated by dots: header, payload {"sub":"ana","exp":...} and signature. The server recomputes the signature with its secret key. If someone changes "ana" to "admin", the signature no longer matches and the token is rejected. A token past its exp time is rejected too.

**Words to know**
- **JWT (JSON Web Token)**: a compact, signed token holding claims.
- **Bearer token**: whoever holds the token can use it, sent in the Authorization header.
- **Claim**: a fact inside the token, like sub (subject) or exp (expiry).
- **Signature**: a code proving the token was not changed.
- **HS256**: signing with a shared secret using HMAC-SHA256.
- **iss / aud**: who issued the token, and who it is meant for.
- **Resource server**: an API that accepts and checks tokens.
- Where the picture stops working: the payload is only encoded, not secret; anyone can read it.

## Anatomy

```
base64url(header) . base64url(payload) . base64url(HMAC-SHA256(secret, header + "." + payload))
eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhbGljZSJ9.4pJ...
```

A JWT is **signed, not encrypted**: anyone can read the payload. The signature only proves it was produced by a holder of the key
and not modified. HS256 uses one shared secret; RS256/ES256 sign with a private key and verify with a public key (published via JWKS),
which is what you want when several services verify tokens issued by one authorization server.

## Sign and verify with the JDK

```java run
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

public class Main {
    static final byte[] SECRET = "change-me-to-a-32-byte-secret!!!".getBytes(StandardCharsets.UTF_8);
    static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    static byte[] hmac(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    }

    static String sign(String payloadJson) throws Exception {
        String h = B64.encodeToString("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String p = B64.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
        return h + "." + p + "." + B64.encodeToString(hmac(h + "." + p));
    }

    static String verify(String token, long now) throws Exception {
        String[] parts = token.split("\\.");
        if (parts.length != 3) return "401 malformed";
        byte[] expected = hmac(parts[0] + "." + parts[1]);
        byte[] actual = Base64.getUrlDecoder().decode(parts[2]);
        if (!MessageDigest.isEqual(expected, actual)) return "401 bad signature";   // constant-time
        String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        long exp = Long.parseLong(payload.replaceAll(".*\"exp\":(\\d+).*", "$1"));
        if (now >= exp) return "401 expired";
        return "OK " + payload;
    }

    public static void main(String[] args) throws Exception {
        String token = sign("{\"sub\":\"alice\",\"scope\":\"books.read\",\"exp\":1700000600}");
        System.out.println(token);
        System.out.println(verify(token, 1700000000L));
        System.out.println(verify(token, 1700000600L));

        String[] p = token.split("\\.");
        String forgedPayload = B64.encodeToString("{\"sub\":\"alice\",\"scope\":\"admin\",\"exp\":1700000600}".getBytes(StandardCharsets.UTF_8));
        System.out.println(verify(p[0] + "." + forgedPayload + "." + p[2], 1700000000L));
    }
}
```

## In Spring Boot

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://auth.example.com/realms/shop   # discovers JWKS, validates iss + exp + nbf
          audiences: books-api
```

```java
http.oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(conv)));
// scope "books.read" -> authority "SCOPE_books.read" by default
.requestMatchers(HttpMethod.GET, "/api/books/**").hasAuthority("SCOPE_books.read")
```

`BearerTokenAuthenticationFilter` extracts `Authorization: Bearer …`, `JwtDecoder` (`NimbusJwtDecoder`) verifies signature and claims,
`JwtAuthenticationConverter` turns claims into `GrantedAuthority`s.

## Classic mistakes

* Accepting `"alg":"none"` or letting the token choose the algorithm (alg confusion: RS256 public key used as HS256 secret). Pin the algorithm.
* Comparing signatures with `equals` / `Arrays.equals` (timing leak). Use `MessageDigest.isEqual`.
* Long-lived access tokens with no revocation. Keep them short (5–15 min) and use refresh tokens; maintain a deny-list only if necessary.
* Storing tokens in `localStorage` (XSS-readable). For browser apps prefer the BFF pattern with an `HttpOnly` session cookie.
* Putting secrets/PII in the payload — it is only base64.
* Weak HS256 secrets: at least 256 bits of randomness.

## Exercise: validate the issuer and the role claim

Complete `authorize` so it returns `401` for a bad signature or a wrong `iss`, `403` if the `roles` claim does not contain the
required role, else `200`. Signature checking is already done for you.

```java exercise id=jwt-claims
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

public class Main {
    static final byte[] KEY = "0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8);
    static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    static byte[] hmac(String s) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(KEY, "HmacSHA256"));
        return m.doFinal(s.getBytes(StandardCharsets.UTF_8));
    }
    static String token(String payload) throws Exception {
        String hp = B64.encodeToString("{\"alg\":\"HS256\"}".getBytes(StandardCharsets.UTF_8)) + "."
                + B64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return hp + "." + B64.encodeToString(hmac(hp));
    }
    static String claim(String payload, String name) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"" + name + "\":\"([^\"]*)\"").matcher(payload);
        return m.find() ? m.group(1) : null;
    }

    static int authorize(String jwt, String requiredRole) throws Exception {
        String[] p = jwt.split("\\.");
        if (!MessageDigest.isEqual(hmac(p[0] + "." + p[1]), Base64.getUrlDecoder().decode(p[2]))) return 401;
        String payload = new String(Base64.getUrlDecoder().decode(p[1]), StandardCharsets.UTF_8);
        // TODO: iss must equal "https://auth.example.com" else 401
        // TODO: roles claim is a space-separated string; must contain requiredRole else 403
        return 200;
    }

    public static void main(String[] args) throws Exception {
        String good = token("{\"iss\":\"https://auth.example.com\",\"sub\":\"bob\",\"roles\":\"USER EDITOR\"}");
        String other = token("{\"iss\":\"https://evil.example.com\",\"sub\":\"bob\",\"roles\":\"ADMIN\"}");
        System.out.println(authorize(good, "EDITOR"));
        System.out.println(authorize(good, "ADMIN"));
        System.out.println(authorize(other, "ADMIN"));
        System.out.println(authorize(good.substring(0, good.length() - 2) + "xx", "USER"));
    }
}
```

```text expect id=jwt-claims
200
403
401
401
```

```java solution id=jwt-claims
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

public class Main {
    static final byte[] KEY = "0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8);
    static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    static byte[] hmac(String s) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(KEY, "HmacSHA256"));
        return m.doFinal(s.getBytes(StandardCharsets.UTF_8));
    }
    static String token(String payload) throws Exception {
        String hp = B64.encodeToString("{\"alg\":\"HS256\"}".getBytes(StandardCharsets.UTF_8)) + "."
                + B64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return hp + "." + B64.encodeToString(hmac(hp));
    }
    static String claim(String payload, String name) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"" + name + "\":\"([^\"]*)\"").matcher(payload);
        return m.find() ? m.group(1) : null;
    }

    static int authorize(String jwt, String requiredRole) throws Exception {
        String[] p = jwt.split("\\.");
        if (!MessageDigest.isEqual(hmac(p[0] + "." + p[1]), Base64.getUrlDecoder().decode(p[2]))) return 401;
        String payload = new String(Base64.getUrlDecoder().decode(p[1]), StandardCharsets.UTF_8);
        if (!"https://auth.example.com".equals(claim(payload, "iss"))) return 401;
        String roles = claim(payload, "roles");
        if (roles == null || !java.util.Arrays.asList(roles.split(" ")).contains(requiredRole)) return 403;
        return 200;
    }

    public static void main(String[] args) throws Exception {
        String good = token("{\"iss\":\"https://auth.example.com\",\"sub\":\"bob\",\"roles\":\"USER EDITOR\"}");
        String other = token("{\"iss\":\"https://evil.example.com\",\"sub\":\"bob\",\"roles\":\"ADMIN\"}");
        System.out.println(authorize(good, "EDITOR"));
        System.out.println(authorize(good, "ADMIN"));
        System.out.println(authorize(other, "ADMIN"));
        System.out.println(authorize(good.substring(0, good.length() - 2) + "xx", "USER"));
    }
}
```

## Interview check

**Q: Is a JWT encrypted?**
> No (that would be JWE). A JWS is base64url-encoded and signed; anyone can read the claims. Never put secrets in it.

**Q: HS256 vs RS256?**
> HS256: one shared secret signs and verifies — every verifier could also mint tokens. RS256/ES256: private key signs at the auth server,
> services verify with the public key from JWKS. Use asymmetric keys across services.

**Q: How do you revoke a JWT?**
> You mostly can't — it is self-contained. Keep access tokens short-lived, rotate refresh tokens, and use a deny-list (by `jti`) or token
> introspection for the rare cases that need instant revocation.

**Q: What does Spring's resource server validate by default?**
> Signature (via JWKS from `issuer-uri`), `exp`/`nbf` with clock skew, and `iss`. Audience needs `audiences` or a custom validator.

**Q: Why `MessageDigest.isEqual`?**
> It compares in constant time, so an attacker cannot learn the correct signature byte by byte from response timing.
