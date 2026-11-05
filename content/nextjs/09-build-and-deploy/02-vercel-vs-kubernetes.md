---
title: Vercel vs self-hosting on Kubernetes and OpenShift
description: What Vercel gives you for free and what you must rebuild with many replicas - shared cache handler, tag coordination, encryption keys, version skew and streaming.
minutes: 18
objectives:
  - List what breaks when Next.js runs on several pods
  - Configure cacheHandler, cacheHandlers, encryption key and deploymentId
  - Simulate per-pod vs shared ISR caches and tag invalidation
---

## Explain it like I'm 10

Vercel, the company behind Next.js, hosts Next.js apps and handles caching, scaling and deploys for you. If you host it yourself on Kubernetes or OpenShift with many copies of the server, you have to set up some of those pieces yourself, like a shared cache so every copy sees the same data, and matching keys and versions across copies.

Think of a chain of ice-cream shops. If each shop keeps its own list of today's flavours, one shop may say "sold out" while another still sells it. They need one shared list.

Example: three server pods each with their own cache. Revalidating a tag on pod 1 leaves pods 2 and 3 showing old prices. A shared cache handler fixes this.

**Words to know**
- **Vercel**: a hosting platform with built-in Next.js support.
- **Kubernetes / OpenShift**: systems for running many container copies.
- **Replica / pod**: one running copy of the server.
- **Cache handler**: a pluggable store for Next.js caches, often shared like Redis.
- **Encryption key**: the key Next.js uses to encrypt Server Action data; every pod must use the same one or actions fail.
- **Version skew**: browsers running an old build talking to servers running a new one.

## What a platform does for you

On Vercel: ISR/`use cache` storage is durable and shared, tag invalidation is global, static assets go to a
CDN, image optimisation is managed, version skew protection keeps old deployments alive, preview
deployments per branch, and functions scale per route. On your cluster, **you** own each of these.

## The multi-replica checklist

| Problem | Symptom | Fix |
|---|---|---|
| ISR / data cache on each pod's disk | different pods serve different versions; revalidation only on one pod | `cacheHandler: require.resolve("./cache-handler.js")` backed by Redis/S3 and `cacheMaxMemorySize: 0` (previous model) |
| `use cache` in-memory per pod (16) | cache hit ratio divided by replica count | `use cache: remote` with `cacheHandlers: { remote: ... }` |
| `revalidateTag` hits one pod | stale on other pods | tag index in shared store; implement `refreshTags()` in `cacheHandlers` (called before each request) |
| Server Action encryption key per build | "Failed to find Server Action" on some pods | same build artefact everywhere, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (base64 AES 16/24/32 bytes) |
| Rolling deploy mixes versions | 404 on old JS chunks, action mismatches | `deploymentId` (skew triggers hard reload), keep old static assets on CDN (`assetPrefix`), consistent `generateBuildId` if you rebuild per env |
| Streaming buffered by router/ingress | page arrives all at once | disable buffering (`X-Accel-Buffering: no`, HAProxy/OpenShift route settings) |
| Image optimisation CPU | high CPU pods | cache `/_next/image` at ingress/CDN, or external loader |
| Graceful shutdown | dropped requests on scale-down | handle SIGTERM (Next does), preStop sleep, readiness probe |

Cache handler sketch (previous model):

```js
// cache-handler.js - methods: get, set, revalidateTag, resetRequestCache
module.exports = class RedisCacheHandler {
  async get(key) { return deserialize(await redis.get(key)); }      // Buffers and Maps need custom serialisation
  async set(key, data, ctx) {
    await redis.set(key, serialize({ value: data, lastModified: Date.now(), tags: ctx.tags }), "EX", TTL);
    for (const t of ctx.tags ?? []) await redis.sadd(`tag:${t}`, key);   // tag index in shared store
  }
  async revalidateTag(tags) {
    for (const t of [].concat(tags)) { const keys = await redis.smembers(`tag:${t}`); if (keys.length) await redis.del(...keys); }
  }
  resetRequestCache() {}
};
```

```yaml
# OpenShift/Kubernetes deployment excerpt
env:
  - name: NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
    valueFrom: { secretKeyRef: { name: next-secrets, key: actions-key } }
  - name: REDIS_URL
    valueFrom: { secretKeyRef: { name: next-secrets, key: redis-url } }
readinessProbe: { httpGet: { path: /api/health, port: 3000 }, periodSeconds: 5 }
lifecycle: { preStop: { exec: { command: ["sleep", "10"] } } }
resources: { requests: { cpu: 500m, memory: 512Mi }, limits: { memory: 1Gi } }
```

Remember: in the previous model the Data Cache survives deploys if the handler does; `use cache` keys include
the build id so they never do.

## Simulation: per-pod vs shared cache

```typescript run
// Virtual clock. Each pod either has its own cache or uses a shared one. Simplified: regeneration is instant.
function cluster(pods: number, shared: boolean) {
  let version = 1;                                   // "truth" in the CMS
  const sharedStore = new Map<string, { v: number; stale: boolean }>();
  const local = Array.from({ length: pods }, () => new Map<string, { v: number; stale: boolean }>());
  const store = (p: number) => (shared ? sharedStore : local[p]);
  return {
    publish() { version++; },
    revalidateTag(onPod: number) { const e = store(onPod).get("/post"); if (e) e.stale = true; },
    get(p: number) {
      const s = store(p);
      const e = s.get("/post");
      if (!e) { s.set("/post", { v: version, stale: false }); return version; }
      if (e.stale) { const served = e.v; s.set("/post", { v: version, stale: false }); return served; }  // SWR
      return e.v;
    },
  };
}
for (const shared of [false, true]) {
  const c = cluster(3, shared);
  [0, 1, 2].forEach((p) => c.get(p));               // warm every pod with v1
  c.publish(); c.revalidateTag(0);                   // webhook lands on pod 0
  const seen: number[] = [];
  for (let r = 0; r < 6; r++) seen.push(c.get(r % 3));
  console.log(shared ? "shared:  " : "per-pod: ", seen.join(" "));
}
```

Per-pod: pods 1 and 2 never learn about the invalidation (they serve v1 until their own revalidate window).
Shared: one stale response (SWR), then everyone serves v2.

## Exercise: preflight a deployment

`preflight(cfg)` returns problems (in the order checked) for a multi-replica deployment: replicas > 1 without
`cacheHandler` -> `"shared cache"`; replicas > 1 without `encryptionKey` -> `"actions key"`; no `deploymentId`
-> `"version skew"`; `proxyBuffering` true -> `"streaming"`. Return `"ready"` when none.

```typescript exercise id=k8s-preflight
type Cfg = { replicas: number; cacheHandler?: string; encryptionKey?: string; deploymentId?: string; proxyBuffering: boolean };
function preflight(c: Cfg): string {
  // TODO
  return "ready";
}
console.log(preflight({ replicas: 3, proxyBuffering: true }));
console.log(preflight({ replicas: 1, deploymentId: "v42", proxyBuffering: false }));
console.log(preflight({ replicas: 4, cacheHandler: "redis", encryptionKey: "k", deploymentId: "v42", proxyBuffering: false }));
```

```text expect id=k8s-preflight
shared cache, actions key, version skew, streaming
ready
ready
```

```typescript solution id=k8s-preflight
type Cfg = { replicas: number; cacheHandler?: string; encryptionKey?: string; deploymentId?: string; proxyBuffering: boolean };
function preflight(c: Cfg): string {
  const p: string[] = [];
  if (c.replicas > 1 && !c.cacheHandler) p.push("shared cache");
  if (c.replicas > 1 && !c.encryptionKey) p.push("actions key");
  if (!c.deploymentId) p.push("version skew");
  if (c.proxyBuffering) p.push("streaming");
  return p.length ? p.join(", ") : "ready";
}
console.log(preflight({ replicas: 3, proxyBuffering: true }));
console.log(preflight({ replicas: 1, deploymentId: "v42", proxyBuffering: false }));
console.log(preflight({ replicas: 4, cacheHandler: "redis", encryptionKey: "k", deploymentId: "v42", proxyBuffering: false }));
```

## Interview check

**Q: You run Next.js on 6 OpenShift pods with ISR. What do you configure?**
> A shared `cacheHandler` (Redis) with `cacheMaxMemorySize: 0`, a shared tag index so `revalidateTag` works cluster-wide (`refreshTags` for `cacheHandlers` in 16), a fixed `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, the same image on all pods, `deploymentId` for skew, unbuffered streaming through the route, and CDN caching for `/_next/static`.

**Q: What is version skew and how does Next handle it?**
> During a rolling deploy, a browser on build A talks to a pod on build B: missing chunks, unknown action IDs, incompatible RSC. With `deploymentId`, assets carry `?dpl=` and navigations an `x-deployment-id` header; a mismatch forces a hard reload. Keeping old assets available on a CDN avoids 404s.

**Q: Why not just use a ReadWriteMany volume for `.next/cache`?**
> It works for sharing files, but concurrent regeneration races, file-locking and NFS latency are problems and tag invalidation still needs coordination; a purpose-built Redis handler is the documented approach.

**Q: What does Vercel give you that you must replicate?**
> Global durable cache and tag invalidation, CDN for static and ISR output, managed image optimisation, skew protection with old deployments kept alive, preview environments, per-route autoscaling.

**Q: How do you size and probe Next.js pods?**
> Memory for the in-process cache (or 0 with a handler), CPU for SSR and image optimisation; readiness on a lightweight route handler, preStop delay for connection draining, HPA on CPU or request rate.
