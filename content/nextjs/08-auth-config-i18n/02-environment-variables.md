---
title: Environment variables
description: Load order, NEXT_PUBLIC_ inlining at build time, and the "build once, deploy many" problem on Kubernetes.
minutes: 13
objectives:
  - Explain which variables reach the browser and when they are read
  - Apply the .env load order per environment
  - Design runtime configuration for one image promoted across environments
---

## Explain it like I'm 10

Environment variables are settings given to the app from outside its code, like a database address or an API key. Server-only variables stay on the server. Variables starting with NEXT_PUBLIC_ are copied into the browser code when the app is built, which means changing them later requires a new build. That is a problem when one build is deployed to many environments.

Think of printing a school leaflet. Anything printed on it (NEXT_PUBLIC_) is fixed once printed. If the phone number changes, you have to reprint. Server variables are like notes the office reads each morning, so they can change any day.

Example: NEXT_PUBLIC_API_URL is "staging.example.com" at build. Deploying that same build to production still points at staging.

Where the picture stops working: a page that is prerendered at build also bakes in the server values it read then, until it is re-rendered.

**Words to know**
- **Environment variable**: a named setting provided by the environment.
- **NEXT_PUBLIC_**: a prefix that inlines a variable into client code at build time.
- **Load order**: which .env file wins when several define the same name.
- **Build once, deploy many**: shipping one build to staging and production.
- **Runtime config**: values read when the server runs, not at build.

## Server vs browser

- Variables **without** the prefix are available only on the server (`process.env.DB_URL`), read at runtime for dynamic code (and at build time for prerendered pages).
- Variables prefixed **`NEXT_PUBLIC_`** are **inlined into the client bundle at `next build`**: `process.env.NEXT_PUBLIC_API_URL` is textually replaced by its value. Changing it later in the container has **no effect** on client code.
- Dynamic lookups are not inlined: `process.env[name]` or destructuring `const { NEXT_PUBLIC_X } = process.env` stay undefined in the browser.

## Load order (first wins)

```text
1. process.env (real environment, e.g. Kubernetes env / ConfigMap / Secret)
2. .env.$(NODE_ENV).local     (.env.production.local)
3. .env.local                 (not loaded when NODE_ENV=test)
4. .env.$(NODE_ENV)           (.env.production / .env.development / .env.test)
5. .env
```

Commit `.env` / `.env.production` defaults without secrets; never commit `.env*.local`. `$VAR` expansion is
supported. `@next/env`'s `loadEnvConfig` loads them in tests or scripts.

## Build once, deploy many (Tekton/Harness + OpenShift)

Promoting one image dev -> test -> prod conflicts with `NEXT_PUBLIC_` inlining. Options:

1. **Keep config on the server**: read `process.env.API_URL` in Server Components and pass it as a prop, or expose `/api/config`. This is the cleanest with the App Router.
2. Dynamic rendering of the root layout reading env and injecting `window.__ENV` via an inline script (forces dynamic; prefer passing props).
3. Build per environment (simple but breaks immutability and caching of artefacts).
4. `publicRuntimeConfig` was the old answer: **removed in 16**.

Also remember: prerendered pages bake in server env values present **at build** time. If a static page reads
`process.env.FEATURE_FLAG`, it reflects the build environment until revalidated. Use `await connection()`
(or dynamic rendering) when a value must be read at runtime.

## Simulation: the build-time replacement

```typescript run
// next build performs a textual replacement of process.env.NEXT_PUBLIC_* in client code.
function buildClient(src: string, buildEnv: Record<string, string>) {
  return src.replace(/process\.env\.(NEXT_PUBLIC_[A-Z0-9_]+)/g, (_, k) => JSON.stringify(buildEnv[k] ?? undefined) ?? "undefined");
}
const src = `fetch(process.env.NEXT_PUBLIC_API_URL + "/x"); const s = process.env.SECRET; const k = process.env["NEXT_PUBLIC_API_URL"];`;
console.log(buildClient(src, { NEXT_PUBLIC_API_URL: "https://dev.api", SECRET: "shh" }));
// In the browser, process.env.SECRET and the bracket access are undefined.
```

## Exercise: resolve the value

Implement `resolve(key, env, files)` following the load order for `NODE_ENV` (`files` maps file names to
objects). Return `"<value> from <source>"` or `"undefined"`. Remember `.env.local` is skipped when `NODE_ENV` is `test`.

```typescript exercise id=env-resolve
function resolve(key: string, nodeEnv: string, procEnv: Record<string, string>, files: Record<string, Record<string, string>>): string {
  // TODO
  return "undefined";
}
const files = {
  ".env": { A: "base", B: "base", C: "base" },
  ".env.production": { B: "prod" },
  ".env.local": { C: "local" },
  ".env.test": { C: "test" },
};
console.log(resolve("A", "production", { A: "k8s" }, files));
console.log(resolve("B", "production", {}, files));
console.log(resolve("C", "production", {}, files));
console.log(resolve("C", "test", {}, files));
console.log(resolve("D", "production", {}, files));
```

```text expect id=env-resolve
k8s from process.env
prod from .env.production
local from .env.local
test from .env.test
undefined
```

```typescript solution id=env-resolve
function resolve(key: string, nodeEnv: string, procEnv: Record<string, string>, files: Record<string, Record<string, string>>): string {
  if (key in procEnv) return `${procEnv[key]} from process.env`;
  const order = [`.env.${nodeEnv}.local`, ...(nodeEnv === "test" ? [] : [".env.local"]), `.env.${nodeEnv}`, ".env"];
  for (const f of order) if (files[f] && key in files[f]) return `${files[f][key]} from ${f}`;
  return "undefined";
}
const files = {
  ".env": { A: "base", B: "base", C: "base" },
  ".env.production": { B: "prod" },
  ".env.local": { C: "local" },
  ".env.test": { C: "test" },
};
console.log(resolve("A", "production", { A: "k8s" }, files));
console.log(resolve("B", "production", {}, files));
console.log(resolve("C", "production", {}, files));
console.log(resolve("C", "test", {}, files));
console.log(resolve("D", "production", {}, files));
```

## Interview check

**Q: When is a `NEXT_PUBLIC_` variable read?**
> At `next build`; its value is inlined into the JS bundle. Runtime env changes do not affect client code.

**Q: How do you ship one Docker image to dev, test and prod with different API URLs for the browser?**
> Do not use `NEXT_PUBLIC_` for them. Read a server-only env var at request time and pass it to Client Components as props (or a config endpoint). `publicRuntimeConfig` was removed in 16.

**Q: Can a Client Component read `process.env.DB_PASSWORD`?**
> No; non-prefixed variables are not inlined, so it is undefined in the browser. Mark server modules `server-only` to make accidental imports fail the build.

**Q: What is the .env precedence?**
> Real environment, then `.env.$NODE_ENV.local`, `.env.local` (skipped in test), `.env.$NODE_ENV`, `.env`.

**Q: A static page shows a feature flag value from the build machine. Why?**
> The page was prerendered at build and server env values were read then. Make the page (or the component) dynamic with `await connection()`, or revalidate it after changing the flag.
