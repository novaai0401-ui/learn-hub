---
title: "Node vs Deno vs Bun"
description: How the three runtimes differ in engine, security model, tooling, Node compatibility and maturity, and how to answer "would you switch?" in an interview.
minutes: 11
objectives:
  - Compare Node, Deno and Bun on engine, APIs, security model, tooling and compatibility
  - Write runtime-portable code using web-standard APIs
  - Give a balanced recommendation for an enterprise platform
---

## Explain it like I'm 10

Node is not the only way to run JavaScript on a server. Deno is built with security permissions and TypeScript support from the start. Bun focuses on speed and bundles many tools in one. They differ in engine, security, tools, how well they run existing Node code, and how mature they are. Interviews often ask whether you would switch.

Think of three bicycle brands. One is the trusted classic everyone services (Node). One comes with built-in locks and lights (Deno). One is a lightweight racer with lots of extras (Bun). The best choice depends on the trip.

Example: Deno blocks file access unless you run it with --allow-read. Bun can run many Node projects directly and install packages very quickly.

**Words to know**
- **Runtime**: the program that executes JavaScript outside the browser.
- **Deno**: a runtime with a permission-based security model.
- **Bun**: a runtime using JavaScriptCore with built-in bundler, test runner and package manager.
- **JavaScriptCore**: Safari's JavaScript engine, used by Bun.
- **Node compatibility**: how well existing Node code and packages run.

## The landscape

| | Node.js | Deno (2.x) | Bun (1.x) |
|---|---|---|---|
| Engine | V8 | V8 | JavaScriptCore (Safari's engine) |
| Written in | C++ (+ libuv) | Rust (+ Tokio) | Zig (+ C++) |
| TypeScript | type stripping built in (no checking) | runs TS natively, `deno check` type-checks | runs TS/JSX natively (transpiles) |
| Security | full access; opt-in `--permission` model | **deny by default**: `--allow-net`, `--allow-read=...` | full access |
| Modules | CJS + ESM, npm | ESM first; `npm:` specifiers since 1.28 and `package.json` since 1.31, with full npm/`node_modules`/workspaces compatibility in 2.0 | CJS + ESM, npm, very fast installer |
| Built-in tooling | test runner, watch, `--env-file`, SEA | fmt, lint, test, bench, compile, LSP, JSR registry | package manager, bundler, test runner (Jest-like), SQLite, `Bun.serve` |
| Node compat | the reference | high (`node:` modules) | high, with gaps in less common APIs and native addons |
| Governance | OpenJS Foundation, LTS cadence | Deno Land Inc. | Oven, acquired by Anthropic (announced in early December 2025); still MIT-licensed and developed in the open |

All three implement **web-standard APIs**: `fetch`, `Request`/`Response`, Web Streams, `URL`, `crypto.subtle`, `AbortController`, `structuredClone`. Code written against them (and frameworks built on them such as Hono, or Next.js route handlers) ports between runtimes, Cloudflare Workers and other edge platforms.

```js
// Portable handler: the same function runs on Deno.serve, Bun.serve, Node (via @hono/node-server
// or a small adapter), and edge workers.
export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/health") return new Response("ok");
    return Response.json({ path: url.pathname, ua: req.headers.get("user-agent") });
  },
};
```

```js run
// Run the portable handler here: the worker has Request/Response-like globals in browsers;
// we model them minimally so the cell works in any runtime.
class Res { constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.headers = init.headers ?? {}; }
  static json(o, init) { return new Res(JSON.stringify(o), { ...init, headers: { "content-type": "application/json" } }); } }
const handler = { async fetch(req) {
  const url = new URL(req.url);
  if (url.pathname === "/health") return new Res("ok");
  return Res.json({ path: url.pathname, ua: req.headers.get("user-agent") });
} };
const mkReq = (url, ua) => ({ url, headers: new Map([["user-agent", ua]]) });
for (const [url, ua] of [["http://x/health", "kube-probe/1.30"], ["http://x/api/orders", "deno/2.1"]]) {
  const r = await handler.fetch(mkReq(url, ua));
  console.log(r.status, r.body);
}
```

## Where each shines

* **Node**: the default for enterprises: LTS policy, the deepest ecosystem (native addons, APM agents, OTel instrumentation, database drivers), every cloud and platform (OpenShift base images, serverless runtimes) supports it, and hiring is easy. It has absorbed many ideas from the others (test runner, watch, env files, type stripping, permissions).
* **Deno**: security-sensitive scripting and services (permission flags), batteries-included tooling with zero config, first-class TypeScript, Deno Deploy at the edge.
* **Bun**: speed of the developer loop (install, test, start-up), all-in-one tooling. Teams often adopt `bun install` or `bun test` in development before adopting the runtime in production.

Benchmarks showing Bun or Deno serving "3x more requests" are usually hello-world HTTP; real services are dominated by I/O, DB drivers and your own code, so measure your workload.

```js exercise id=runtime-choice
// Score runtimes for a team's requirements. Each requirement lists which runtimes satisfy it
// fully. Return the runtimes sorted by score (desc, then name), formatted "name:score".
// Expected: node:5 deno:3 bun:2
const requirements = {
  "LTS with long support windows": ["node"],
  "APM agent and OTel auto-instrumentation support": ["node"],
  "deny-by-default permissions": ["deno"],
  "native TypeScript execution": ["node", "deno", "bun"],
  "web-standard fetch/Response": ["node", "deno", "bun"],
  "approved base images on the platform": ["node"],
};
function score(reqs) {
  // TODO
  return "";
}
console.log(score(requirements));
```

```text expect id=runtime-choice
node:5 deno:3 bun:2
```

```js solution id=runtime-choice
const requirements = {
  "LTS with long support windows": ["node"],
  "APM agent and OTel auto-instrumentation support": ["node"],
  "deny-by-default permissions": ["deno"],
  "native TypeScript execution": ["node", "deno", "bun"],
  "web-standard fetch/Response": ["node", "deno", "bun"],
  "approved base images on the platform": ["node"],
};
function score(reqs) {
  const s = { node: 0, deno: 0, bun: 0 };
  for (const list of Object.values(reqs)) for (const r of list) s[r]++;
  return Object.entries(s).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => `${k}:${v}`).join(" ");
}
console.log(score(requirements));
```

## Interview check

**Q: What are the main differences between Node, Deno and Bun?**
> Node: V8 + libuv, the most mature ecosystem and LTS. Deno: V8 + Rust, secure by default with permission flags, built-in TS and tooling, broadly npm compatible since 2.0 (npm: specifiers since 1.28). Bun: JavaScriptCore + Zig, focused on speed and an all-in-one toolchain with high Node compatibility.

**Q: Would you move your production services to Bun?**
> Not by default: evaluate against our real workload, check compatibility of drivers, native addons and APM/OTel tooling, base-image support on our platform and the support policy. Adopting Bun's installer or test runner in dev is a lower-risk first step.

**Q: What does Deno's permission model protect against?**
> A compromised dependency or script reading files, env vars or making network calls it was not granted, which mitigates supply-chain attacks. Node has an opt-in permission model (`--permission`, stable in 23.5) with a similar idea.

**Q: How do you write code that runs on all three plus the edge?**
> Target web-standard APIs (`fetch`, `Request`/`Response`, Web Streams, Web Crypto), avoid Node-only modules in shared code or isolate them behind adapters, and use runtime-agnostic frameworks (Hono) or the platform adapters of Next.js/Remix.

**Q: Why do runtime benchmarks often mislead?**
> They measure trivial handlers where runtime overhead dominates. Real services spend time in I/O, database drivers, serialisation and business logic, so differences shrink; benchmark your own service.
