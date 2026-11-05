---
title: Computation hashing and remote caching
description: How Nx and Turborepo hash task inputs, local vs remote caches, cache misses from env vars and outputs config, and preventing cache poisoning.
minutes: 14
objectives:
  - Explain what goes into a task hash and why dependency hashes propagate
  - Diagnose unexpected cache misses and dangerous cache hits
  - Secure a remote cache shared by developers and CI
---

## Explain it like I'm 10

Build tools like Nx and Turborepo remember the results of tasks. If the inputs are exactly the same as before, they skip the work and reuse the saved output. A remote cache shares those saved results across the whole team and CI.

Think of a class sharing homework answers for the same worksheet. If your worksheet is identical, word for word, to one already marked, you can reuse the marked answers. To know it is identical, you compare a fingerprint of the whole sheet. If someone sneaks a wrong answer into the shared pile, everyone copies it, so the pile must be protected.

Tiny example: task "build shop" hashes its source files, dependencies, config and chosen environment variables into a1b2. Yesterday CI saved outputs under a1b2, so today's run downloads them in 2 seconds. If an environment variable that changes the output is not listed as an input, the cache may wrongly reuse an old build.

Words to know:
- **Task hash**: a fingerprint of all of a task's inputs.
- **Cache hit / miss**: reuse found / must run the task.
- **Local cache / remote cache**: on your machine / shared on a server.
- **Outputs config**: which folders a task produces and should be cached.
- **Env inputs**: environment variables included in the hash.
- **Cache poisoning**: someone uploading bad outputs others then reuse.

## The task hash

Before running `build` for a project, the tool computes a hash of everything that can influence the output:

- the project's source files matching its **inputs** (Nx `inputs`/`namedInputs`, Turborepo `inputs`)
- the hashes of the **dependency** projects' relevant inputs or outputs (`^build` / `dependsOn`)
- the command/target configuration and runtime (Node version via `runtime` inputs in Nx)
- declared **environment variables** (Turborepo `env`, Nx `{ env: "API_URL" }` inputs)
- relevant lockfile portions and global inputs

If the hash exists in the cache, outputs (`dist/`, `.next/`, coverage) are restored and logs replayed: a **cache hit**. A shared **remote cache** (Nx Cloud / self-hosted Nx remote cache, Vercel Remote Cache, or a self-hosted Turborepo cache server) lets CI and developers reuse each other's results.

```json
// turbo.json (Turborepo 2.x uses "tasks"; 1.x used "pipeline")
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["tsconfig.base.json"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["src/**", "package.json", "next.config.js"],
      "outputs": [".next/**", "!.next/cache/**"],
      "env": ["NEXT_PUBLIC_API_BASE"]
    },
    "test": { "dependsOn": ["^build"], "outputs": ["coverage/**"] }
  }
}
```

## Correctness traps

- **Undeclared env var**: `NEXT_PUBLIC_API_BASE` is inlined at build time; if it is not in `env`, a build for prod can be served from a cache entry built with the dev value. (Turborepo 2 runs in strict env mode by default, which filters undeclared env vars from tasks.)
- **Missing outputs**: forgetting `outputs` means a hit restores nothing and later steps fail.
- **Non-hermetic tasks**: tasks that read the network or the clock produce different outputs for the same hash.
- **Cache poisoning**: if any PR build can write to the shared cache, a malicious PR can upload a tampered artifact under a hash main will later hit. Mitigate: only trusted CI (main/protected branches) writes; PRs read-only or use a separate namespace; developers read-only; use signed/verified entries where supported.

## Simulation: hashing and hits

```js run
const h = s => [...s].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(16).padStart(8, "0");
const graph = { "design-tokens": [], "ui-kit": ["design-tokens"], "shop-web": ["ui-kit"] };
function hashes(sources, env) {
  const memo = {};
  const hashOf = p => memo[p] ??= h(sources[p] + "|" + graph[p].map(hashOf).join(",") + "|" + (p === "shop-web" ? env.NEXT_PUBLIC_API_BASE : ""));
  return Object.fromEntries(Object.keys(graph).map(p => [p, hashOf(p)]));
}
const cache = new Set();
function run(label, sources, env) {
  const hs = hashes(sources, env);
  const line = Object.entries(hs).map(([p, x]) => `${p}:${cache.has(x) ? "hit" : "miss"}`).join(" ");
  Object.values(hs).forEach(x => cache.add(x));
  console.log(`${label.padEnd(18)} ${line}`);
}
const src = { "design-tokens": "blue=#00f", "ui-kit": "Button v1", "shop-web": "home page" };
run("first CI run", src, { NEXT_PUBLIC_API_BASE: "/api" });
run("same commit", src, { NEXT_PUBLIC_API_BASE: "/api" });
run("page edit", { ...src, "shop-web": "home page v2" }, { NEXT_PUBLIC_API_BASE: "/api" });
run("token change", { ...src, "design-tokens": "blue=#00e" }, { NEXT_PUBLIC_API_BASE: "/api" });
run("other env value", src, { NEXT_PUBLIC_API_BASE: "https://api.prod" });
```

## Exercise: cache write policy

Implement `cacheAccess(ctx)` returning `"read-write"`, `"read-only"` or `"none"`: CI on a protected branch -> read-write; CI on a PR from the same repo -> read-only; CI on a PR from a fork -> none; developer machines -> read-only; anything else -> none.

```js exercise id=cache-policy
function cacheAccess(ctx) {
  // TODO
  return "none";
}
const cases = [
  { actor: "ci", event: "push", branch: "main", protectedBranches: ["main", "release/*"] },
  { actor: "ci", event: "push", branch: "release/2.4", protectedBranches: ["main", "release/*"] },
  { actor: "ci", event: "pull_request", fork: false },
  { actor: "ci", event: "pull_request", fork: true },
  { actor: "developer" },
  { actor: "ci", event: "push", branch: "feature/x", protectedBranches: ["main", "release/*"] },
];
console.log(cases.map(cacheAccess).join(","));
```

```text expect id=cache-policy
read-write,read-write,read-only,none,read-only,none
```

```js solution id=cache-policy
function cacheAccess(ctx) {
  if (ctx.actor === "developer") return "read-only";
  if (ctx.actor !== "ci") return "none";
  if (ctx.event === "pull_request") return ctx.fork ? "none" : "read-only";
  if (ctx.event === "push") {
    const isProtected = ctx.protectedBranches.some(p => p.endsWith("/*") ? ctx.branch.startsWith(p.slice(0, -1)) : p === ctx.branch);
    return isProtected ? "read-write" : "none";
  }
  return "none";
}
const cases = [
  { actor: "ci", event: "push", branch: "main", protectedBranches: ["main", "release/*"] },
  { actor: "ci", event: "push", branch: "release/2.4", protectedBranches: ["main", "release/*"] },
  { actor: "ci", event: "pull_request", fork: false },
  { actor: "ci", event: "pull_request", fork: true },
  { actor: "developer" },
  { actor: "ci", event: "push", branch: "feature/x", protectedBranches: ["main", "release/*"] },
];
console.log(cases.map(cacheAccess).join(","));
```

## Interview check

**Q: What is in a task hash?**
> The project's input files, the hashes of its dependencies' tasks, the task configuration, declared environment variables, runtime/tool versions and relevant lockfile entries.

**Q: Why did a token change in design-tokens rebuild shop-web?**
> shop-web depends (transitively) on design-tokens, and dependency hashes are part of each task's hash, so the change propagates up the graph.

**Q: Prod showed the dev API URL. What happened with the cache?**
> The env var that is inlined at build time was not declared as a task input, so the prod build hit a cache entry built with the dev value. Declare it (or avoid build-time env for per-environment config).

**Q: How do you prevent remote cache poisoning?**
> Only trusted CI on protected branches writes; PRs and developers read only (forks no access); separate cache namespaces; treat the cache as part of the supply chain.

**Q: Remote caching vs Docker layer caching?**
> Remote task caching skips whole tasks (lint, test, build) per project based on input hashes; Docker layer caching skips image build layers when the layer's inputs are unchanged. They complement each other.
