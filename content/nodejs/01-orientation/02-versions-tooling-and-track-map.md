---
title: "Versions, tooling and how this track is organised"
description: The LTS release cycle, the flags and built-in tools a senior is expected to know, prerequisites and the module map.
minutes: 10
objectives:
  - Explain Node's even/odd release lines and why production pins an Active LTS
  - Know the modern built-ins (node --watch, --env-file, node --test, type stripping) and their versions
  - Navigate the rest of the track
---

## Explain it like I'm 10

Node ships a new major version twice a year: even numbers in April, odd numbers in October. Even-numbered ones become long-term support (LTS) versions that get security fixes for about 30 months; odd ones are short previews. Newer versions also have built-in tools that used to need extra packages, like a test runner and a file watcher. This lesson also lists what you should know first and how the track is laid out.

Think of a phone's operating system. Some versions get security updates for years (LTS), others are short-lived previews. Each update adds apps you no longer need to download separately.

Example: Node 22 and 24 are LTS lines (Node 20 reached end of life in April 2026). Instead of installing nodemon, you can run node --watch app.js, and node --test runs tests with no extra package. You pin the version in .nvmrc, the engines field and the Docker image so they cannot drift.

**Words to know**
- **LTS (Long-Term Support)**: a version maintained with fixes for an extended period.
- **Current release**: the newest line before it becomes LTS.
- **Flag**: a command-line option like --watch.
- **Built-in module**: functionality shipped with Node, like node:test.
- **Prerequisite**: something you should know before starting.

## Prerequisites

You should be comfortable with modern JavaScript: closures, prototypes, promises and `async/await`, and the browser event loop. The JavaScript track's async module covers those, and its lesson [Node.js event loop: phases, libuv, nextTick and backpressure](/learn/javascript/07-async/06-node-event-loop-libuv-and-streams) is the starting point for module 02 here. This track does **not** repeat that lesson; it goes deeper.

## The release cycle

Under the long-standing schedule:

* A new major ships every **April** (even) and **October** (odd).
* **Odd** majors are "Current" only and die after ~8 months.
* **Even** majors become **Active LTS** in October, then **Maintenance LTS**, reaching end of life about **30 months** after first release.
* Production runs an Active or Maintenance LTS. Running an EOL Node means no security patches, an audit finding in any regulated shop.

| Major | Released | Active LTS from | End of life |
|---|---|---|---|
| 20 | Apr 2023 | Oct 2023 | Apr 2026 |
| 22 | Apr 2024 | Oct 2024 | Apr 2027 |
| 24 | May 2025 | Oct 2025 | Apr 2028 |

Pin the version in three places so they cannot drift: `.nvmrc` / `.node-version` (developers), `"engines": { "node": ">=22" }` in `package.json` (with `engine-strict` in CI), and the base image tag in the Dockerfile (`node:22-alpine` or better a digest).

```js run
// Model of the classic schedule: even = LTS, odd = short-lived Current.
function lifecycle(major) {
  const year = 2023 + Math.floor((major - 20) / 2);           // 20 -> 2023, 22 -> 2024, ...
  if (major % 2 === 1) return { major, kind: "Current only", released: `Oct ${year}`, eol: `Jun ${year + 1}` };
  return { major, kind: "LTS", released: `Apr ${year}`, activeLts: `Oct ${year}`, eol: `Apr ${year + 3}` };
}
for (const m of [20, 21, 22, 24]) console.log(lifecycle(m));
```

(The model ignores small date shifts, such as Node 24 shipping in May.)

## Built-ins that replaced dependencies

| Need | Old answer | Built-in | Since |
|---|---|---|---|
| Restart on change | nodemon | `node --watch app.js` | 18.11 (stable 22) |
| Load `.env` | dotenv | `node --env-file=.env app.js`, `process.loadEnvFile()` | 20.6 / 21.7 |
| Test runner | mocha/jest | `node --test`, `node:test`, `node:assert` | 18 (stable 20) |
| HTTP client | axios/node-fetch | global `fetch` (undici) | 18 (stable 21) |
| Run TypeScript | ts-node | type stripping: `node app.ts` | flag in 22.6, on by default in 23.6 and 22.18 |
| Sandboxing | none | `--permission` with `--allow-fs-read=...` | experimental 20, stable 23.5 and 22.13 (lesson 03) |
| Profiling | external | `--cpu-prof`, `--heap-prof`, `--inspect` | 12+ |

Type stripping only erases types (no `enum`, no `namespace` with values, no type checking). You still run `tsc --noEmit` in CI.

```bash
node --version                 # v22.x
node --inspect=0.0.0.0:9229 server.js      # attach Chrome DevTools / VS Code
node --max-old-space-size=1536 server.js   # V8 old-space limit in MiB
NODE_OPTIONS="--enable-source-maps" node dist/server.js
```

## How this track is organised

```text
01 Orientation           what Node is, versions, this map, modern built-ins (node:, env files, TS, permissions, SEA)
02 Runtime internals     thread pool, event loop in depth, AsyncLocalStorage
03 Modules & packages    CJS/ESM, exports resolution, npm/pnpm, semver, lockfiles
04 Core APIs             fs/path, EventEmitter, Buffer
05 Streams               backpressure, pipeline, Transform, async iteration, errors/destroy, Web Streams
06 HTTP & APIs           http, keep-alive/agents, HTTP/2 flow control + HPACK, fetch/undici tuning, REST + zod
07 Frameworks            Express, Fastify, NestJS
08 Auth & security       JWT/sessions/OAuth, OWASP, ReDoS, rate limiting
09 Reliability & ops     errors & exit codes, config/secrets, pino/OTel, testing
10 Performance & scaling profiling, leaks, workers/cluster, SIGTERM, LB scaling, diagnostics_channel, ELU, memory limits, addons
11 Node for front ends   BFF, GraphQL + DataLoader, Node vs Deno vs Bun
12 Interview prep        rapid fire, scenarios, design
```

```js exercise id=orient-semver-engines
// "engines": { "node": ">=22 <25" }. Write satisfies(version) for this one range only:
// parse "v22.11.0" style strings and return true when 22 <= major < 25.
function satisfies(version) {
  // TODO
  return false;
}
console.log(["v20.18.0", "v22.11.0", "v24.1.0", "v25.0.0"].map(v => `${v} ${satisfies(v)}`).join("\n"));
```

```text expect id=orient-semver-engines
v20.18.0 false
v22.11.0 true
v24.1.0 true
v25.0.0 false
```

```js solution id=orient-semver-engines
function satisfies(version) {
  const major = Number(version.replace(/^v/, "").split(".")[0]);
  return major >= 22 && major < 25;
}
console.log(["v20.18.0", "v22.11.0", "v24.1.0", "v25.0.0"].map(v => `${v} ${satisfies(v)}`).join("\n"));
```

## Interview check

**Q: Which Node version would you run in production and why?**
> An Active LTS (or Maintenance LTS with a plan to move). Even majors get ~30 months of security fixes; odd majors are short-lived and never LTS.

**Q: How do you keep developer, CI and container Node versions aligned?**
> `.nvmrc`/`.node-version` for local, `engines` in package.json enforced in CI, and a pinned base image (tag or digest) in the Dockerfile; Renovate/Dependabot to bump all three together.

**Q: Can Node run TypeScript directly now?**
> Yes, by type stripping: on by default from 23.6 and 22.18. It erases annotations only, does not type check, and rejects TS-only runtime syntax such as `enum` unless `--experimental-transform-types`. Type checking stays in `tsc`.

**Q: What replaced dotenv and nodemon?**
> `--env-file` / `process.loadEnvFile()` (20.6+/21.7+) and `--watch` (18.11+). Production config still comes from the environment, not a file in the image.

**Q: What does `--max-old-space-size` do and when do you set it in a container?**
> It caps V8's old-generation heap in MiB. The default is derived from the memory Node detects, which on older versions or odd cgroup setups may not match the container limit, so setting it explicitly (about 75% of the limit) leaves room for buffers, native memory and stacks so the kernel OOM killer does not strike before V8 GCs.
