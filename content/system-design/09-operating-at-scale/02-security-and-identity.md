---
title: Security - authn, authz, OAuth2/OIDC, JWT, mTLS and zero trust
description: Authentication vs authorization, OAuth 2 flows with PKCE, OpenID Connect, JWT validation and pitfalls, mTLS between services and zero-trust principles.
minutes: 17
objectives:
  - Distinguish authentication, authorization, OAuth 2 and OpenID Connect
  - Validate a JWT correctly and explain revocation trade-offs
  - Secure service-to-service traffic with mTLS and zero-trust policies
---

## Explain it like I'm 10

Security in a big system means checking who someone is, deciding what they may do, and keeping messages between services private. This lesson covers the common building blocks: OAuth, OpenID Connect, JWTs, mTLS and the "trust nobody by default" approach.

Think of a theme park. At the gate they check your ID (authentication). Your wristband colour decides which rides you can use (authorization). A wristband is quick to check without phoning the office (a JWT), but if you lose it, it keeps working until it expires, so bands only last a day. Staff between buildings also show badges to each other (mTLS), even inside the park (zero trust).

Tiny example: Lee is a viewer, so he can read doc 5. He owns doc 9, so he may also edit or delete doc 9. An admin can do anything.

Words to know:
- **Authentication**: proving who you are.
- **Authorization**: deciding what you are allowed to do.
- **RBAC**: permissions based on roles like admin or viewer.
- **OAuth 2**: a way for an app to get a token to act on your behalf.
- **OpenID Connect**: a layer on OAuth that tells the app who logged in.
- **PKCE**: an extra secret-check that protects the OAuth login code from being stolen.
- **JWT**: a signed token carrying claims that servers can verify locally.
- **mTLS**: both sides prove identity with certificates.
- **Zero trust**: never trust a request just because of where on the network it came from.

## Authn vs authz

- **Authentication:** who are you? (password + MFA, passkeys/WebAuthn, SSO).
- **Authorization:** what may you do? Models: RBAC (roles), ABAC (attributes), ReBAC (relationships, Google Zanzibar; OpenFGA, SpiceDB). Enforce in the service that owns the data, not only at the gateway.

## OAuth 2 and OIDC

OAuth 2 (RFC 6749) is **delegated authorization**: a client gets an **access token** to call an API on a user's behalf. **OpenID Connect** adds authentication: an **ID token** (a JWT about the user) and a userinfo endpoint.

```text
Authorization Code + PKCE (the flow for SPAs, mobile and server apps)
1 app creates code_verifier, sends code_challenge = BASE64URL(SHA256(verifier))
2 browser -> /authorize?response_type=code&client_id&redirect_uri&scope=openid profile&state&code_challenge
3 user logs in at the IdP -> redirect back with ?code=...&state=...
4 app -> POST /token {code, code_verifier}  -> {access_token, id_token, refresh_token}
5 app -> API with Authorization: Bearer <access_token>
```

The OAuth 2.0 Security BCP (RFC 9700, 2025) deprecates the implicit flow and password grant; use Authorization Code with PKCE. Machine-to-machine uses **client credentials**.

For SPAs, the safest pattern is often a **BFF** that does the OAuth flow server-side and gives the browser an `HttpOnly; Secure; SameSite` session cookie, so tokens never touch JavaScript (XSS cannot steal them).

## JWT

`header.payload.signature`, base64url-encoded. Validate: signature with the expected algorithm (reject `alg: none`, never let the token choose the key type), `iss`, `aud`, `exp`/`nbf` with small clock skew, and key from the IdP's JWKS by `kid`.

Trade-off: JWTs are verified locally (no lookup, scales), but **cannot be revoked** before `exp` without extra state. Use short-lived access tokens (5-15 min) + refresh tokens with rotation, or a denylist of `jti` for emergencies. Opaque tokens + introspection are revocable but need a lookup.

```js run
// Claim validation logic only (signature verification needs crypto.subtle; omitted here).
// Tiny base64url codec (ASCII only) so the cell runs anywhere, even without btoa/atob.
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const enc = str => { let out = "", bits = 0, n = 0; for (const c of str) { n = (n << 8) | c.charCodeAt(0); bits += 8; while (bits >= 6) { bits -= 6; out += A[(n >> bits) & 63]; } } if (bits) out += A[(n << (6 - bits)) & 63]; return out; };
const dec = b => { let out = "", bits = 0, n = 0; for (const c of b) { n = (n << 6) | A.indexOf(c); bits += 6; if (bits >= 8) { bits -= 8; out += String.fromCharCode((n >> bits) & 255); } } return out; };
const b64url = o => enc(JSON.stringify(o));
const parse = t => JSON.parse(dec(t.split(".")[1]));
function validate(token, { now, iss, aud, skew = 60 }) {
  const [h] = token.split(".");
  const header = JSON.parse(dec(h));
  if (header.alg !== "RS256") return "bad alg " + header.alg;
  const c = parse(token);
  if (c.iss !== iss) return "bad iss";
  if (![].concat(c.aud).includes(aud)) return "bad aud";
  if (now > c.exp + skew) return "expired";
  if (c.nbf && now + skew < c.nbf) return "not yet valid";
  return "claims ok (now verify signature with JWKS key " + header.kid + ")";
}
const mk = (hdr, claims) => `${b64url(hdr)}.${b64url(claims)}.sig`;
const opts = { now: 1000, iss: "https://idp.example.com", aud: "orders-api" };
console.log(validate(mk({ alg: "RS256", kid: "k1" }, { iss: opts.iss, aud: "orders-api", exp: 1500 }), opts));
console.log(validate(mk({ alg: "none" }, { iss: opts.iss, aud: "orders-api", exp: 1500 }), opts));
console.log(validate(mk({ alg: "RS256", kid: "k1" }, { iss: opts.iss, aud: "billing-api", exp: 1500 }), opts));
console.log(validate(mk({ alg: "RS256", kid: "k1" }, { iss: opts.iss, aud: "orders-api", exp: 900 }), opts));
```

## mTLS and zero trust

- **mTLS:** both sides present certificates; the server verifies the client's identity. Service meshes (Istio, Linkerd) issue short-lived workload certificates (SPIFFE IDs like `spiffe://cluster.local/ns/shop/sa/orders`) and rotate them automatically.
- **Zero trust** (NIST SP 800-207): no implicit trust from network location; authenticate and authorize every request, least privilege, assume breach, continuous verification. In practice: mTLS identity + authorization policies per service, short-lived credentials, device posture for users.

```yaml
# Istio: only the checkout service account may call payments
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: { name: payments-allow-checkout, namespace: shop }
spec:
  selector: { matchLabels: { app: payments } }
  action: ALLOW
  rules:
    - from: [{ source: { principals: ["cluster.local/ns/shop/sa/checkout"] } }]
```

Other essentials: secrets in a vault (not env files in git), encryption at rest and in transit, OWASP Top 10 (injection, broken access control is #1 in the 2021 list), CSRF protection for cookie auth, CSP for XSS, rate limiting login.

## Exercise: RBAC with ownership

Implement `can(user, action, doc)`: `admin` can do anything; `editor` can `read` and `write` any doc; `viewer` can `read`; any user can `write` or `delete` a doc they own. Print the decisions.

```js exercise id=sd-rbac
function can(user, action, doc) {
  // TODO
  return false;
}
const doc = { id: "d1", owner: "u2" };
const checks = [
  [{ id: "u1", role: "viewer" }, "read"], [{ id: "u1", role: "viewer" }, "write"],
  [{ id: "u2", role: "viewer" }, "delete"], [{ id: "u3", role: "editor" }, "delete"],
  [{ id: "u4", role: "admin" }, "delete"],
];
for (const [u, a] of checks) console.log(u.id, u.role, a, can(u, a, doc));
```

```text expect id=sd-rbac
u1 viewer read true
u1 viewer write false
u2 viewer delete true
u3 editor delete false
u4 admin delete true
```

```js solution id=sd-rbac
function can(user, action, doc) {
  if (user.role === "admin") return true;
  if (doc.owner === user.id && (action === "write" || action === "delete")) return true;
  const perms = { editor: ["read", "write"], viewer: ["read"] };
  return (perms[user.role] || []).includes(action);
}
const doc = { id: "d1", owner: "u2" };
const checks = [
  [{ id: "u1", role: "viewer" }, "read"], [{ id: "u1", role: "viewer" }, "write"],
  [{ id: "u2", role: "viewer" }, "delete"], [{ id: "u3", role: "editor" }, "delete"],
  [{ id: "u4", role: "admin" }, "delete"],
];
for (const [u, a] of checks) console.log(u.id, u.role, a, can(u, a, doc));
```

## Interview check

**Q: OAuth 2 vs OpenID Connect?**
> OAuth 2 delegates authorization: access tokens for APIs, it says nothing standard about who the user is. OIDC is an identity layer on top: ID token (JWT with `sub`, `iss`, `aud`), userinfo, discovery and standard scopes.

**Q: Why PKCE?**
> It binds the authorization code to the client instance that started the flow, so an intercepted code cannot be exchanged without the code_verifier. Required for public clients and recommended for all.

**Q: Where should a SPA keep tokens?**
> Preferably nowhere: use a BFF with an HttpOnly, Secure, SameSite cookie session. If tokens must be in the browser, keep them in memory, short-lived, with refresh token rotation, never in localStorage.

**Q: How do you revoke a JWT?**
> You cannot change a signed token, so keep access tokens short-lived and revoke the refresh token; for emergencies keep a denylist of `jti` or rotate signing keys. Or use opaque tokens with introspection.

**Q: What does zero trust mean for services in Kubernetes?**
> Every call is authenticated (mTLS workload identity) and authorized by policy, network location grants nothing, NetworkPolicies default-deny, credentials are short-lived and least privilege.
