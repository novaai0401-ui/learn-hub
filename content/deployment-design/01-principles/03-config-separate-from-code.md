---
title: Configuration separate from code
description: The twelve-factor config rule, layered precedence, validation at startup, and why config changes need rollout discipline.
minutes: 12
objectives:
  - Decide what is config and what is code
  - Resolve configuration layers with a defined precedence
  - Fail fast on missing required settings
---

## Explain it like I'm 10

Configuration is the set of settings that change between places, like database addresses or feature switches. Keeping it separate from the code means the same build can run anywhere, just with different settings plugged in.

Think of a games console and the game cartridge. The console is the same in every house; each family sets its own volume, language and parental controls. You do not build a new console for each family.

Tiny example: the app reads DATABASE_URL. In test it is "test-db", in production "prod-db". Settings come in layers: defaults, then a file, then environment variables, with later layers winning. At startup the app checks every required setting and refuses to start if one is missing or wrong, which is much better than failing at 3 a.m.

Where the picture stops working: changing a setting can break things just like changing code, so config changes need the same careful, gradual rollout.

Words to know:
- **Configuration**: values that differ between environments.
- **Twelve-factor app**: a well-known set of rules, including "store config in the environment".
- **Environment variable**: a named value given to a program by its surroundings.
- **Precedence**: which layer wins when settings conflict.
- **Startup validation**: checking config before serving traffic.

## The rule

The Twelve-Factor App says to keep in the environment whatever varies between deploys: hostnames, credentials, per-environment limits. The test: could you open-source the code right now without leaking anything? This is what makes one artifact able to run everywhere.

Not everything belongs in env vars:

| Kind | Example | Home |
|---|---|---|
| Build-time constant | Algorithm choice | Code |
| Environment config | Database host, pool size | ConfigMap, env vars, Helm values |
| Secret | Database password | Secret manager (module 7) |
| Dynamic config | Rate limit, feature flag | Flag or config service |

The front-end trap: Next.js `NEXT_PUBLIC_*` values are inlined at **build time**, which quietly breaks build once, deploy many. The fix is to fetch runtime config from the server or serve it from a server component.

## Config changes are deployments

A bad config has the same blast radius as bad code but often skips tests and rolls out globally in seconds. Google's and Cloudflare's public postmortems repeatedly feature global config pushes. So: version it, validate it against a schema, roll it out progressively, and keep the old value ready to restore.

Also note that a mounted ConfigMap updates in a pod over time, while env vars do not change until restart (see the Kubernetes track, `06-config-and-storage/01-configmaps-and-secrets`). Hashing the config into a pod annotation forces a controlled rollout.

```js run
const env = { DB_HOST: "db.prod", POOL: "20" };
const cfg = { host: env.DB_HOST, pool: Number(env.POOL), timeoutMs: Number(env.TIMEOUT_MS ?? 3000) };
console.log(cfg);
```

## Exercise: layered config with validation

```js exercise id=cfg
// Later layers win: defaults < file < env.
// Return { ok: true, config } or { ok: false, missing: [sorted names] }
// where a required key is missing if the merged value is undefined or "".
function resolve(required, defaults, file, env) {
  return { ok: false, missing: [] }; // TODO
}
console.log(JSON.stringify(resolve(["host"], { pool: 5 }, { host: "a" }, { pool: 9 })));
console.log(JSON.stringify(resolve(["token", "host"], {}, { host: "" }, {})));
```

```text expect id=cfg
{"ok":true,"config":{"pool":9,"host":"a"}}
{"ok":false,"missing":["host","token"]}
```

```js solution id=cfg
function resolve(required, defaults, file, env) {
  const config = { ...defaults, ...file, ...env };
  const missing = required.filter(k => config[k] === undefined || config[k] === "").sort();
  return missing.length ? { ok: false, missing } : { ok: true, config };
}
console.log(JSON.stringify(resolve(["host"], { pool: 5 }, { host: "a" }, { pool: 9 })));
console.log(JSON.stringify(resolve(["token", "host"], {}, { host: "" }, {})));
```

## Interview check

**Q: Why should an app crash at startup on bad config?**
> Readiness then fails during the rollout, so the old version keeps serving and the deploy halts. Failing lazily at the first request turns a safe stop into a user-facing outage.

**Q: What is wrong with `if (env === "prod")` in code?**
> It creates behaviour that was never tested in lower environments. Express differences as named settings that each environment supplies.

**Q: How does a Next.js public env var conflict with build once?**
> It is inlined into the client bundle at build time, so each environment would need its own build. Serve the value at runtime instead.

**Q: How do you roll out config safely?**
> Treat it as a release: schema validation in CI, versioning in Git, a canary or ring, health gates, and automatic reversion.

**Q: Env vars or mounted files?**
> Env vars are simple but fixed at process start, and can leak via crash dumps or child processes. Files can be updated live and given file permissions, so they suit secrets and rotation.
