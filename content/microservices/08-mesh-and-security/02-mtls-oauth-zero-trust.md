---
title: mTLS, OAuth and zero trust
description: Workload identity, token flows, JWT validation and authorisation layers.
minutes: 15
objectives:
  - Explain mTLS and SPIFFE identity
  - Pick an OAuth flow
  - Validate a token correctly
---

## Explain it like I'm 10

Zero trust means never trusting a request just because it comes from inside your network. Every service proves who it is, every call carries proof of who the user is, and every service checks permissions.

Think of a school where being inside the building is not enough to enter any room. Each teacher has a staff badge (workload identity), each pupil carries a pass saying what they may do today (a token), and every door has a reader that checks both.

Tiny example: Orders calls Payments over mTLS, so Payments knows the caller is the Orders workload. The call also carries the user's JWT. Payments checks the signature, issuer, audience and expiry, then checks that this user may pay for this order. A gateway checks coarse rules, and the service checks fine-grained ones.

Words to know:
- **Zero trust**: verify every request, regardless of network location.
- **Workload identity**: a cryptographic identity for a service, such as SPIFFE.
- **mTLS**: both sides authenticate with certificates.
- **OAuth token flow**: how a user's or service's access token is obtained and passed.
- **Token exchange**: swapping one token for another with a narrower audience.
- **JWT validation**: checking a token's signature, issuer, audience and expiry.
- **Authorisation layers**: checks at the edge, the service and the data.

## Zero trust

Never trust by network location (NIST SP 800-207): authenticate and authorise each request, least privilege, assume breach.

**mTLS:** both sides present certificates. It proves workload identity and encrypts. SPIFFE IDs like `spiffe://cluster.local/ns/shop/sa/orders` name workloads; meshes rotate short-lived certs automatically. In Istio, `PeerAuthentication` STRICT refuses plaintext.

**OAuth 2.x:** user-facing apps use Authorization Code with PKCE. Service-to-service uses Client Credentials. Token Exchange (RFC 8693) lets a service act for a user with a narrower token. OIDC adds identity.

**Token validation:** check signature with a fixed algorithm list (never trust `alg: none`), `exp`, `iss`, `aud`. Fetch keys from JWKS with caching. Short TTLs, since JWTs cannot be revoked without extra state.

Layers: mTLS (who is the workload), JWT (who is the user), policy (may they), for example OPA.

```python run
import hmac, hashlib, base64, json
key = b"demo-only"
def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def sign(claims):
    body = b64(json.dumps(claims, sort_keys=True).encode())
    return body + "." + b64(hmac.new(key, body.encode(), hashlib.sha256).digest())
def verify(tok, aud, now):
    body, sig = tok.split(".")
    good = b64(hmac.new(key, body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, good):
        return "bad signature"
    c = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    if c["exp"] <= now:
        return "expired"
    return "ok" if c["aud"] == aud else "wrong audience"
t = sign({"aud": "orders", "exp": 100})
print(verify(t, "orders", 50))
print(verify(t, "orders", 200))
print(verify(t, "pay", 50))
print(verify(t[:-2] + "xx", "orders", 50))
```

This is a simplified HS256-style token, without a real JWT header. Real systems use asymmetric RS256 or ES256 so services hold only the public key.

```python exercise id=policy
# Allow only if the workload is in the allow list AND the token has the scope.
allow = {"spiffe://c/ns/shop/sa/web"}
def ok(workload, scopes, need):
    return True
print(ok("spiffe://c/ns/shop/sa/web", ["orders:read"], "orders:read"))
print(ok("spiffe://c/ns/shop/sa/ads", ["orders:read"], "orders:read"))
print(ok("spiffe://c/ns/shop/sa/web", [], "orders:read"))
```
```text expect id=policy
True
False
False
```
```python solution id=policy
allow = {"spiffe://c/ns/shop/sa/web"}
def ok(workload, scopes, need):
    return workload in allow and need in scopes
print(ok("spiffe://c/ns/shop/sa/web", ["orders:read"], "orders:read"))
print(ok("spiffe://c/ns/shop/sa/ads", ["orders:read"], "orders:read"))
print(ok("spiffe://c/ns/shop/sa/web", [], "orders:read"))
```

## Production

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: shop }
spec: { mtls: { mode: STRICT } }
```

**TypeScript (jose)**
```ts
const JWKS = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
const { payload } = await jwtVerify(token, JWKS, { issuer, audience: "orders", algorithms: ["RS256"] });
```
**Java (Spring Security)**
```yaml
spring.security.oauth2.resourceserver.jwt.issuer-uri: https://idp.example.com
spring.security.oauth2.resourceserver.jwt.audiences: orders
```
**Python (FastAPI, PyJWT)**
```python
key = PyJWKClient(jwks_url).get_signing_key_from_jwt(token).key
claims = jwt.decode(token, key, algorithms=["RS256"], audience="orders", issuer=ISS)
```
**Go (golang-jwt)**
```go
tok, err := jwt.Parse(raw, keyfunc, jwt.WithValidMethods([]string{"RS256"}),
    jwt.WithAudience("orders"), jwt.WithIssuer(iss), jwt.WithExpirationRequired())
```

## Interview check

**Q: Why mTLS if we have JWTs?**
> Different identities: mTLS authenticates the workload and encrypts, JWT carries the user. Sender-constrained tokens (mTLS-bound, RFC 8705, or DPoP, RFC 9449) also make a stolen token useless without the key.

**Q: Forwarding the user's token downstream?**
> It over-grants and aud may not match. Use token exchange for a narrow token.

**Q: How do you revoke a JWT?**
> Short expiry and refresh tokens, or a deny-list for urgent cases.

**Q: Where do secrets live?**
> Vault or a cloud manager, short-lived, never in images.

**Q: What is the confused deputy issue?**
> A service with privileges is tricked into acting for a caller. Check the original user's rights, not only the caller service.
