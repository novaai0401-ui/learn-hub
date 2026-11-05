---
title: Build output, Turbopack and Docker
description: What next build produces, output standalone and export, Turbopack as the 16 default, and a production Dockerfile.
minutes: 15
objectives:
  - Describe the .next output and the standalone and export modes
  - Explain the Turbopack default in 16 and the webpack opt-out
  - Write a small, non-root multi-stage Docker image for Next.js
---

## Explain it like I'm 10

next build turns your project into a ready-to-run app: compiled code, prerendered pages and a server. You can choose a standalone output that copies only the files the server needs, or a fully static export. Turbopack is the faster bundler that Next 16 uses by default. A Docker image packages the result to run anywhere.

Think of moving house. Instead of moving everything you own, a packer looks at what you actually use and fills just those boxes (standalone). Docker is the shipping container those boxes go in.

Example: output: "standalone" traces imports and copies only the needed node_modules, so the image might shrink from 1 GB to 150 MB.

**Words to know**
- **next build**: compiles and prerenders the app for production.
- **output: standalone**: a minimal server folder with traced dependencies.
- **output: export**: static HTML files with no server.
- **Turbopack**: the Rust-based bundler, default in Next 16.
- **File tracing**: finding which files the server actually needs.
- **Dockerfile**: instructions to build a container image.

## next build

Produces `.next/`: server bundles per route, client chunks in `.next/static` (content-hashed, immutable),
prerendered HTML/RSC for static routes, a build id, and manifests. `next start` serves it with Node.

| `output` | Result | Use |
|---|---|---|
| default | `.next` + needs full `node_modules` | `next start` on a VM |
| **`"standalone"`** | `.next/standalone/` with `server.js` and only the traced `node_modules` (via `@vercel/nft`) | Docker/Kubernetes: images of ~100-200 MB instead of 1 GB+ |
| `"export"` | static `out/` folder | CDN/S3/nginx only: no server, so no ISR, no Server Actions, no dynamic routes without `generateStaticParams`, no proxy, no default image optimisation |

Standalone does **not** copy `public/` or `.next/static` (they are meant for a CDN): copy them yourself.

## Turbopack (16)

- Default bundler for `next dev` **and** `next build` in 16 (previously opt-in with `--turbopack`). Rust-based, incremental, function-level caching; filesystem cache for dev and build enabled by default in 16.x.
- A custom `webpack()` config makes `next build` **fail** in 16 (to avoid silently ignoring it): migrate loaders to `turbopack.rules`, or build with `next build --webpack`.
- Config moved from `experimental.turbopack` to top-level `turbopack` (this project's `next.config.ts` uses `turbopack.rules` for Tailwind CSS).
- Webpack-era knobs to translate: `resolve.fallback` -> `turbopack.resolveAlias`, Sass `~` imports unsupported.

## Dockerfile (standalone)

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* must be present HERE (inlined). Prefer server-read config instead.
RUN npm run build            # next.config.ts: output: "standalone"

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=1001:0 /app/.next/standalone ./
COPY --from=build --chown=1001:0 /app/.next/static ./.next/static
COPY --from=build --chown=1001:0 /app/public ./public
# OpenShift runs with an arbitrary UID in group 0: give group 0 the owner's permissions
RUN mkdir -p .next/cache && chgrp -R 0 /app && chmod -R g=u /app
USER 1001
EXPOSE 3000
CMD ["node", "server.js"]
```

Notes: Node 20.9+ is required by Next 16. `HOSTNAME=0.0.0.0` so the server listens on the pod IP.
`.next/cache` must be writable for ISR and image cache (or use a cache handler). Cache `npm ci` and
`.next/cache` between CI runs (Tekton workspace / Harness cache step) to speed up builds.

## Simulation: file tracing for standalone

```typescript run
// nft follows imports from server entry points; only reachable packages are copied.
const deps: Record<string, string[]> = {
  "server.js": ["next", "app/page"], "app/page": ["react", "@/lib/db"], "@/lib/db": ["pg"],
  next: ["react", "styled-jsx"], react: [], pg: ["pg-protocol"], "pg-protocol": [], "styled-jsx": [],
};
const installed = ["next", "react", "pg", "pg-protocol", "styled-jsx", "eslint", "typescript", "vitest", "@playwright/test"];
const seen = new Set<string>();
const walk = (m: string) => { if (seen.has(m)) return; seen.add(m); (deps[m] ?? []).forEach(walk); };
walk("server.js");
const traced = installed.filter((p) => seen.has(p));
console.log("copied:", traced.join(", "));
console.log("left out:", installed.filter((p) => !seen.has(p)).join(", "));
```

Simplification: nft traces files (including dynamic `require` heuristics and `.node` binaries), not package names.

## Exercise: what does the deployment need?

Given an `output` mode and a list of features, return the features that **will not work**, sorted.
`export` breaks: `isr`, `server-actions`, `proxy`, `image-optimization`, `cookies`. `standalone` and
`default` break nothing. Unknown modes return `"invalid output"`.

```typescript exercise id=output-mode
function broken(mode: string, features: string[]): string {
  // TODO
  return "none";
}
const feats = ["static-pages", "isr", "server-actions", "image-optimization", "client-fetch"];
console.log(broken("export", feats));
console.log(broken("standalone", feats));
console.log(broken("serverless", feats));
```

```text expect id=output-mode
image-optimization,isr,server-actions
none
invalid output
```

```typescript solution id=output-mode
function broken(mode: string, features: string[]): string {
  if (mode === "standalone" || mode === "default") return "none";
  if (mode !== "export") return "invalid output";
  const bad = new Set(["isr", "server-actions", "proxy", "image-optimization", "cookies"]);
  const out = features.filter((f) => bad.has(f)).sort();
  return out.length ? out.join(",") : "none";
}
const feats = ["static-pages", "isr", "server-actions", "image-optimization", "client-fetch"];
console.log(broken("export", feats));
console.log(broken("standalone", feats));
console.log(broken("serverless", feats));
```

## Interview check

**Q: What does `output: "standalone"` do?**
> It traces the server's runtime dependencies and emits `.next/standalone` with a minimal `server.js` and only the needed `node_modules`, ideal for small Docker images. Copy `public` and `.next/static` yourself.

**Q: What breaks with `output: "export"`?**
> Everything that needs a server at request time: ISR/revalidation, Server Actions, proxy, cookies/headers, route handlers other than static GET, dynamic params not listed in `generateStaticParams`, and the default image optimiser.

**Q: Turbopack is the default in 16. What breaks on upgrade?**
> `next build` fails if a custom `webpack` config exists (from you or a plugin). Migrate to `turbopack` options (`rules`, `resolveAlias`) or keep webpack with `--webpack`.

**Q: Why does an OpenShift pod fail to write `.next/cache`?**
> OpenShift runs containers with a random non-root UID in group 0. Make writable paths group-owned by 0 with `g=u`, or mount an emptyDir, or move the cache to a shared handler.

**Q: How do you keep image builds fast in CI?**
> Multi-stage builds with dependency layer caching (`package-lock` copied first), persist `.next/cache` between runs, and build once then promote the same image through environments.
