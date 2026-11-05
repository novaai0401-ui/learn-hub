---
title: "Configuration and secrets"
description: Twelve-factor config, validating env vars at startup, .env files and --env-file, secrets in Kubernetes and vaults, and keeping secrets out of logs and bundles.
minutes: 13
objectives:
  - Load and validate configuration once at startup and fail fast
  - Know where each kind of config belongs (code, env, mounted files, secret manager)
  - Handle Kubernetes Secrets, rotation and the NEXT_PUBLIC_ trap for front ends
---

## Explain it like I'm 10

Configuration is the settings an app needs, like port numbers and database addresses. A common rule says keep them outside the code, in environment variables, and check them all when the app starts so mistakes show up straight away. Secrets, like passwords and keys, need extra care: store them in a secure place, never in front-end code, and never in logs.

Think of a recipe card that says "oven temperature: see the note on the fridge". You can change the note for each kitchen. The safe combination goes in a locked drawer, not on the fridge.

Example: at startup the app checks PORT is a number and DATABASE_URL exists. If either is wrong, it lists every problem and exits instead of failing later. A logger replaces the password field with "[Redacted]". And anything in a NEXT_PUBLIC_ variable is baked into the browser code, so it is never a place for a secret.

**Words to know**
- **Twelve-factor config**: storing configuration in the environment.
- **Environment variable**: a named value provided to the process.
- **Startup validation**: checking config when the app starts.
- **Secret**: sensitive config like a password or API key.
- **Kubernetes Secret / vault**: secure stores for secrets.
- **Redaction**: hiding sensitive values in logs.

## Principles

* **Config is environment, code is the same artefact everywhere** (twelve-factor). One image promoted dev → staging → prod; only env differs.
* **Parse and validate once at startup**, export a typed, frozen object, and **crash immediately** if something is missing. A pod that fails readiness at boot is far better than one that fails the first payment at 3 a.m.
* Never read `process.env` all over the codebase: it is untyped strings, and every read is a hidden dependency.
* `NODE_ENV=production` changes library behaviour (Express caches views and hides stack traces; React and many libraries drop dev checks). It is not a deployment-environment name; use `APP_ENV=staging` for that.

```ts
// config.ts
import { z } from "zod";
const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  JWT_AUDIENCE: z.string().min(1),
  FEATURE_NEW_CHECKOUT: z.enum(["true", "false"]).default("false").transform(v => v === "true"),
});
const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid configuration:", parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`));
  process.exit(1);
}
export const config = Object.freeze(parsed.data);
```

Note `z.coerce.boolean()` would turn the string `"false"` into `true` (any non-empty string is truthy): parse booleans explicitly as above.

```js run
// Model: validate env at startup and report every problem at once (not just the first).
function loadConfig(env) {
  const errors = [], out = {};
  const req = (k, check, msg) => { const v = env[k]; if (v === undefined || v === "") errors.push(`${k}: required`); else if (check && !check(v)) errors.push(`${k}: ${msg}`); else out[k] = v; };
  req("DATABASE_URL", v => /^postgres(ql)?:\/\//.test(v), "must be a postgres:// URL");
  req("JWT_AUDIENCE");
  out.PORT = env.PORT === undefined ? 3000 : Number(env.PORT);
  if (!Number.isInteger(out.PORT)) errors.push("PORT: must be an integer");
  out.FEATURE_NEW_CHECKOUT = env.FEATURE_NEW_CHECKOUT === "true";
  return errors.length ? { ok: false, errors } : { ok: true, config: Object.freeze(out) };
}
console.log(loadConfig({ DATABASE_URL: "postgres://app@db:5432/app", JWT_AUDIENCE: "orders-api", FEATURE_NEW_CHECKOUT: "false" }));
console.log(loadConfig({ DATABASE_URL: "mysql://x", PORT: "80a" }));
```

## Where things go

| Kind | Where |
|---|---|
| Defaults, feature-independent constants | code |
| Per-environment non-secret values (URLs, log level, pool sizes) | env vars from a ConfigMap / Helm values |
| Secrets (DB passwords, API keys, signing keys) | a secret manager (Vault, AWS Secrets Manager, Azure Key Vault) synced into K8s Secrets (External Secrets Operator, Vault agent / CSI driver), mounted as files or env |
| Feature flags that change at runtime | a flag service (LaunchDarkly, Unleash, OpenFeature), not env vars |
| Local development | `.env` (git-ignored) loaded with `node --env-file=.env` (Node 20.6+) or `process.loadEnvFile()` (21.7+); commit a `.env.example` |

```yaml
# Deployment excerpt
env:
  - name: DATABASE_URL
    valueFrom: { secretKeyRef: { name: orders-db, key: url } }
envFrom:
  - configMapRef: { name: orders-config }
volumeMounts:
  - { name: jwt-keys, mountPath: /etc/secrets/jwt, readOnly: true }   # files can be rotated without restart
```

Kubernetes Secrets are only base64-encoded; protect them with RBAC, encryption at rest (KMS) and by not committing them (Sealed Secrets or SOPS if they must live in git). Env vars are fixed at process start and leak easily (crash dumps, `/proc/<pid>/environ`, child processes, error reporters that capture env); mounted files can be re-read for rotation.

## Secrets and front ends

Anything bundled into client JavaScript is public. In Next.js, only variables prefixed `NEXT_PUBLIC_` are inlined into browser bundles **at build time**, which also means one image cannot serve different environments for those values unless you inject them at runtime (e.g. a `/config.json` endpoint or server components). Server-only secrets stay on the server: a BFF is the place that holds API keys.

## Keeping secrets out of logs

* pino `redact: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.token"]`.
* Never log whole config objects or `process.env`.
* Scrub error reporters (Sentry `beforeSend`).
* Secret scanning in CI (gitleaks, GitHub push protection).

```js exercise id=redact
// Implement redact(obj, paths) that returns a deep copy with each dotted path replaced by
// "[Redacted]". A "*" segment matches any key at that level. Expected:
// {"req":{"headers":{"authorization":"[Redacted]","accept":"json"}},"user":{"name":"ada","password":"[Redacted]"},"order":{"id":1,"password":"[Redacted]"}}
function redact(obj, paths) {
  const copy = structuredClone(obj);
  // TODO
  return copy;
}
const entry = { req: { headers: { authorization: "Bearer abc", accept: "json" } }, user: { name: "ada", password: "hunter2" }, order: { id: 1, password: "x" } };
console.log(JSON.stringify(redact(entry, ["req.headers.authorization", "*.password"])));
```

```text expect id=redact
{"req":{"headers":{"authorization":"[Redacted]","accept":"json"}},"user":{"name":"ada","password":"[Redacted]"},"order":{"id":1,"password":"[Redacted]"}}
```

```js solution id=redact
function redact(obj, paths) {
  const copy = structuredClone(obj);
  const apply = (node, segs) => {
    if (node === null || typeof node !== "object") return;
    const [head, ...rest] = segs;
    const keys = head === "*" ? Object.keys(node) : [head];
    for (const k of keys) {
      if (!(k in node)) continue;
      if (rest.length === 0) node[k] = "[Redacted]";
      else apply(node[k], rest);
    }
  };
  for (const p of paths) apply(copy, p.split("."));
  return copy;
}
const entry = { req: { headers: { authorization: "Bearer abc", accept: "json" } }, user: { name: "ada", password: "hunter2" }, order: { id: 1, password: "x" } };
console.log(JSON.stringify(redact(entry, ["req.headers.authorization", "*.password"])));
```

## Interview check

**Q: How do you manage configuration in a Node service?**
> Environment-provided, validated once at startup with a schema into a typed frozen object, failing fast on errors. Same image in every environment; secrets from a secret manager; runtime flags from a flag service.

**Q: Env vars vs mounted files for secrets?**
> Env vars are simple but fixed at start and leak into child processes, dumps and error reports. Mounted files (from Secrets/CSI) can be rotated and re-read and are easier to restrict. Either way, source them from a vault, not git.

**Q: What does `NODE_ENV=production` do?**
> Signals libraries to use production behaviour (caching, fewer checks, no stack traces in Express errors, smaller React builds). It should be production in every deployed environment; use another variable for the environment name.

**Q: Why can't you put an API key in a `NEXT_PUBLIC_` variable?**
> It is inlined into the client bundle at build time and readable by anyone. Keep secrets server-side (route handlers, server components, a BFF).

**Q: Are Kubernetes Secrets secure?**
> Only base64-encoded by default. You need RBAC restrictions, encryption at rest with KMS, and external secret management (Vault, cloud secret managers via External Secrets) plus no plaintext in git (Sealed Secrets/SOPS).
