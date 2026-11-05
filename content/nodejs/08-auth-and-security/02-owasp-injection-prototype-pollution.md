---
title: "OWASP for Node: injection, prototype pollution, SSRF"
description: SQL, NoSQL and command injection in Node idioms, prototype pollution from deep merges and query parsers, SSRF, and the OWASP Top 10 mapped to Node.
minutes: 16
objectives:
  - Recognise SQL, NoSQL and OS command injection in Node code and fix each
  - Explain prototype pollution, reproduce it, and write a safe merge
  - Defend against SSRF in services that fetch user-supplied URLs
  - Map the OWASP Top 10 to concrete Node controls
---

## Explain it like I'm 10

OWASP is a group that lists the most common web security problems. Injection is when user input is treated as code, for example as part of a database command or shell command. Prototype pollution is a JavaScript-specific trick that changes properties shared by every object. SSRF tricks your server into fetching addresses it should not.

Think of a teacher reading out notes from pupils. If a note says "and also cancel homework for everyone" and the teacher just reads it as an instruction, that is injection.

Example: building SQL as "WHERE name = '" + input + "'" with input "' OR '1'='1" returns every row. Using a placeholder (WHERE name = ?) treats the input as data only.

**Words to know**
- **OWASP Top 10**: a list of the most critical web security risks.
- **SQL / NoSQL injection**: user input changing a database query.
- **Command injection**: user input changing a shell command.
- **Parameterised query**: sending input separately from the query text.
- **Prototype pollution**: adding properties to Object.prototype via keys like __proto__.
- **SSRF (server-side request forgery)**: making the server request internal or unintended URLs.

## OWASP Top 10 (2021) mapped to Node

| Risk | Node-specific controls |
|---|---|
| A01 Broken access control | authorisation in every handler/guard, deny by default, check object ownership (IDOR) |
| A02 Cryptographic failures | TLS everywhere, `argon2id`, `crypto.randomBytes`/`randomUUID` not `Math.random`, `timingSafeEqual` |
| A03 Injection | parameterised queries, schema validation, `execFile` not `exec`, auto-escaping templates |
| A04 Insecure design | rate limits, idempotency, abuse cases in design reviews |
| A05 Security misconfiguration | `helmet`, no stack traces in responses, `NODE_ENV=production`, least-privilege container |
| A06 Vulnerable components | lockfile, `npm audit`/Snyk/Dependabot, minimal deps, `--ignore-scripts` in CI where possible |
| A07 Auth failures | MFA, lockout/backoff, session rotation on login, short tokens |
| A08 Integrity failures | lockfile integrity hashes, signed artefacts, provenance (`npm publish --provenance`) |
| A09 Logging failures | structured logs with request IDs, auth events logged, no secrets/PII in logs |
| A10 SSRF | allow-lists for outbound URLs, block internal ranges and metadata IPs |

## SQL injection

```js
// Vulnerable: string concatenation
await pool.query(`SELECT * FROM users WHERE email = '${req.query.email}'`);   // ' OR '1'='1
// Fixed: parameters are sent separately from the SQL text; the driver never splices them
await pool.query("SELECT * FROM users WHERE email = $1", [req.query.email]);
```

Identifiers (column names for sorting) cannot be parameters: map user input through an allow-list (`{ name: "name", created: "created_at" }[req.query.sort] ?? "id"`). ORMs and query builders (Prisma, Drizzle, Knex) parameterise for you, except in their raw escape hatches (`$queryRawUnsafe`, `knex.raw` with interpolation).

## NoSQL injection

Express's default query parser (`qs` in Express 4, "extended") turns `?email[$ne]=x` into `{ email: { $ne: "x" } }`. Passed straight to Mongo:

```js
// POST {"email": "admin@acme.dev", "password": {"$ne": null}}
const user = await users.findOne({ email: req.body.email, password: req.body.password });  // logs in as admin
```

Fix: validate types with a schema (`z.string()` rejects objects), or strip `$`-prefixed keys (`express-mongo-sanitize`), and never compare passwords in the query anyway. Express 5 defaults to the "simple" query parser, which does not build nested objects.

## Command injection

```js
import { exec, execFile } from "node:child_process";
exec(`convert ${req.query.file} out.png`);              // file = "a.png; rm -rf /"  → shell runs both
execFile("convert", [req.query.file, "out.png"]);       // no shell; the argument is one argv entry
```

`spawn`/`execFile` without `shell: true` do not invoke a shell. Still validate the argument (it could start with `-` and be read as an option; pass `--` before user arguments where the tool supports it).

## Prototype pollution

In JavaScript, `obj.__proto__` is an accessor for the object's prototype. A recursive merge that copies a JSON key named `__proto__` writes **into `Object.prototype`**, so every object in the process inherits the attacker's property. Impact ranges from DoS (`toString` overwritten) to privilege escalation (`isAdmin: true` everywhere) to RCE through gadgets in templating libraries or `child_process` option objects (`shell`, `env`, `NODE_OPTIONS`).

`JSON.parse` creates `__proto__` as an **own** property (it does not invoke the setter), which is exactly why the payload survives parsing and detonates in the merge.

```js run
function naiveMerge(target, src) {
  for (const key in src) {
    if (typeof src[key] === "object" && src[key] !== null) {
      if (typeof target[key] !== "object" || target[key] === null) target[key] = {};
      naiveMerge(target[key], src[key]);             // target["__proto__"] is Object.prototype!
    } else target[key] = src[key];
  }
  return target;
}
const body = JSON.parse('{"theme":"dark","__proto__":{"isAdmin":true}}');
console.log("own keys after JSON.parse:", Object.keys(body));
naiveMerge({}, body);
const unrelated = {};
console.log("unrelated.isAdmin =", unrelated.isAdmin);
delete Object.prototype.isAdmin;                     // clean up the pollution for the next cells
console.log("after cleanup =", ({}).isAdmin);
```

Defences, layered:

1. Reject dangerous keys in merges: `__proto__`, `constructor`, `prototype`.
2. Use objects without prototypes for maps of user keys: `Object.create(null)` or, better, `Map`.
3. Validate input with schemas that do not allow arbitrary keys (zod `.strict()`, JSON Schema `additionalProperties: false`).
4. `node --disable-proto=delete` removes the `__proto__` accessor process-wide; `Object.freeze(Object.prototype)` at startup as a hardening option (test your dependencies first).
5. Keep libraries patched: lodash `merge`/`defaultsDeep`, `minimist`, `qs` and many others have shipped prototype-pollution CVEs.

```js exercise id=safe-merge
// Write safeMerge(target, src) that deep-merges plain objects but skips the keys
// "__proto__", "constructor" and "prototype", and only iterates OWN keys.
// Expected:
// merged: {"prefs":{"lang":"en","tz":"UTC"},"theme":"dark"}
// polluted: false
function safeMerge(target, src) {
  // TODO
  return Object.assign(target, src);
}
const body = JSON.parse('{"theme":"dark","prefs":{"tz":"UTC"},"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
const merged = safeMerge({ prefs: { lang: "en" } }, body);
console.log(`merged: ${JSON.stringify(merged)}`);
console.log(`polluted: ${({}).polluted === true}`);
delete Object.prototype.polluted;
```

```text expect id=safe-merge
merged: {"prefs":{"lang":"en","tz":"UTC"},"theme":"dark"}
polluted: false
```

```js solution id=safe-merge
const BLOCKED = new Set(["__proto__", "constructor", "prototype"]);
const isPlain = v => typeof v === "object" && v !== null && !Array.isArray(v);
function safeMerge(target, src) {
  for (const key of Object.keys(src)) {
    if (BLOCKED.has(key)) continue;
    if (isPlain(src[key])) {
      if (!isPlain(target[key])) target[key] = {};
      safeMerge(target[key], src[key]);
    } else target[key] = src[key];
  }
  return target;
}
const body = JSON.parse('{"theme":"dark","prefs":{"tz":"UTC"},"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
const merged = safeMerge({ prefs: { lang: "en" } }, body);
console.log(`merged: ${JSON.stringify(merged)}`);
console.log(`polluted: ${({}).polluted === true}`);
delete Object.prototype.polluted;
```

## SSRF

Any feature that fetches a user-supplied URL (webhooks, link previews, "import from URL", PDF renderers) can be aimed at `http://169.254.169.254/latest/meta-data/` (cloud credentials), `http://localhost:9200`, or internal Kubernetes services.

* Allow-list schemes and hosts where possible.
* Resolve the hostname yourself, reject private, loopback, link-local and metadata ranges, then **connect to the resolved IP** (otherwise DNS rebinding swaps the address between check and use). A custom `lookup` on the agent does this.
* Disable redirects or re-validate each hop; set timeouts and response size limits.
* Network policy: egress rules in Kubernetes so the pod cannot reach what it should not, and IMDSv2 on AWS.

## Interview check

**Q: How do you prevent SQL injection in Node?**
> Parameterised queries (`$1` placeholders) or a query builder/ORM that parameterises, allow-lists for identifiers like sort columns, and schema validation of inputs. Never interpolate user input into SQL text.

**Q: What is NoSQL injection in an Express + Mongo app?**
> Query parsers and JSON bodies can turn input into operator objects (`{"$ne": null}`), changing query semantics, e.g. bypassing a password check. Validate types (strings must be strings) and strip `$` keys.

**Q: Explain prototype pollution and one real impact.**
> Writing attacker-controlled keys such as `__proto__` through a recursive merge or path setter modifies `Object.prototype`, so every object inherits the property. Impacts: auth bypass (`isAdmin`), DoS, or RCE via gadgets such as child_process options or template engines.

**Q: `exec` vs `execFile`?**
> `exec` runs a command string through a shell, so metacharacters in input execute extra commands. `execFile`/`spawn` pass an argv array without a shell. Use them, and still validate arguments.

**Q: How do you defend a webhook feature against SSRF?**
> Allow-list where possible; resolve DNS and block private/loopback/link-local/metadata IPs; pin the connection to the vetted IP to defeat DNS rebinding; no or re-validated redirects; timeouts and size caps; egress network policy.
