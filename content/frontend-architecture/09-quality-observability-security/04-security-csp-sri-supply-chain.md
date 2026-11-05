---
title: "Security architecture: CSP rollout, SRI and the supply chain"
description: Rolling out a strict nonce-based CSP on a large app with report-only mode, Trusted Types, Subresource Integrity for third-party and CDN assets, and defending the npm supply chain (lockfiles, install scripts, dependency confusion, provenance, SBOMs).
minutes: 18
objectives:
  - Plan a CSP rollout from report-only to enforced strict CSP with nonces and strict-dynamic
  - Evaluate whether a resource load is allowed by a policy
  - Apply SRI correctly and know where it does not fit
  - Defend the dependency supply chain with policy and tooling
---

## Explain it like I'm 10

This lesson covers three security tools. A Content Security Policy tells the browser which scripts are allowed to run. Subresource Integrity checks that a downloaded file has not been changed. Supply-chain security protects you from bad code in the packages you install.

**Picture it:** a party with a guest list at the door: only guests with a stamped ticket get in (CSP with nonces). Each pizza delivered has a seal, and you check the seal matches what you ordered (SRI). And you check that the bakery you buy from is the real one, not a copy with a similar name (supply chain).

**Tiny example:** the server adds a random nonce like `abc123` to the CSP header and to each allowed script tag. An injected script without it is blocked. You first switch on report-only mode, which logs violations without blocking, fix them, then enforce.

**Words to know:**
- **CSP**: Content Security Policy, a header limiting what can run.
- **Nonce**: a random one-time value marking allowed scripts.
- **Report-only**: logs violations without blocking.
- **Trusted Types**: browser rules preventing unsafe strings reaching dangerous APIs.
- **SRI**: Subresource Integrity, a hash attribute checked on download.
- **Supply chain**: the packages and tools your code depends on.
- **Dependency confusion**: a fake public package with your private package's name.
- **SBOM**: software bill of materials, a list of all components.

XSS, CSRF, CORS and CSP fundamentals are in the JavaScript track's *Web security* lesson. This lesson is about rolling those defences out across a platform.

## Strict CSP

Allow-list CSPs (`script-src 'self' cdn.a.com cdn.b.com ...`) are routinely bypassable through JSONP endpoints or script gadgets on allowed hosts. The recommended model is a **strict CSP**:

```text
Content-Security-Policy:
  script-src 'nonce-R4nd0m' 'strict-dynamic' https: 'unsafe-inline';
  object-src 'none';
  base-uri 'none';
  frame-ancestors 'self';
  require-trusted-types-for 'script';
  report-to csp-endpoint
```

- A fresh random **nonce per response** goes on every `<script nonce="R4nd0m">` the server renders.
- `'strict-dynamic'`: scripts loaded by a trusted (nonced) script are trusted too, so bundler-loaded chunks and Module Federation remotes work without listing hosts. In browsers supporting it, host lists, `https:` and `'unsafe-inline'` are **ignored**; they are fallbacks for old browsers only.
- `object-src 'none'` and `base-uri 'none'` close classic bypasses.
- **Trusted Types** (`require-trusted-types-for 'script'`, Chromium; Firefox and Safari have been adding support) makes DOM XSS sinks like `innerHTML` reject raw strings, forcing sanitised `TrustedHTML` from a policy.
- Nonces require the HTML to be generated per request. For static hosting, use hashes (`'sha256-...'`) of inline bootstrap scripts instead.

### Rollout plan

1. **Inventory**: crawl the app, list inline scripts, inline event handlers (`onclick=`), `javascript:` URLs, `eval`/`new Function` use, third-party tags.
2. **Ship `Content-Security-Policy-Report-Only`** with the target policy and a reporting endpoint. Nothing breaks; violations are reported.
3. **Triage reports** (expect noise from browser extensions: filter by `source-file`/`blocked-uri` such as `chrome-extension`), fix code: remove inline handlers, nonce bootstrap scripts, replace `eval`.
4. **Enforce** per route or per percentage of traffic, keeping the report-only header for the next, stricter iteration.
5. **Guard in CI**: lint rules banning inline handlers and `dangerouslySetInnerHTML` without a sanitiser; e2e tests failing on `securitypolicyviolation` events.

```js run
// A simplified script-src evaluator (CSP Level 3 semantics for the cases below).
function allows(policy, load) {
  const src = policy["script-src"] ?? policy["default-src"] ?? ["*"];
  const strictDynamic = src.includes("'strict-dynamic'");
  if (load.parserInserted === false && load.parentTrusted && strictDynamic) return "allowed (strict-dynamic: loaded by trusted script)";
  if (load.nonce && src.includes(`'nonce-${load.nonce}'`)) return "allowed (nonce)";
  if (load.inline) return !strictDynamic && src.includes("'unsafe-inline'") ? "allowed (unsafe-inline)" : "BLOCKED inline";
  if (strictDynamic) return "BLOCKED (strict-dynamic ignores host lists)";
  const url = new URL(load.url);
  for (const s of src) {
    if (s === "'self'" && url.origin === policy.origin) return "allowed ('self')";
    if (s === url.protocol) return `allowed (${s})`;
    if (s.startsWith("*.") && url.hostname.endsWith(s.slice(1))) return `allowed (${s})`;
    if (s === url.host) return `allowed (${s})`;
  }
  return "BLOCKED (not in allow-list)";
}
const strict = { origin: "https://shop.acme.com", "script-src": ["'nonce-abc'", "'strict-dynamic'", "https:", "'unsafe-inline'"] };
const legacy = { origin: "https://shop.acme.com", "script-src": ["'self'", "*.acme-cdn.com", "'unsafe-inline'"] };
const loads = [
  { name: "bootstrap <script nonce>", nonce: "abc", url: "https://shop.acme.com/main.js" },
  { name: "chunk added by webpack", parserInserted: false, parentTrusted: true, url: "https://cdn.acme-cdn.com/c.js" },
  { name: "injected <script> (XSS)", url: "https://evil.example/x.js" },
  { name: "inline onclick (XSS)", inline: true },
];
for (const l of loads) console.log(`${l.name.padEnd(26)} strict: ${allows(strict, l).padEnd(48)} legacy: ${allows(legacy, l)}`);
```

The legacy allow-list policy lets the inline XSS run because of `'unsafe-inline'`; the strict policy blocks both injection paths while still allowing bundler-loaded chunks.

```js exercise id=csp-report
// Triage CSP reports. Implement triage(reports): drop reports whose sourceFile or blockedUri starts with
// "chrome-extension://", "moz-extension://" or "safari-web-extension://"; group the rest by
// "<directive> <blockedUri>" and return lines "<count>x <directive> <blockedUri>" sorted by count desc,
// then alphabetically.
function triage(reports) {
  // TODO
  return [];
}
const reports = [
  { directive: "script-src-elem", blockedUri: "https://tags.vendor.com/t.js", sourceFile: "https://shop.acme.com/" },
  { directive: "script-src-attr", blockedUri: "inline", sourceFile: "https://shop.acme.com/checkout" },
  { directive: "script-src-elem", blockedUri: "chrome-extension://abc/inject.js", sourceFile: "" },
  { directive: "script-src-elem", blockedUri: "https://tags.vendor.com/t.js", sourceFile: "https://shop.acme.com/p/1" },
  { directive: "script-src-attr", blockedUri: "inline", sourceFile: "moz-extension://x/c.js" },
  { directive: "img-src", blockedUri: "https://pixel.ads.com/p.gif", sourceFile: "https://shop.acme.com/" },
];
triage(reports).forEach(l => console.log(l));
```

```text expect id=csp-report
2x script-src-elem https://tags.vendor.com/t.js
1x img-src https://pixel.ads.com/p.gif
1x script-src-attr inline
```

```js solution id=csp-report
function triage(reports) {
  const ext = ["chrome-extension://", "moz-extension://", "safari-web-extension://"];
  const noisy = s => ext.some(p => (s ?? "").startsWith(p));
  const counts = {};
  for (const r of reports) {
    if (noisy(r.sourceFile) || noisy(r.blockedUri)) continue;
    const k = `${r.directive} ${r.blockedUri}`;
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, n]) => `${n}x ${k}`);
}
const reports = [
  { directive: "script-src-elem", blockedUri: "https://tags.vendor.com/t.js", sourceFile: "https://shop.acme.com/" },
  { directive: "script-src-attr", blockedUri: "inline", sourceFile: "https://shop.acme.com/checkout" },
  { directive: "script-src-elem", blockedUri: "chrome-extension://abc/inject.js", sourceFile: "" },
  { directive: "script-src-elem", blockedUri: "https://tags.vendor.com/t.js", sourceFile: "https://shop.acme.com/p/1" },
  { directive: "script-src-attr", blockedUri: "inline", sourceFile: "moz-extension://x/c.js" },
  { directive: "img-src", blockedUri: "https://pixel.ads.com/p.gif", sourceFile: "https://shop.acme.com/" },
];
triage(reports).forEach(l => console.log(l));
```

## Subresource Integrity

```html
<script src="https://cdn.jsdelivr.net/npm/lib@3.2.1/dist/lib.min.js"
        integrity="sha384-<base64 digest>" crossorigin="anonymous"></script>
```

```bash
openssl dgst -sha384 -binary lib.min.js | openssl base64 -A    # compute the digest
```

- The browser refuses to execute the file if its hash differs, protecting against a compromised CDN.
- Requires CORS (`crossorigin`) for cross-origin resources.
- Only works for **immutable, versioned URLs**. A tag manager or `remoteEntry.js` that changes content at the same URL cannot use SRI (it would break on every update); there, rely on CSP and vendor controls.
- Webpack: `webpack-subresource-integrity` (sets `integrity` on lazily loaded chunks too); Vite: plugins such as `vite-plugin-sri`. For Module Federation, MF 2.0 manifests can carry integrity information in some setups; otherwise versioned remote URLs plus CSP are the control.

### Computing and checking an SRI digest

The browser worker that runs these cells may not expose `crypto.subtle` (it needs a secure context, and the offline verifier has no Web Crypto), so the lesson ships a small pure-JavaScript SHA-384 (FIPS 180-4, 64-bit words as `BigInt`) as hidden setup: `sha384(bytes)`, `base64(bytes)`, `hex(bytes)` and `sri(text)`. In real code use `crypto.subtle.digest("SHA-384", bytes)` in the browser or `crypto.createHash("sha384")` in Node, never a hand-rolled hash.

```js setup
// SHA-384 (FIPS 180-4) with BigInt 64-bit words, plus Base64, for SRI digests.
const M = (1n << 64n) - 1n;
const K = [
"428a2f98d728ae22","7137449123ef65cd","b5c0fbcfec4d3b2f","e9b5dba58189dbbc","3956c25bf348b538","59f111f1b605d019","923f82a4af194f9b","ab1c5ed5da6d8118",
"d807aa98a3030242","12835b0145706fbe","243185be4ee4b28c","550c7dc3d5ffb4e2","72be5d74f27b896f","80deb1fe3b1696b1","9bdc06a725c71235","c19bf174cf692694",
"e49b69c19ef14ad2","efbe4786384f25e3","0fc19dc68b8cd5b5","240ca1cc77ac9c65","2de92c6f592b0275","4a7484aa6ea6e483","5cb0a9dcbd41fbd4","76f988da831153b5",
"983e5152ee66dfab","a831c66d2db43210","b00327c898fb213f","bf597fc7beef0ee4","c6e00bf33da88fc2","d5a79147930aa725","06ca6351e003826f","142929670a0e6e70",
"27b70a8546d22ffc","2e1b21385c26c926","4d2c6dfc5ac42aed","53380d139d95b3df","650a73548baf63de","766a0abb3c77b2a8","81c2c92e47edaee6","92722c851482353b",
"a2bfe8a14cf10364","a81a664bbc423001","c24b8b70d0f89791","c76c51a30654be30","d192e819d6ef5218","d69906245565a910","f40e35855771202a","106aa07032bbd1b8",
"19a4c116b8d2d0c8","1e376c085141ab53","2748774cdf8eeb99","34b0bcb5e19b48a8","391c0cb3c5c95a63","4ed8aa4ae3418acb","5b9cca4f7763e373","682e6ff3d6b2b8a3",
"748f82ee5defb2fc","78a5636f43172f60","84c87814a1f0ab72","8cc702081a6439ec","90befffa23631e28","a4506cebde82bde9","bef9a3f7b2c67915","c67178f2e372532b",
"ca273eceea26619c","d186b8c721c0c207","eada7dd6cde0eb1e","f57d4f7fee6ed178","06f067aa72176fba","0a637dc5a2c898a6","113f9804bef90dae","1b710b35131c471b",
"28db77f523047d84","32caab7b40c72493","3c9ebe0a15c9bebc","431d67c49c100d4c","4cc5d4becb3e42b6","597f299cfc657e2a","5fcb6fab3ad6faec","6c44198c4a475817",
].map(h => BigInt("0x" + h));
const H384 = ["cbbb9d5dc1059ed8","629a292a367cd507","9159015a3070dd17","152fecd8f70e5939","67332667ffc00b31","8eb44a8768581511","db0c2e0d64f98fa7","47b5481dbefa4fa4"].map(h => BigInt("0x" + h));
const rotr = (x, n) => ((x >> n) | (x << (64n - n))) & M;
function sha384(bytes) {
  const len = bytes.length, padLen = ((len + 17 + 127) >> 7) << 7;
  const buf = new Uint8Array(padLen);
  buf.set(bytes); buf[len] = 0x80;
  const bitLen = BigInt(len) * 8n;
  for (let i = 0; i < 16; i++) buf[padLen - 1 - i] = Number((bitLen >> BigInt(8 * i)) & 0xffn);
  const H = [...H384], W = new Array(80);
  for (let off = 0; off < padLen; off += 128) {
    for (let t = 0; t < 16; t++) { let w = 0n; for (let j = 0; j < 8; j++) w = (w << 8n) | BigInt(buf[off + t * 8 + j]); W[t] = w; }
    for (let t = 16; t < 80; t++) {
      const s0 = rotr(W[t - 15], 1n) ^ rotr(W[t - 15], 8n) ^ (W[t - 15] >> 7n);
      const s1 = rotr(W[t - 2], 19n) ^ rotr(W[t - 2], 61n) ^ (W[t - 2] >> 6n);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) & M;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 80; t++) {
      const S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n);
      const ch = (e & f) ^ (~e & M & g);
      const T1 = (h + S1 + ch + K[t] + W[t]) & M;
      const S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const T2 = (S0 + maj) & M;
      h = g; g = f; f = e; e = (d + T1) & M; d = c; c = b; b = a; a = (T1 + T2) & M;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) & M; });
  }
  const out = new Uint8Array(48);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) out[i * 8 + j] = Number((H[i] >> BigInt(56 - 8 * j)) & 0xffn);
  return out;
}
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "=");
  }
  return s;
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const sri = text => "sha384-" + base64(sha384(new TextEncoder().encode(text)));
```

```js run
// Known-answer test from FIPS 180-4, then the SRI value for a file and what one changed byte does.
console.log("sha384('abc') =", hex(sha384(new TextEncoder().encode("abc"))));
const v1 = "export const v = 1;\n", v2 = "export const v = 2;\n";
console.log("v1:", sri(v1));
console.log("v2:", sri(v2));
const attr = sri(v1);
for (const [name, body] of [["unchanged file", v1], ["CDN served modified file", v2]])
  console.log(`${name.padEnd(25)} -> ${sri(body) === attr ? "executes" : "BLOCKED (integrity mismatch)"}`);
```

The first line matches the standard test vector `cb00753f...c825a7`, so the implementation is right; the two SRI values differ completely although one character changed, which is the point.

```js exercise id=sri-check
// Implement check(integrity, body) with the browser's rules (W3C SRI, simplified to sha384 only):
// - integrity is a space-separated list of "<alg>-<base64>" tokens; tokens with an unknown algorithm
//   (anything other than sha256, sha384, sha512) are ignored.
// - if no valid token remains, the resource is allowed: return "allowed (no usable metadata)".
// - the strongest algorithm present wins (sha512 > sha384 > sha256); only tokens of that algorithm count.
//   If the strongest is not sha384, return "unsupported here: <alg>" (our helper only does sha384).
// - allowed if ANY sha384 token equals sri(body): return "allowed"; else "blocked".
// sri(text) is provided by the lesson setup.
function check(integrity, body) {
  // TODO
  return "allowed";
}
const v1 = "export const v = 1;\n", v2 = "export const v = 2;\n";
const h1 = "sha384-meth+BM2rYQJK1bc5toCY6h9Dg+mSsIapxKkK5gM3FUiWWG9wYZHEj//LotCqVtT";
const h2 = "sha384-NfEztOgTXdSj3O+NSbSFLtxuUlgxajlaoReCTISaFFQMfWhoWVU2RDKjQspP6gep";
console.log(check(h1, v1));
console.log(check(h1, v2));
console.log(check(`${h1} ${h2}`, v2));          // two hashes during a planned rollover
console.log(check("md5-abc sha1-def", v2));
console.log(check(`sha256-xyz ${h1}`, v1));     // sha384 is stronger than sha256, so it decides
console.log(check(`sha512-zzz ${h1}`, v1));
```

```text expect id=sri-check
allowed
blocked
allowed
allowed (no usable metadata)
allowed
unsupported here: sha512
```

```js solution id=sri-check
function check(integrity, body) {
  const rank = { sha256: 1, sha384: 2, sha512: 3 };
  const tokens = integrity.split(/\s+/).filter(Boolean)
    .map(t => ({ alg: t.slice(0, t.indexOf("-")), value: t }))
    .filter(t => rank[t.alg]);
  if (!tokens.length) return "allowed (no usable metadata)";
  const strongest = tokens.reduce((best, t) => (rank[t.alg] > rank[best] ? t.alg : best), tokens[0].alg);
  if (strongest !== "sha384") return `unsupported here: ${strongest}`;
  const actual = sri(body);
  return tokens.some(t => t.alg === "sha384" && t.value === actual) ? "allowed" : "blocked";
}
const v1 = "export const v = 1;\n", v2 = "export const v = 2;\n";
const h1 = "sha384-meth+BM2rYQJK1bc5toCY6h9Dg+mSsIapxKkK5gM3FUiWWG9wYZHEj//LotCqVtT";
const h2 = "sha384-NfEztOgTXdSj3O+NSbSFLtxuUlgxajlaoReCTISaFFQMfWhoWVU2RDKjQspP6gep";
console.log(check(h1, v1));
console.log(check(h1, v2));
console.log(check(`${h1} ${h2}`, v2));
console.log(check("md5-abc sha1-def", v2));
console.log(check(`sha256-xyz ${h1}`, v1));
console.log(check(`sha512-zzz ${h1}`, v1));
```

Two operational consequences: listing two hashes lets you roll a pinned third-party file forward without a broken window, and because "no usable metadata" means **allowed**, a typo in the algorithm name silently disables SRI. Lint the generated HTML in CI.

## Supply chain

Threats: malicious package versions after maintainer account takeover (event-stream 2018, ua-parser-js 2021, the 8 September 2025 compromise of chalk, debug and about 16 other packages, over 2 billion weekly downloads, after a maintainer was phished through a fake npm support domain, with a payload that rewrote crypto-wallet transactions in browsers; and from 15 September 2025 the "Shai-Hulud" self-propagating worm, which stole npm and cloud tokens from developer machines and CI and used them to publish infected versions of hundreds of packages such as `@ctrl/tinycolor`), typosquatting, **dependency confusion** (a public package with the same name as your private one), malicious `postinstall` scripts, protestware.

Controls:

| Control | How |
|---|---|
| Reproducible installs | commit lockfiles; `npm ci` / `pnpm install --frozen-lockfile` in CI |
| Scoped private packages | `@acme/*` with `.npmrc` mapping the scope to the private registry; register the scope on the public registry too |
| Install scripts | `npm config set ignore-scripts true` in CI where possible; pnpm 10 (January 2025) does not run dependencies' `preinstall`/`install`/`postinstall` scripts unless allow-listed (`onlyBuiltDependencies`, approved interactively with `pnpm approve-builds`; version ranges accepted since 10.19) |
| Release age | delay adopting brand-new versions so malicious releases are caught first: pnpm `minimumReleaseAge` (added in 10.16, September 2025, value in **minutes**, e.g. `1440` = one day, with `minimumReleaseAgeExclude` for urgent fixes), or Renovate `minimumReleaseAge` for update PRs |
| Scanning | `npm audit` / `pnpm audit`, Dependabot or Renovate, Snyk, Socket (behavioural analysis of new versions) |
| Provenance | prefer packages with npm provenance attestations; publish your own with `--provenance` / trusted publishing |
| SBOM | generate CycloneDX or SPDX SBOMs in CI (`npm sbom`, `cyclonedx-npm`) for every release |
| Proxy registry | Artifactory/Nexus as the only allowed source, with policies |
| Runtime | CSP and SRI limit what a compromised third-party script can load or exfiltrate |

## Interview check

**Q: How would you roll out CSP on a large existing app?**
> Inventory inline scripts, handlers and eval use; deploy the target strict policy as `Content-Security-Policy-Report-Only` with a reporting endpoint; filter extension noise and fix violations (nonces, remove inline handlers and eval); enforce gradually per route or traffic share; keep a report-only header for the next tightening; and add lint and e2e guards.

**Q: Why nonce + strict-dynamic instead of a host allow-list?**
> Allow-lists are often bypassable through JSONP or gadgets on allowed hosts and are hard to maintain with dynamic chunks and remotes. A per-response nonce trusts only scripts the server emitted, and strict-dynamic extends trust to scripts they load, which fits bundlers and Module Federation.

**Q: When can you not use SRI?**
> When the resource's content changes at a stable URL (tag managers, `remoteEntry.js`, live third-party SDK URLs), because the hash would break on every update. Use versioned immutable URLs where possible, otherwise rely on CSP and vendor controls.

**Q: What is dependency confusion and how do you prevent it?**
> A build resolves an internal package name from the public registry where an attacker published a higher version. Prevent it with scoped names mapped to the private registry in `.npmrc`, owning the scope publicly, and a proxy registry as the only source.

**Q: How do you reduce the risk from a compromised popular npm package?**
> Frozen lockfiles, disabling or allow-listing install scripts, a minimum release age before adopting new versions, behavioural scanning of new versions, provenance checks, SBOMs for fast impact analysis, and CSP/SRI to limit runtime damage.
