---
title: "Auth: sessions, JWT and OAuth 2.0 / OIDC"
description: Server sessions vs JWTs, signing and verifying HS256 by hand, the verification checklist, refresh tokens, cookie flags, and the OAuth authorization code flow with PKCE.
minutes: 18
objectives:
  - Compare cookie sessions and JWT access tokens and pick one for a given system
  - Sign and verify an HS256 JWT and list every check verification must do
  - Set cookie flags correctly and explain where tokens should live in a browser app
  - Walk through OAuth 2.0 authorization code + PKCE and what OIDC adds
---

## Explain it like I'm 10

After you log in, a server must remember who you are. A session stores that on the server and gives the browser a cookie with an ID. A JWT is a signed token holding your details that the server checks without looking anything up. OAuth lets you log in through another service, like "Sign in with Google", without giving this app your password.

Think of a cinema. A session is a cloakroom ticket: the number means nothing alone; staff look it up. A JWT is a wristband printed with your seat and a tamper-proof stamp. OAuth is a friend vouching for you at the door.

Example: a JWT has three parts: header, payload { sub: "42", exp: ... }, and signature. Change sub to "1" and the signature no longer matches, so it is rejected. Where the picture stops working: anyone can read a wristband. A JWT payload is encoded, not hidden, so never put secrets in it, and the server, not the token, picks the allowed algorithm.

**Words to know**
- **Session**: server-side login state referenced by a cookie.
- **JWT (JSON Web Token)**: a signed token with claims.
- **HS256**: signing with a shared secret using HMAC-SHA256.
- **Access / refresh token**: short-lived token for requests / longer-lived token to get new ones.
- **Cookie flags**: HttpOnly, Secure and SameSite settings.
- **OAuth 2.0 / OIDC / PKCE**: delegated authorisation / identity layer on top / protection for the code exchange.

## Sessions vs tokens

| | Server session (cookie with an opaque ID) | JWT access token |
|---|---|---|
| State | in Redis/DB, looked up per request | self-contained, signature verified locally |
| Revocation | delete the session: instant | hard: wait for `exp`, or keep a deny-list (state again) |
| Scale-out | needs a shared store (sticky sessions are a smell) | any instance with the key/JWKS can verify |
| Size | ~32 bytes | hundreds of bytes to KB, on every request |
| Best for | browser apps talking to their own backend (BFF) | service-to-service, third-party APIs, mobile |

A pragmatic senior answer for a React/Next.js front end: **the browser holds an `HttpOnly` session cookie to a BFF; the BFF holds OAuth tokens server-side** and calls APIs with short-lived JWTs. No tokens in `localStorage`, where any XSS can read them.

```js
res.cookie("sid", sessionId, {
  httpOnly: true,        // not readable from JS: XSS cannot steal it
  secure: true,          // HTTPS only
  sameSite: "lax",       // not sent on cross-site POSTs: basic CSRF defence ("strict" stricter, "none" needs secure)
  path: "/", maxAge: 8 * 3600_000,
});
```

`SameSite=Lax` blocks most CSRF; add a CSRF token (or require a custom header such as `X-Requested-With`) for state-changing endpoints when you need defence in depth or support `SameSite=None`.

## JWT anatomy

`base64url(header).base64url(payload).base64url(signature)`. The payload is **encoded, not encrypted**: anyone can read it. Never put secrets or PII you would not show the user.

* `HS256`: HMAC-SHA256 with a shared secret. Anyone who can verify can also mint tokens. Fine inside one service.
* `RS256`/`ES256`/`EdDSA`: private key signs (auth server), public key verifies (every API) via a JWKS endpoint with `kid` for rotation. The right choice across services.

### Verification checklist

1. Split into exactly three parts; parse the header.
2. **Pin the algorithm** on the server (`algorithms: ["RS256"]`). Never trust `alg` from the token: `alg: "none"` and RS256→HS256 confusion (verifying an HMAC with the public key as the secret) are classic exploits.
3. Verify the signature with a **constant-time** comparison.
4. Check `exp` (with small clock-skew leeway) and `nbf`.
5. Check `iss` and `aud`: a token for another API must be rejected.
6. Then authorise using `sub`, `scope`/roles.

```js
import { jwtVerify, createRemoteJWKSet } from "jose";
const JWKS = createRemoteJWKSet(new URL("https://auth.acme.dev/.well-known/jwks.json"));
const { payload } = await jwtVerify(token, JWKS, { issuer: "https://auth.acme.dev/", audience: "orders-api", algorithms: ["RS256"] });
```

## HS256 by hand

The cell signs and verifies a JWT. It uses Web Crypto (`crypto.subtle`, available in browsers, workers and Node 19+ as a global) when present, and otherwise a pure-JS SHA-256/HMAC so the result is identical everywhere. Times are fixed numbers to keep output deterministic.

```js setup
function sha256(bytes) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const len = bytes.length, total = Math.ceil((len + 9) / 64) * 64, m = new Uint8Array(total);
  m.set(bytes); m[len] = 0x80; const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(len / 0x20000000)); dv.setUint32(total - 4, (len * 8) >>> 0);
  const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i-15],7) ^ r(w[i-15],18) ^ (w[i-15] >>> 3), s1 = r(w[i-2],17) ^ r(w[i-2],19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32); const odv = new DataView(out.buffer); H.forEach((x, i) => odv.setUint32(i * 4, x)); return out;
}
async function hmacSha256(keyBytes, msgBytes) {
  if (globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return new Uint8Array(await crypto.subtle.sign("HMAC", key, msgBytes));
  }
  let k = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes;
  const k0 = new Uint8Array(64); k0.set(k);
  const ipad = k0.map(b => b ^ 0x36), opad = k0.map(b => b ^ 0x5c);
  const inner = sha256(new Uint8Array([...ipad, ...msgBytes]));
  return sha256(new Uint8Array([...opad, ...inner]));
}
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : "") + (i + 2 < bytes.length ? B64[n & 63] : "");
  }
  return s;
}
function b64urlDecode(str) {
  const bytes = []; let bits = 0, acc = 0;
  for (const ch of str) { acc = (acc << 6) | B64.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); } }
  return new Uint8Array(bytes);
}
const te = new TextEncoder(), td = new TextDecoder();
function timingSafeEqual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function signHS256(payload, secret) {
  const data = b64url(te.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))) + "." + b64url(te.encode(JSON.stringify(payload)));
  return data + "." + b64url(await hmacSha256(te.encode(secret), te.encode(data)));
}
```

```js run
const secret = "dev-only-secret-change-me";
const token = await signHS256({ sub: "u1", aud: "orders-api", iat: 1700000000, exp: 1700000900 }, secret);
console.log(token);
const [h, p] = token.split(".");
console.log(JSON.parse(td.decode(b64urlDecode(h))), JSON.parse(td.decode(b64urlDecode(p))));
// Sanity check against the RFC 4231 HMAC-SHA256 test case 2:
const tc = await hmacSha256(te.encode("Jefe"), te.encode("what do ya want for nothing?"));
console.log([...tc].map(b => b.toString(16).padStart(2, "0")).join("").startsWith("5bdcc146bf60754e6a042426089575c7") ? "RFC 4231 vector OK" : "MISMATCH");
```

```js exercise id=jwt-verify
// Implement verifyHS256(token, secret, { audience, now }) returning either
// { valid: true, sub } or { valid: false, reason } with reason one of:
// "malformed", "alg not allowed", "bad signature", "expired", "wrong audience".
// Check in that order. Helpers from the hidden setup are available:
// signHS256, hmacSha256, b64url, b64urlDecode, te, td, timingSafeEqual.
async function verifyHS256(token, secret, { audience, now }) {
  // TODO
  return { valid: false, reason: "malformed" };
}
const secret = "s3cret";
const good = await signHS256({ sub: "u1", aud: "orders-api", exp: 2000 }, secret);
const parts = good.split(".");
const noneAlg = b64url(te.encode(JSON.stringify({ alg: "none", typ: "JWT" }))) + "." + parts[1] + ".";
const tampered = parts[0] + "." + b64url(te.encode(JSON.stringify({ sub: "admin", aud: "orders-api", exp: 2000 }))) + "." + parts[2];
const opts = { audience: "orders-api", now: 1000 };
for (const [name, t, o] of [["good", good, opts], ["garbage", "abc", opts], ["alg none", noneAlg, opts],
  ["tampered", tampered, opts], ["expired", good, { ...opts, now: 2001 }], ["other api", good, { ...opts, audience: "billing" }]])
  console.log(name.padEnd(9), JSON.stringify(await verifyHS256(t, secret, o)));
```

```text expect id=jwt-verify
good      {"valid":true,"sub":"u1"}
garbage   {"valid":false,"reason":"malformed"}
alg none  {"valid":false,"reason":"alg not allowed"}
tampered  {"valid":false,"reason":"bad signature"}
expired   {"valid":false,"reason":"expired"}
other api {"valid":false,"reason":"wrong audience"}
```

```js solution id=jwt-verify
async function verifyHS256(token, secret, { audience, now }) {
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, reason: "malformed" };
  let header, payload;
  try { header = JSON.parse(td.decode(b64urlDecode(parts[0]))); payload = JSON.parse(td.decode(b64urlDecode(parts[1]))); }
  catch { return { valid: false, reason: "malformed" }; }
  if (header.alg !== "HS256") return { valid: false, reason: "alg not allowed" };   // pinned, never taken from the token
  const expected = b64url(await hmacSha256(te.encode(secret), te.encode(parts[0] + "." + parts[1])));
  if (!timingSafeEqual(expected, parts[2])) return { valid: false, reason: "bad signature" };
  if (typeof payload.exp !== "number" || now >= payload.exp) return { valid: false, reason: "expired" };
  if (payload.aud !== audience) return { valid: false, reason: "wrong audience" };
  return { valid: true, sub: payload.sub };
}
const secret = "s3cret";
const good = await signHS256({ sub: "u1", aud: "orders-api", exp: 2000 }, secret);
const parts = good.split(".");
const noneAlg = b64url(te.encode(JSON.stringify({ alg: "none", typ: "JWT" }))) + "." + parts[1] + ".";
const tampered = parts[0] + "." + b64url(te.encode(JSON.stringify({ sub: "admin", aud: "orders-api", exp: 2000 }))) + "." + parts[2];
const opts = { audience: "orders-api", now: 1000 };
for (const [name, t, o] of [["good", good, opts], ["garbage", "abc", opts], ["alg none", noneAlg, opts],
  ["tampered", tampered, opts], ["expired", good, { ...opts, now: 2001 }], ["other api", good, { ...opts, audience: "billing" }]])
  console.log(name.padEnd(9), JSON.stringify(await verifyHS256(t, secret, o)));
```

## Access and refresh tokens

Short-lived access tokens (5-15 min) limit the damage of theft and approximate revocation. A long-lived **refresh token** (stored server-side in the BFF, or in an `HttpOnly` cookie scoped to the refresh path) gets new access tokens. **Rotate** refresh tokens on every use and treat reuse of an old one as theft: revoke the whole family.

## OAuth 2.0 and OIDC

OAuth 2.0 is **delegated authorisation** (an app gets a token to call an API on a user's behalf). **OpenID Connect** adds **authentication** on top: an `id_token` (a JWT about the user), the `openid` scope, `/userinfo` and discovery (`/.well-known/openid-configuration`).

Authorization code flow with **PKCE** (the only flow you should use for user login, for SPAs, mobile and server apps alike; implicit and password grants are deprecated in OAuth 2.1):

```text
Browser            BFF / client app                 Authorization server (Keycloak, Entra ID, Okta, Auth0)
  │ GET /login ───────►│ make code_verifier (random), code_challenge = b64url(SHA256(verifier)), state, nonce
  │◄── 302 /authorize?response_type=code&client_id&redirect_uri&scope=openid profile&code_challenge&state ──
  │ ── user logs in, consents ───────────────────────────────────────────────────►│
  │◄── 302 redirect_uri?code=abc&state=... ───────────────────────────────────────│
  │ GET /callback?code ►│ check state; POST /token {code, code_verifier, client_secret?} ─►│
  │                     │◄── { access_token, id_token, refresh_token } ─────────────────────│
  │◄─ Set-Cookie sid ───│ verify id_token (iss, aud, nonce, signature via JWKS), create session
```

PKCE stops an intercepted `code` from being redeemed by anyone without the verifier. `state` stops login CSRF; `nonce` binds the id_token to this login. Machine-to-machine calls use the **client credentials** grant.

Password storage when you do own credentials: `argon2id` (or `scrypt`/`bcrypt` with cost tuned to ~100 ms+), never fast hashes; run them async (thread pool) and remember the pool limit from module 02.

## Interview check

**Q: JWT or sessions for a React app with its own backend?**
> Sessions in an `HttpOnly`, `Secure`, `SameSite` cookie, ideally via a BFF that holds the OAuth tokens server-side. Instant revocation, no token exposure to XSS. JWTs shine for service-to-service and third-party API access.

**Q: What must JWT verification check?**
> Structure, a server-pinned algorithm (reject `none` and alg confusion), the signature in constant time, `exp`/`nbf` with small skew, `iss` and `aud`, then authorisation claims. Use a maintained library (`jose`) with explicit options.

**Q: HS256 vs RS256?**
> HS256 uses one shared secret for signing and verifying, so every verifier can forge tokens. RS256/ES256 sign with a private key and verify with a public key distributed via JWKS with key IDs, which is what you want across many services.

**Q: Where should a SPA store tokens?**
> Ideally nowhere: use a BFF and an HttpOnly cookie. If the SPA must hold an access token, keep it in memory only, short-lived, with refresh handled via an HttpOnly cookie; never `localStorage` (readable by any XSS).

**Q: What is PKCE and why is it needed?**
> Proof Key for Code Exchange: the client sends a hash of a random verifier with the authorize request and the verifier itself when redeeming the code, so a stolen authorization code is useless. Required for public clients and recommended for all in OAuth 2.1.
