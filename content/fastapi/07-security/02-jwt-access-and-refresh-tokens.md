---
title: JWT access and refresh tokens
description: JWT structure and HS256 signing from first principles, claims validation (exp, aud, iss), PyJWT usage, refresh-token rotation with reuse detection, revocation, and where to store tokens in a SPA.
minutes: 18
objectives:
  - Sign and verify an HS256 JWT and validate its claims
  - Design access plus refresh tokens with rotation and reuse detection
  - Choose token storage and signing algorithms for a browser front-end
---

## Explain it like I'm 10

A JWT is a signed token holding facts like "this is user 7, valid until 3 pm". The server checks the signature instead of looking things up. Short-lived access tokens plus longer refresh tokens balance safety and convenience.

Think of a day pass to a swimming pool, stamped with today's date and a special stamp. The lifeguard checks the stamp and the date. An access token is a one-hour pass. A refresh token is a voucher you trade at the desk for a new pass, and each voucher works only once.

Tiny example: the token has a header, a payload {"sub":"7","exp":...} and a signature. Changing sub to "1" breaks the signature, so it is rejected. If a used refresh token is presented again, that means it was stolen, so all of that user's tokens are revoked.

**Words to know**
- **JWT**: JSON Web Token, a signed set of claims.
- **Claim**: a fact in the token, like sub (user) or exp (expiry).
- **HS256**: signing with a shared secret using HMAC-SHA256.
- **aud / iss**: who the token is for, and who issued it.
- **Access token / refresh token**: short-lived key for requests, and longer-lived key to get new ones.
- **Rotation / reuse detection**: issuing a new refresh token each time and treating reuse as theft.
- **Revocation**: cancelling tokens before they expire.
- Where the picture stops working: anyone can read a JWT's payload; it is signed, not secret.

## Anatomy

`base64url(header) . base64url(payload) . base64url(signature)`

* header: `{"alg": "HS256", "typ": "JWT"}`
* payload (claims): `sub`, `exp`, `iat`, `nbf`, `iss`, `aud`, `jti`, `scope`...
* signature: `HMAC-SHA256(secret, header_b64 + "." + payload_b64)` for HS256, or an RSA/ECDSA signature for RS256/ES256

A JWT is **signed, not encrypted**: anyone can read the payload, so never put secrets or PII in it.
The signature only proves the token was issued by someone holding the key.

## HS256 from the standard library

```python run
import base64, hashlib, hmac, json

def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def encode(payload: dict, key: bytes) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    signing_input = f"{b64url(json.dumps(header, separators=(',', ':')).encode())}.{b64url(json.dumps(payload, separators=(',', ':')).encode())}"
    sig = hmac.new(key, signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{b64url(sig)}"

class InvalidToken(Exception):
    pass

def decode(token: str, key: bytes, *, now: int, audience: str, issuer: str, leeway: int = 0) -> dict:
    try:
        h_b64, p_b64, s_b64 = token.split(".")
    except ValueError:
        raise InvalidToken("malformed")
    header = json.loads(b64url_decode(h_b64))
    if header.get("alg") != "HS256":                       # pin the algorithm: blocks alg=none and key confusion
        raise InvalidToken("bad alg")
    expected = hmac.new(key, f"{h_b64}.{p_b64}".encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(expected, b64url_decode(s_b64)):
        raise InvalidToken("bad signature")
    claims = json.loads(b64url_decode(p_b64))
    if claims["exp"] + leeway <= now:
        raise InvalidToken("expired")
    if claims.get("aud") != audience or claims.get("iss") != issuer:
        raise InvalidToken("wrong audience/issuer")
    return claims

KEY = b"a-32-byte-or-longer-random-secret!!"
NOW = 1_700_000_000                                       # fixed clock for a deterministic demo
tok = encode({"sub": "42", "iat": NOW, "exp": NOW + 900, "aud": "web", "iss": "auth.example"}, KEY)
print(tok.count("."), json.loads(b64url_decode(tok.split(".")[1]))["sub"])   # readable by anyone
print(decode(tok, KEY, now=NOW + 10, audience="web", issuer="auth.example")["sub"])
for label, t, kw in [
    ("tampered", tok[:-2] + ("A" if tok[-2] != "A" else "B") + tok[-1], {}),
    ("expired", tok, {"now": NOW + 901}),
    ("other aud", tok, {"audience": "mobile"}),
    ("alg none", b64url(b'{"alg":"none"}') + "." + tok.split(".")[1] + ".", {}),
]:
    args = {"now": NOW + 10, "audience": "web", "issuer": "auth.example", **kw}
    try:
        decode(t, KEY, **args)
    except InvalidToken as e:
        print(label, "->", e)
```

## In real code: PyJWT

```python
import jwt                                  # PyJWT: maintained; FastAPI docs use it since 2024
token = jwt.encode({"sub": str(user.id), "exp": now + timedelta(minutes=15),
                    "aud": "web", "iss": "auth.example", "scope": "items:read"},
                   settings.jwt_secret.get_secret_value(), algorithm="HS256")
claims = jwt.decode(token, key, algorithms=["HS256"],       # ALWAYS pass algorithms
                    audience="web", issuer="auth.example", leeway=30)
# raises jwt.ExpiredSignatureError, jwt.InvalidAudienceError, jwt.InvalidTokenError
```

`python-jose` (used in older FastAPI tutorials) is barely maintained and had CVEs in 2024 (algorithm
confusion, and DoS through crafted JWE). Migrate to PyJWT, or to `joserfc`/`authlib` if you need JWE or JWKS
handling.

**HS256 vs RS256/ES256:** HS256 uses one shared secret, so every verifier could also mint tokens. That is
fine when one service both issues and verifies. With many services, or an external IdP (Keycloak, Auth0,
Entra ID), use **asymmetric** keys: the IdP signs with a private key, and APIs verify with public keys
fetched from the JWKS endpoint (cached, with `kid` selecting the key, so you can rotate keys).

## Access plus refresh tokens

| | Access token | Refresh token |
|---|---|---|
| Lifetime | short (5 to 15 min) | long (days), sliding |
| Sent to | every API call | only `POST /auth/refresh` |
| Form | JWT (stateless verification) | opaque random string or JWT with `jti`, **stored server-side** |
| Revocation | wait for expiry, or a denylist of `jti` | delete the row |

**Rotation with reuse detection:** every refresh returns a *new* refresh token and invalidates the old
one. If an already-used refresh token is presented again, someone stole it, so revoke the **whole
family** (all of that login's tokens) and force re-login.

**Storage in a SPA:** keep the access token in memory. Keep the refresh token in an `HttpOnly; Secure;
SameSite=Strict` cookie scoped to `/auth/refresh`, where XSS cannot read it. Because it is a cookie, protect
the refresh endpoint against CSRF (SameSite plus an Origin check or CSRF token). `localStorage` is
readable by any XSS payload.

## Exercise: refresh rotation with reuse detection

Implement `refresh(token)` on a token store. Each refresh token belongs to a `family`. On refresh:
* unknown token: return `"invalid"`
* a token already used: revoke every token in its family and return `"reuse detected"`
* otherwise: mark it used, issue a new token in the same family, and return it

Token ids come from a counter (`rt-1`, `rt-2`, ...) for determinism.

```python exercise id=rotation
class TokenStore:
    def __init__(self):
        self.n = 0
        self.tokens = {}          # id -> {"family": str, "used": bool}

    def issue(self, family: str) -> str:
        self.n += 1
        tid = f"rt-{self.n}"
        self.tokens[tid] = {"family": family, "used": False}
        return tid

    def refresh(self, tid: str) -> str:
        # TODO
        return "invalid"

s = TokenStore()
t1 = s.issue("login-A")
t2 = s.refresh(t1)
print(t1, "->", t2)
t3 = s.refresh(t2)
print(t2, "->", t3)
print("attacker replays", t1, "->", s.refresh(t1))
print("victim uses", t3, "->", s.refresh(t3))
print(s.refresh("rt-99"))
```

```text expect id=rotation
rt-1 -> rt-2
rt-2 -> rt-3
attacker replays rt-1 -> reuse detected
victim uses rt-3 -> invalid
invalid
```

```python solution id=rotation
class TokenStore:
    def __init__(self):
        self.n = 0
        self.tokens = {}          # id -> {"family": str, "used": bool}

    def issue(self, family: str) -> str:
        self.n += 1
        tid = f"rt-{self.n}"
        self.tokens[tid] = {"family": family, "used": False}
        return tid

    def refresh(self, tid: str) -> str:
        rec = self.tokens.get(tid)
        if rec is None:
            return "invalid"
        if rec["used"]:
            fam = rec["family"]
            self.tokens = {k: v for k, v in self.tokens.items() if v["family"] != fam}
            return "reuse detected"
        rec["used"] = True
        return self.issue(rec["family"])

s = TokenStore()
t1 = s.issue("login-A")
t2 = s.refresh(t1)
print(t1, "->", t2)
t3 = s.refresh(t2)
print(t2, "->", t3)
print("attacker replays", t1, "->", s.refresh(t1))
print("victim uses", t3, "->", s.refresh(t3))
print(s.refresh("rt-99"))
```

## Interview check

**Q: Why short-lived access tokens plus refresh tokens instead of one long-lived JWT?**
> A JWT cannot be revoked without server state. Keeping access tokens short (minutes) limits the damage of a leak, while the refresh token, checked against a server-side store on every use, gives revocation, rotation and session management, without a DB hit on every API call.

**Q: How do you revoke a JWT before it expires?**
> Keep a denylist of `jti` values (in Redis, with TTL equal to the remaining lifetime), or a per-user "tokens issued before X are invalid" timestamp checked in `get_current_user`. Either adds a lookup, which is the price of revocation. Short lifetimes keep the list small.

**Q: What JWT validation mistakes do you look for in review?**
> `jwt.decode` without `algorithms=[...]` (the alg=none and HS/RS key-confusion attacks), skipping `aud`/`iss` checks, decoding with `verify_signature=False`, weak HS256 secrets, long-lived tokens, secrets or PII in claims, and using python-jose in new code.

**Q: Where should a SPA keep tokens?**
> The access token in memory (lost on reload, then restored by a silent refresh). The refresh token in an HttpOnly, Secure, SameSite cookie limited to the refresh path, with CSRF protection on that endpoint. Avoid localStorage, which any XSS can read. Many teams instead use a backend-for-frontend with server-side sessions.

**Q: HS256 or RS256 for a microservice platform?**
> RS256 or ES256 with the IdP's JWKS. Services hold only public keys, so a compromised service cannot mint tokens, and keys rotate through `kid`. HS256 is fine only when the issuer and the verifier are the same trusted component.
