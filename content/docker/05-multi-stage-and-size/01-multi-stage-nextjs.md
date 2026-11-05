---
title: Multi-stage builds for Node and Next.js
description: Separate deps, build and runtime stages, use Next.js standalone output, and compute what actually ships in the final image.
minutes: 16
objectives:
  - Explain what a multi-stage build keeps and discards
  - Write a production Dockerfile for Next.js with output standalone
  - Calculate final image size from stage contents
---

## Explain it like I'm 10

A multi-stage build uses several FROM sections in one Dockerfile. Early stages install tools and build the app. The final stage copies only what is needed to run, so the shipped image is small.

Think of baking. You use a messy kitchen with bowls, flour and mixers (build stages), but you only carry the finished cake to the party (final stage). Nobody needs to bring the mixer.

Tiny example: stage deps installs packages, stage build runs next build with output standalone, and stage runner copies only the standalone server, static files and public folder. A single-stage image with all node_modules is about 1.2 GB; the standalone image on a slim base is about 200-250 MB, or about 150 MB on distroless.

**Words to know**
- **Multi-stage build**: a Dockerfile with several FROM stages.
- **Stage**: one FROM section, often named with AS.
- **COPY --from**: copies files from an earlier stage.
- **Next.js standalone output**: a build mode producing a minimal server with only needed files.
- **Runtime image**: the final image that runs in production.
- **Image size**: how much space the image uses, which affects pull time.

## The idea

Each `FROM` starts a new stage. Only the **last stage** (or `--target`) becomes the image; earlier stages are
scratch space. `COPY --from=<stage>` pulls just the artefacts across. Compilers, dev dependencies, source and caches
stay behind.

## Next.js standalone

`output: 'standalone'` in `next.config.js` makes `next build` trace the files the server needs and write
`.next/standalone/` with a minimal `server.js` and only the required `node_modules`. It does **not** copy `public/`
or `.next/static/` (normally served by a CDN), so you copy them yourself.

```js
// next.config.js
module.exports = { output: "standalone" };
```

```dockerfile
# syntax=docker/dockerfile:1
ARG NODE=node:22-bookworm-slim

FROM ${NODE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM ${NODE} AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM ${NODE} AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

Points to defend:

* `HOSTNAME=0.0.0.0`: the standalone server binds to `HOSTNAME`; on some platforms that variable is the container
  hostname, so the server would listen only on that interface and port-forwarding fails.
* `CMD ["node","server.js"]`, not `npm start`: PID 1 receives SIGTERM (module 06).
* The runtime stage never sees source code, devDependencies or the npm cache.
* For a plain Node API: `npm ci --omit=dev` in a separate prod-deps stage and copy `dist/` + that `node_modules`.
* `sharp` for `next/image` must match the runtime libc; build and run on the same distro family.

Typical sizes: single-stage with full `node_modules` ~1.2 GB; standalone on `-slim` ~200-250 MB; on distroless ~150 MB.

## Simulation: image size calculator

```js setup
function finalImageSize(stages, target) {
  // stages: { name: { base: sizeMB | stageName, adds: [{ what, mb, from? }] } }
  // A stage's size = base size + its own adds. COPY --from adds the copied artefact size only.
  const memo = {};
  function size(name) {
    if (name in memo) return memo[name];
    const s = stages[name];
    const base = typeof s.base === "number" ? s.base : size(s.base);
    return (memo[name] = base + s.adds.reduce((t, a) => t + a.mb, 0));
  }
  const t = stages[target];
  return { target, mb: size(target), breakdown: [["base", typeof t.base === "number" ? t.base : size(t.base)], ...t.adds.map((a) => [a.what, a.mb])] };
}
const nextStages = {
  deps:    { base: 200, adds: [{ what: "node_modules (all)", mb: 650 }] },
  build:   { base: "deps", adds: [{ what: "source", mb: 40 }, { what: ".next build output", mb: 180 }] },
  runtime: { base: 200, adds: [{ what: ".next/standalone", mb: 45 }, { what: ".next/static", mb: 12 }, { what: "public", mb: 8 }] },
};
```

```js run
console.log(finalImageSize(nextStages, "build").mb, "MB if you shipped the build stage");
console.log(finalImageSize(nextStages, "runtime"));
```

Simplified: sizes are uncompressed and additive; real images compress for transfer (often 2-3x smaller over the wire).

## Exercise: switch the runtime base

Replace the runtime base (200 MB `bookworm-slim`) with a distroless Node image of 130 MB and print the new runtime
size, then the saving versus shipping the build stage, as `runtime=<n> saved=<m>`.

```js exercise id=size-calc
// TODO: build a modified copy of nextStages
console.log("runtime=0 saved=0");
```

```text expect id=size-calc
runtime=195 saved=875
```

```js solution id=size-calc
const s = { ...nextStages, runtime: { ...nextStages.runtime, base: 130 } };
const runtime = finalImageSize(s, "runtime").mb;
const build = finalImageSize(s, "build").mb;
console.log(`runtime=${runtime} saved=${build - runtime}`);
```

## Exercise: what is missing?

The team wrote a runtime stage that copies only `.next/standalone`. Given the files the browser requests, print the
paths that will 404 (served from neither standalone nor copied dirs), joined by `,`.

```js exercise id=standalone-missing
const copied = [".next/standalone"];
const requests = ["/", "/_next/static/chunks/main.js", "/favicon.ico", "/api/health"];
// "/" and "/api/*" are served by server.js; "/_next/static/*" needs .next/static; other files need public/
// TODO
```

```text expect id=standalone-missing
/_next/static/chunks/main.js,/favicon.ico
```

```js solution id=standalone-missing
const copied = [".next/standalone"];
const requests = ["/", "/_next/static/chunks/main.js", "/favicon.ico", "/api/health"];
const needs = (r) => r === "/" || r.startsWith("/api/") ? ".next/standalone" : r.startsWith("/_next/static/") ? ".next/static" : "public";
console.log(requests.filter((r) => !copied.includes(needs(r))).join(","));
```

## Interview check

**Q: What does a multi-stage build buy you?**
> Build tooling, source, dev dependencies and caches stay in intermediate stages; the final image holds only runtime
> artefacts. Smaller, faster to pull, fewer CVEs, and independent stages build in parallel under BuildKit.

**Q: What does Next.js `output: 'standalone'` produce, and what must you add?**
> `.next/standalone` with a `server.js` and a traced, minimal `node_modules`. You must copy `.next/static` and `public`
> yourself (or serve them from a CDN), and set `HOSTNAME=0.0.0.0` and `PORT`.

**Q: Why not `npm start` as CMD?**
> npm adds a parent process that historically did not forward signals reliably, and a shell may be involved. Run
> `node server.js` directly as PID 1 (or behind tini).

**Q: How would you debug the build stage?**
> `docker build --target build -t web:build .` then `docker run --rm -it web:build sh`.

**Q: How do you keep devDependencies out of a plain Node API image?**
> A prod-deps stage with `npm ci --omit=dev` (copy its node_modules), a build stage with all deps for TypeScript
> compilation (copy only `dist/`), or `npm prune --omit=dev` after building in the same stage.
