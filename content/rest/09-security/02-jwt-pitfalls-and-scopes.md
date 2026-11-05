---
title: JWT pitfalls and scopes
description: JWT structure, an HS256 signer and verifier from scratch, the classic attacks (alg none, algorithm confusion, missing audience, no expiry, kid injection), revocation trade-offs, and scope-based authorization with 401 vs 403.
minutes: 20
objectives:
  - Build and verify a JWT by hand
  - Name and prevent the common JWT validation mistakes
  - Enforce scopes and return the right status and WWW-Authenticate challenge
---

## Explain it like I'm 10

A JWT is a compact, signed token that carries facts, like who the user is and when the token expires. Because servers trust what is inside, small mistakes when checking it can let attackers in.

Think of a wristband at a festival with printed details and a special hologram. Staff check the hologram to know it is genuine. If a guard accepts bands with no hologram at all, or does not check the date, or accepts bands meant for a different festival, the wristband stops protecting anything.

Tiny example: a JWT has three parts separated by dots: a header, a payload like {"sub":"ana","scope":"orders:read","exp":1700000000}, and a signature. The server must check the signature with the right algorithm, check exp has not passed, and check aud says this API. A token with scope orders:read calling DELETE should get 403.

Words to know:
- **JWT**: JSON Web Token, a signed token with JSON claims.
- **Claim**: one fact inside the token, like sub or exp.
- **Signature / HS256**: proof the token was not changed, here using a shared secret.
- **alg none / algorithm confusion**: attacks that trick a server into skipping or misusing the signature check.
- **aud / exp**: who the token is for, and when it expires.
- **kid**: a key ID header that must not be trusted blindly.
- **Scope**: a named permission the token grants.
- **Revocation**: cancelling a token before it expires.

## Anatomy

`base64url(header) . base64url(payload) . base64url(signature)`. It is **signed, not encrypted**: anyone
can read the payload. Do not put secrets or personal data in it.

```json
{"alg": "RS256", "typ": "at+jwt", "kid": "2026-10"}
{"iss": "https://auth.example.com/", "sub": "user_42", "aud": "https://api.example.com",
 "exp": 1793000000, "iat": 1792999100, "scope": "orders:read orders:write", "client_id": "app_1", "jti": "..."}
```

* HS256: shared secret (HMAC). Fine when the issuer and verifier are the same service.
* RS256 / ES256 / EdDSA: private key signs, public keys (from the issuer's JWKS URL) verify. Use for
  third-party or multi-service verification.

## From scratch

```python run
import base64, hashlib, hmac, json

def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")

def b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def sign_hs256(payload, secret, header=None):
    header = header or {"alg": "HS256", "typ": "JWT"}
    signing_input = b64url(json.dumps(header, separators=(",", ":")).encode()) + "." + \
                    b64url(json.dumps(payload, separators=(",", ":")).encode())
    sig = hmac.new(secret, signing_input.encode(), hashlib.sha256).digest()
    return signing_input + "." + b64url(sig)

SECRET = b"k" * 32
token = sign_hs256({"sub": "user_42", "aud": "api", "exp": 2000, "scope": "orders:read"}, SECRET)
print(token)
h, p, s = token.split(".")
print(json.loads(b64url_decode(h)), json.loads(b64url_decode(p)))

# Attack 1: alg "none". A naive verifier that trusts the header's alg accepts this.
forged = b64url(b'{"alg":"none"}') + "." + b64url(b'{"sub":"admin","aud":"api","exp":9999}') + "."
def naive_verify(tok):
    hh, pp, ss = tok.split(".")
    if json.loads(b64url_decode(hh))["alg"] == "none":
        return json.loads(b64url_decode(pp))                       # catastrophic
print("naive verifier accepted:", naive_verify(forged))
```

## The pitfalls

| Mistake | Attack | Fix |
|---|---|---|
| Trusting the header `alg` | `alg: none`; or **algorithm confusion**: switch RS256 to HS256 and sign with the *public* key as the HMAC secret | pin the allowed algorithms per key: `jwt.decode(t, key, algorithms=["RS256"])` |
| Not checking `aud` | a token for service A replayed at service B | require your audience |
| Not checking `iss` | tokens from another tenant / issuer | require exact issuer |
| No or long `exp` | stolen tokens live forever | 5 to 15 minute access tokens + refresh |
| `kid` used as a file path or SQL | path traversal / injection to choose the key | look `kid` up in a fixed JWKS map only |
| `jku` / `x5u` followed blindly | attacker hosts their own keys | ignore, or allow-list the URL |
| JWT in `localStorage` | stolen by any XSS | BFF + HttpOnly cookie, or keep tokens in memory |
| Using the JWT as a session that can't be revoked | logout does nothing | short expiry, refresh-token revocation, a deny list of `jti` for emergencies, or opaque tokens + introspection |
| Weak HS256 secret | offline brute force | at least 256 random bits |

Libraries do this right **if you pass the parameters**:

```python
import jwt                                               # PyJWT
claims = jwt.decode(token, key=public_key, algorithms=["RS256"],
                    audience="https://api.example.com", issuer="https://auth.example.com/",
                    options={"require": ["exp", "iss", "aud", "sub"]}, leeway=30)
```

```java
// Spring Security resource server
spring.security.oauth2.resourceserver.jwt.issuer-uri=https://auth.example.com/
spring.security.oauth2.resourceserver.jwt.audiences=https://api.example.com
http.authorizeHttpRequests(a -> a.requestMatchers(HttpMethod.GET, "/orders/**").hasAuthority("SCOPE_orders:read"));
```

## Scopes

Scopes are coarse **permissions granted to the client** (`orders:read`), not the user's full rights.
Effective permission = scopes granted to the token **and** what the user may do **and** object ownership.
Status codes: missing/invalid token -> **401** with `WWW-Authenticate: Bearer error="invalid_token"`;
valid token lacking a scope -> **403** with `WWW-Authenticate: Bearer error="insufficient_scope",
scope="orders:write"` (RFC 6750).

## Exercise: a strict verifier

Implement `verify(token, secret, now, audience, required_scope)` that returns `(status, reason)`:
`(401, "malformed")` if not three parts; `(401, "alg_not_allowed")` unless header alg is exactly `HS256`;
`(401, "bad_signature")` on mismatch (use `hmac.compare_digest`); `(401, "expired")` if `now >= exp`
(exp is required: missing counts as expired); `(401, "bad_audience")`; `(403, "insufficient_scope")` if the
space-separated `scope` lacks `required_scope`; else `(200, sub)`.

```python exercise id=jwt
import base64, hashlib, hmac, json

def b64url(data): return base64.urlsafe_b64encode(data).decode().rstrip("=")
def b64url_decode(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def sign(payload, secret, alg="HS256"):
    si = b64url(json.dumps({"alg": alg, "typ": "JWT"}).encode()) + "." + b64url(json.dumps(payload).encode())
    return si + "." + b64url(hmac.new(secret, si.encode(), hashlib.sha256).digest())

def verify(token, secret, now, audience, required_scope):
    # TODO
    return (200, None)

S = b"s" * 32
ok = {"sub": "u1", "aud": "api", "exp": 2000, "scope": "orders:read orders:write"}
h, p, sig = sign(ok, S).split(".")
tampered = h + "." + b64url(json.dumps({**ok, "sub": "admin"}).encode()) + "." + sig
none_tok = b64url(b'{"alg":"none"}') + "." + p + "."
tests = [sign(ok, S), "abc", none_tok, tampered, sign({**ok, "exp": 999}, S), sign({**ok, "aud": "other"}, S),
         sign({**ok, "scope": "orders:read"}, S), sign({k: v for k, v in ok.items() if k != "exp"}, S)]
for t in tests:
    print(verify(t, S, now=1000, audience="api", required_scope="orders:write"))
```

```text expect id=jwt
(200, 'u1')
(401, 'malformed')
(401, 'alg_not_allowed')
(401, 'bad_signature')
(401, 'expired')
(401, 'bad_audience')
(403, 'insufficient_scope')
(401, 'expired')
```

```python solution id=jwt
import base64, hashlib, hmac, json

def b64url(data): return base64.urlsafe_b64encode(data).decode().rstrip("=")
def b64url_decode(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def sign(payload, secret, alg="HS256"):
    si = b64url(json.dumps({"alg": alg, "typ": "JWT"}).encode()) + "." + b64url(json.dumps(payload).encode())
    return si + "." + b64url(hmac.new(secret, si.encode(), hashlib.sha256).digest())

def verify(token, secret, now, audience, required_scope):
    parts = token.split(".")
    if len(parts) != 3:
        return (401, "malformed")
    h, p, s = parts
    header = json.loads(b64url_decode(h))
    if header.get("alg") != "HS256":
        return (401, "alg_not_allowed")
    expected = b64url(hmac.new(secret, f"{h}.{p}".encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, s):
        return (401, "bad_signature")
    claims = json.loads(b64url_decode(p))
    if now >= claims.get("exp", 0):
        return (401, "expired")
    aud = claims.get("aud")
    if audience not in (aud if isinstance(aud, list) else [aud]):
        return (401, "bad_audience")
    if required_scope not in claims.get("scope", "").split():
        return (403, "insufficient_scope")
    return (200, claims["sub"])

S = b"s" * 32
ok = {"sub": "u1", "aud": "api", "exp": 2000, "scope": "orders:read orders:write"}
h, p, sig = sign(ok, S).split(".")
tampered = h + "." + b64url(json.dumps({**ok, "sub": "admin"}).encode()) + "." + sig
none_tok = b64url(b'{"alg":"none"}') + "." + p + "."
tests = [sign(ok, S), "abc", none_tok, tampered, sign({**ok, "exp": 999}, S), sign({**ok, "aud": "other"}, S),
         sign({**ok, "scope": "orders:read"}, S), sign({k: v for k, v in ok.items() if k != "exp"}, S)]
for t in tests:
    print(verify(t, S, now=1000, audience="api", required_scope="orders:write"))
```

Order matters: verify the signature **before** trusting any claim.

## Interview check

**Q: What is the `alg: none` / algorithm confusion attack?**
> A verifier that picks the algorithm from the token header can be told "none" (no signature) or "HS256" with the RSA public key used as the HMAC secret. Fix: the verifier fixes the allowed algorithm(s) per key and never reads them from the token.

**Q: Which claims must an API validate?**
> Signature with a pinned algorithm and the right key (by `kid` from the trusted JWKS), `exp` (and `nbf`) with small leeway, `iss`, `aud`, and the required scopes/roles. Then authorize the specific object.

**Q: How do you revoke a JWT?**
> You cannot un-sign it. Keep access tokens short-lived (minutes), revoke the refresh token, and for emergencies keep a deny list of `jti` or a per-user "tokens issued before" timestamp. If instant revocation is a hard requirement, use opaque tokens with introspection (or cache introspection briefly).

**Q: 401 or 403 for a valid token without the scope?**
> 403, with `WWW-Authenticate: Bearer error="insufficient_scope"`. 401 is for missing, malformed, expired or otherwise invalid tokens.

**Q: Where should a browser app keep tokens?**
> Preferably not in JavaScript at all: a BFF holds tokens server-side and the browser gets an HttpOnly, Secure, SameSite cookie. If tokens must live in the SPA, keep them in memory, short-lived, with refresh token rotation; `localStorage` is readable by any XSS.
