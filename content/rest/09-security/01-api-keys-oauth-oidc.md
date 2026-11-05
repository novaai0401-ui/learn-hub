---
title: API keys, OAuth 2.0 and OpenID Connect
description: Authentication vs authorization, API keys done safely (prefixes, hashing, rotation), the OAuth 2.0 roles and flows that remain in OAuth 2.1 (authorization code + PKCE, client credentials, device code, refresh), OIDC ID tokens, and PKCE computed from scratch.
minutes: 20
objectives:
  - Pick the right credential and OAuth flow for each client type
  - Store and rotate API keys safely
  - Compute and verify a PKCE S256 challenge
---

## Explain it like I'm 10

APIs need to know who is calling (authentication) and what they may do (authorization). API keys are simple secrets for programs. OAuth lets a user give an app limited access without sharing their password. OpenID Connect adds a standard way to learn who the user is.

Think of a hotel. An API key is like a staff badge. OAuth is like the front desk giving you a key card that opens only your room and the gym, for three days, without you ever seeing the master key. OpenID Connect is the desk also handing you a signed card saying "this guest is Ana Smith".

Tiny example: an app sends the user to sign in, gets back a short code, and swaps it for an access token. PKCE adds a secret the app made up at the start, so a stolen code is useless to anyone else.

Words to know:
- **Authentication (AuthN)**: proving who you are.
- **Authorization (AuthZ)**: deciding what you may do.
- **API key**: a secret string that identifies a calling program.
- **OAuth 2.0 / 2.1**: standards for granting limited access with tokens.
- **Access token / refresh token**: a short-lived pass, and a longer-lived way to get a new one.
- **Authorization code + PKCE**: the main OAuth flow for apps, protected by a one-time secret.
- **Client credentials / device code**: flows for server-to-server use and for devices like TVs.
- **OIDC ID token**: a signed statement about who the user is.

## AuthN vs AuthZ

* **Authentication**: who is calling? (API key, OAuth access token, mTLS certificate, session cookie)
* **Authorization**: may this caller do *this* to *this object*? (scopes, roles, ownership: modules 09/02 and 09/05)

## API keys

Good for server-to-server calls identifying a *project or account*, not a user. Do them properly:
* High entropy (at least 128 bits), with a recognisable **prefix** (`sk_live_`, `ghp_`) so secret scanners
  (GitHub push protection) can detect leaks.
* Store only a **hash** (SHA-256 is fine for high-entropy random keys; no need for bcrypt), and show the
  key once at creation. Keep a short non-secret prefix for display ("sk_live_...4f2a").
* Send in a header (`Authorization: Bearer ...` or `X-API-Key`), never in the URL.
* Support several active keys per account for **zero-downtime rotation**, scoping (read-only keys,
  restricted keys), expiry and last-used timestamps.

```python run
import hashlib, hmac, secrets

def new_key(env="live"):
    raw = f"sk_{env}_" + secrets.token_urlsafe(32)
    return raw, hashlib.sha256(raw.encode()).hexdigest()

DB = {}                                                    # hash -> account
raw, digest = new_key()
DB[digest] = {"account": "acct_1", "scopes": ["charges:read"], "display": raw[:8] + "..." + raw[-4:]}

def authenticate(presented):
    digest = hashlib.sha256(presented.encode()).hexdigest()
    for stored, row in DB.items():                         # real code: indexed lookup by digest
        if hmac.compare_digest(stored, digest):
            return row["account"]
    return None

print(authenticate(raw), authenticate("sk_live_guess"), raw.startswith("sk_live_"), len(raw) > 40)
```

## OAuth 2.0 in one page

Roles: **resource owner** (user), **client** (the app), **authorization server** (issues tokens: Auth0,
Okta, Keycloak, Entra ID, Cognito), **resource server** (your API, validates tokens).

| Flow | Client | Notes |
|---|---|---|
| Authorization code + **PKCE** | web apps, SPAs, mobile, CLIs | the default for anything with a user. PKCE now recommended for all clients (OAuth 2.1, RFC 9700 BCP) |
| Client credentials | service-to-service, no user | client authenticates with a secret or private-key JWT / mTLS |
| Device authorization (RFC 8628) | TVs, CLIs without a browser | user approves on another device |
| Refresh token | any | rotate refresh tokens for public clients; detect reuse |
| ~~Implicit~~, ~~password (ROPC)~~ | | removed in OAuth 2.1: tokens in URLs, apps handling passwords |

```text
1. Client creates code_verifier (random), code_challenge = BASE64URL(SHA256(verifier))
2. Browser -> /authorize?response_type=code&client_id=..&redirect_uri=..&scope=orders:read
               &state=xyz&code_challenge=..&code_challenge_method=S256
3. User logs in and consents; AS redirects to redirect_uri?code=abc&state=xyz   (check state!)
4. Client -> POST /token  grant_type=authorization_code&code=abc&code_verifier=..&redirect_uri=..
5. AS checks SHA256(verifier) == challenge -> {access_token, refresh_token, id_token, expires_in}
6. Client -> GET /orders  Authorization: Bearer <access_token>
```

PKCE stops a stolen authorization code (from a malicious app or logs) being exchanged, because the thief
does not have the verifier. `state` (or the OIDC `nonce`) stops CSRF/login injection.

```python run
import base64, hashlib

def challenge(verifier: str) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).decode().rstrip("=")

# Test vector from RFC 7636 appendix B
v = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
print(challenge(v))
print(challenge(v) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
```

## OpenID Connect

OIDC is an identity layer **on top of** OAuth 2.0. Add `scope=openid profile email` and the token
response includes an **ID token**: a JWT *for the client* describing the user (`sub`, `iss`, `aud` = client
id, `exp`, `nonce`). Discovery at `/.well-known/openid-configuration`, keys at `jwks_uri`.

* ID token: proves authentication to the **client**. Never send it to APIs as an access token.
* Access token: authorises calls to the **resource server** (`aud` = your API). Opaque (validate via
  introspection, RFC 7662) or JWT (validate locally, RFC 9068 profile).

For browser apps, the current recommendation is a **BFF** that does the OAuth flow server-side and keeps
tokens out of JavaScript, giving the browser an HttpOnly session cookie (module 12).

## Exercise: verify a PKCE exchange

Write `verify_pkce(verifier, stored_challenge, method)`: for `S256` compare `challenge(verifier)` with the
stored value using `hmac.compare_digest`; reject `plain` (return False, since S256 is mandatory for
clients that can do it); also reject verifiers shorter than 43 or longer than 128 characters (RFC 7636).

```python exercise id=pkce
import base64, hashlib, hmac

def challenge(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).decode().rstrip("=")

def verify_pkce(verifier, stored_challenge, method):
    # TODO
    return True

good = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
ch = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
print(verify_pkce(good, ch, "S256"))
print(verify_pkce(good[:-1] + "Y", ch, "S256"))
print(verify_pkce(good, good, "plain"))
print(verify_pkce("short", challenge("short"), "S256"))
```

```text expect id=pkce
True
False
False
False
```

```python solution id=pkce
import base64, hashlib, hmac

def challenge(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).decode().rstrip("=")

def verify_pkce(verifier, stored_challenge, method):
    if method != "S256":
        return False
    if not 43 <= len(verifier) <= 128:
        return False
    return hmac.compare_digest(challenge(verifier), stored_challenge)

good = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
ch = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
print(verify_pkce(good, ch, "S256"))
print(verify_pkce(good[:-1] + "Y", ch, "S256"))
print(verify_pkce(good, good, "plain"))
print(verify_pkce("short", challenge("short"), "S256"))
```

## Exercise: an API key store with rotation

Implement `KeyStore`: `add(raw, account, expires_at=None)` stores only `sha256(raw)` as the dict key, with
the account, expiry, a `revoked` flag and a display string `raw[:8] + "..." + raw[-4:]`;
`authenticate(presented, now)` returns the account, or `"unknown"`, `"revoked"` or `"expired"`
(`now >= expires_at`); `revoke(raw)`; `displays()` returns the sorted display strings. Two keys may be active
for one account at once: that overlap is what makes rotation zero-downtime.

```python exercise id=apikeys
import hashlib

class KeyStore:
    def __init__(self):
        self.rows = {}

    def add(self, raw, account, expires_at=None):
        pass  # TODO

    def authenticate(self, presented, now):
        return "unknown"  # TODO

    def revoke(self, raw):
        pass  # TODO

    def displays(self):
        return []  # TODO

s = KeyStore()
s.add("sk_live_AAAA1111", "acct_1", expires_at=100)      # old key, retiring
s.add("sk_live_BBBB2222", "acct_1")                      # new key, deployed alongside
print(s.authenticate("sk_live_AAAA1111", 50), s.authenticate("sk_live_BBBB2222", 50))
print(s.authenticate("sk_live_AAAA1111", 150), s.authenticate("sk_test_nope", 50))
s.revoke("sk_live_BBBB2222")
print(s.authenticate("sk_live_BBBB2222", 50))
print(s.displays(), any("AAAA" in k for k in s.rows))
```

```text expect id=apikeys
acct_1 acct_1
expired unknown
revoked
['sk_live_...1111', 'sk_live_...2222'] False
```

```python solution id=apikeys
import hashlib

def digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()

class KeyStore:
    def __init__(self):
        self.rows = {}

    def add(self, raw, account, expires_at=None):
        self.rows[digest(raw)] = {"account": account, "expires_at": expires_at, "revoked": False,
                                  "display": raw[:8] + "..." + raw[-4:]}

    def authenticate(self, presented, now):
        row = self.rows.get(digest(presented))          # an indexed lookup by hash, not a scan
        if row is None:
            return "unknown"
        if row["revoked"]:
            return "revoked"
        if row["expires_at"] is not None and now >= row["expires_at"]:
            return "expired"
        return row["account"]

    def revoke(self, raw):
        self.rows[digest(raw)]["revoked"] = True

    def displays(self):
        return sorted(r["display"] for r in self.rows.values())

s = KeyStore()
s.add("sk_live_AAAA1111", "acct_1", expires_at=100)
s.add("sk_live_BBBB2222", "acct_1")
print(s.authenticate("sk_live_AAAA1111", 50), s.authenticate("sk_live_BBBB2222", 50))
print(s.authenticate("sk_live_AAAA1111", 150), s.authenticate("sk_test_nope", 50))
s.revoke("sk_live_BBBB2222")
print(s.authenticate("sk_live_BBBB2222", 50))
print(s.displays(), any("AAAA" in k for k in s.rows))
```

Looking the row up *by its hash* is both the fast path and the constant-time-enough path: the attacker
never gets a byte-by-byte comparison against a stored secret. A real store also records `last_used_at`
(so you can tell customers which old key is still in use before you revoke it) and the key's scopes.

## Interview check

**Q: API keys vs OAuth tokens?**
> API keys identify a project/account for server-to-server use: simple, long-lived, no user delegation. OAuth access tokens are short-lived, scoped, issued for a user or client by an authorization server, and support delegation, consent and revocation. Use OAuth when users grant third parties access.

**Q: Which OAuth flow for a SPA, a mobile app, a backend job, a smart TV?**
> SPA and mobile: authorization code + PKCE (for SPAs ideally via a BFF). Backend job: client credentials. TV/CLI without a browser: device authorization grant. Implicit and password grants are deprecated and removed in OAuth 2.1.

**Q: What does PKCE protect against?**
> Interception of the authorization code: the client sends a hash of a secret verifier in the authorize request and the verifier in the token request, so a stolen code is useless without the verifier.

**Q: OAuth vs OIDC?**
> OAuth 2.0 is delegated authorization (access tokens for APIs). OIDC adds authentication: an ID token (JWT) telling the client who the user is, a userinfo endpoint and discovery. Do not use ID tokens to call APIs.

**Q: How do you store API keys?**
> Generate high-entropy keys with a prefix, show once, store only a hash (SHA-256 suffices for random keys) plus a display prefix, compare in constant time, support multiple active keys for rotation, scopes, expiry and last-used tracking.
