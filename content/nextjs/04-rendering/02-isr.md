---
title: Incremental Static Regeneration
description: Time-based and on-demand regeneration, stale-while-revalidate on a virtual clock, and what each visitor actually sees.
minutes: 16
objectives:
  - Predict what every request sees around a revalidate window
  - Use revalidatePath, revalidateTag and updateTag correctly (16 semantics)
  - Explain ISR failure behaviour and its cost model
---

## Explain it like I'm 10

Incremental Static Regeneration lets a static page be refreshed without rebuilding the whole site. After a set time, the next visitor still gets the old page instantly, while Next.js makes a fresh one in the background for later visitors. You can also say "refresh now" after data changes.

Think of a bakery window. The bread on display is replaced every hour. The first customer after the hour still gets a loaf from the window while a fresh batch bakes; the next customer gets the fresh one.

Example: revalidate every 60 seconds. At 0 s the page is built. At 70 s a visitor gets the old page and triggers a rebuild. Once that rebuild finishes (say 5 s later, at 75 s), visitors get the new page.

**Words to know**
- **ISR**: regenerating static pages after deployment.
- **revalidate**: seconds after which a page is considered stale.
- **Stale-while-revalidate**: serve the old version while making a new one.
- **On-demand revalidation**: refreshing by path or tag from code, such as after an edit.
- **Virtual clock**: a fake timer to simulate time passing.

## Time-based ISR is stale-while-revalidate

With `revalidate = 60`, the page generated at `t=0` is **fresh** until `t=60`. The first request after
that **still gets the stale page instantly** and triggers a background regeneration. When that finishes,
the cache is replaced; later requests get the new page. Nobody waits for a render (unlike SSR).

```tsx
// previous model (no cacheComponents)
export const revalidate = 60;   // must be a static literal
// or per fetch:  fetch(url, { next: { revalidate: 60, tags: ["posts"] } })

// Next 16 with cacheComponents
async function getPosts() {
  "use cache";
  cacheLife("minutes");          // stale 5m (client), revalidate 1m, expire 1h
  cacheTag("posts");
  return db.posts.findMany();
}
```

The `Cache-Control` sent for ISR pages is `s-maxage=<revalidate>, stale-while-revalidate=<expireTime - revalidate>`
(since 15 the SWR value is finite; `expireTime` in `next.config` defaults to one year). With `revalidate = 900`
and `expireTime: 3600` the header is `s-maxage=900, stale-while-revalidate=2700`, so a CDN that honours it
reproduces the same behaviour at the edge.

If regeneration **throws**, Next.js keeps serving the last good page and retries on a later request.
That is a key reliability property: a broken CMS does not take the site down.

## On-demand revalidation (16 semantics)

| API | Where | Semantics |
|---|---|---|
| `revalidateTag(tag, "max")` | Server Actions, route handlers | mark stale; next request gets stale + triggers regen (SWR). The second argument is required in 16; one-arg form is deprecated and behaves like `{ expire: 0 }`. |
| `revalidateTag(tag, { expire: 0 })` | webhooks (route handlers) | expire now; next request blocks on a fresh render |
| `updateTag(tag)` | Server Actions only | expire and refresh within the same request: read-your-writes |
| `revalidatePath(path, type?)` | Server Actions, route handlers | invalidate a path (sugar over an internal path tag). From a Server Action the current UI updates immediately; from a route handler it is applied on next visit. |
| `refresh()` | Server Actions | re-render the client router's current page; does not touch the data cache |

Typical CMS webhook:

```ts
// app/api/revalidate/route.ts
export async function POST(req: Request) {
  if (req.headers.get("x-secret") !== process.env.REVALIDATE_SECRET) return new Response("no", { status: 401 });
  const { slug } = await req.json();
  revalidateTag(`post-${slug}`, "max");
  return Response.json({ ok: true });
}
```

## Simulation: ISR on a virtual clock

```typescript run
// Faithful to SWR semantics; simplification: one server instance, regeneration takes a fixed time.
function isr(revalidate: number, regenTime: number) {
  let version = 1, generatedAt = 0, regenUntil: number | null = null;
  const log: string[] = [];
  return {
    request(t: number) {
      if (regenUntil !== null && t >= regenUntil) { version++; generatedAt = regenUntil; regenUntil = null; }
      const age = t - generatedAt;
      if (age < revalidate) { log.push(`t=${t} HIT v${version}`); return; }
      if (regenUntil === null) { regenUntil = t + regenTime; log.push(`t=${t} STALE v${version} (regen starts, done t=${regenUntil})`); }
      else log.push(`t=${t} STALE v${version} (regen in progress)`);
    },
    log,
  };
}
const c = isr(60, 5);
for (const t of [10, 59, 61, 63, 66, 100, 130]) c.request(t);
console.log(c.log.join("\n"));
```

Note `t=130`: the page regenerated at `t=66` is fresh until `t=126`, so `t=130` is stale again.
ISR only regenerates **when traffic arrives**: a page nobody visits stays at its old version forever.

## Exercise: add on-demand revalidation

Extend the model with `revalidateTag(t, mode)`. `"max"` marks the entry stale (next request: STALE + regen).
`"expire"` expires it (next request: `MISS vN` blocking, where the render takes `regenTime` and the request
receives the **new** version). Print the log.

```typescript exercise id=isr-on-demand
function isr(revalidate: number, regenTime: number) {
  let version = 1, generatedAt = 0, regenUntil: number | null = null, forcedStale = false, expired = false;
  const log: string[] = [];
  return {
    revalidateTag(t: number, mode: "max" | "expire") {
      // TODO: set forcedStale or expired
      log.push(`t=${t} revalidateTag(${mode})`);
    },
    request(t: number) {
      if (regenUntil !== null && t >= regenUntil) { version++; generatedAt = regenUntil; regenUntil = null; }
      // TODO: handle expired (blocking MISS) before the normal checks
      const age = t - generatedAt;
      if (age < revalidate && !forcedStale) { log.push(`t=${t} HIT v${version}`); return; }
      if (regenUntil === null) { forcedStale = false; regenUntil = t + regenTime; log.push(`t=${t} STALE v${version} (regen)`); }
      else log.push(`t=${t} STALE v${version} (regen in progress)`);
    },
    log,
  };
}
const c = isr(3600, 5);
c.request(10); c.revalidateTag(20, "max"); c.request(30); c.request(40);
c.revalidateTag(50, "expire"); c.request(60); c.request(70);
console.log(c.log.join("\n"));
```

```text expect id=isr-on-demand
t=10 HIT v1
t=20 revalidateTag(max)
t=30 STALE v1 (regen)
t=40 HIT v2
t=50 revalidateTag(expire)
t=60 MISS v3 (blocking 5s)
t=70 HIT v3
```

```typescript solution id=isr-on-demand
function isr(revalidate: number, regenTime: number) {
  let version = 1, generatedAt = 0, regenUntil: number | null = null, forcedStale = false, expired = false;
  const log: string[] = [];
  return {
    revalidateTag(t: number, mode: "max" | "expire") {
      if (mode === "max") forcedStale = true; else expired = true;
      log.push(`t=${t} revalidateTag(${mode})`);
    },
    request(t: number) {
      if (regenUntil !== null && t >= regenUntil) { version++; generatedAt = regenUntil; regenUntil = null; }
      if (expired) {
        expired = false; forcedStale = false; regenUntil = null; version++; generatedAt = t + regenTime;
        log.push(`t=${t} MISS v${version} (blocking ${regenTime}s)`); return;
      }
      const age = t - generatedAt;
      if (age < revalidate && !forcedStale) { log.push(`t=${t} HIT v${version}`); return; }
      if (regenUntil === null) { forcedStale = false; regenUntil = t + regenTime; log.push(`t=${t} STALE v${version} (regen)`); }
      else log.push(`t=${t} STALE v${version} (regen in progress)`);
    },
    log,
  };
}
const c = isr(3600, 5);
c.request(10); c.revalidateTag(20, "max"); c.request(30); c.request(40);
c.revalidateTag(50, "expire"); c.request(60); c.request(70);
console.log(c.log.join("\n"));
```

## Interview check

**Q: With revalidate 60, what does the first visitor at t=61 see?**
> The stale page, instantly. Their request triggers a background regeneration; visitors after it completes get the new page.

**Q: What happens if the regeneration fails?**
> The last successfully generated page keeps being served; Next retries on a subsequent request. Errors are logged, not shown to users.

**Q: revalidateTag vs updateTag in Next 16?**
> `revalidateTag(tag, "max")` marks stale with stale-while-revalidate, usable from route handlers and actions. `updateTag(tag)` is Server-Action-only and expires plus refreshes in the same request so the user sees their own write immediately.

**Q: Why might ISR be wrong for a page that must show a price change within seconds?**
> Time-based ISR guarantees staleness up to the window plus regeneration time, and per-instance caches can disagree. Use on-demand invalidation on price change, or render the price dynamically (a Suspense hole under PPR).

**Q: You self-host on 4 pods. ISR pages disagree between refreshes. Why?**
> Each pod has its own filesystem/in-memory cache and regenerates independently, and `revalidateTag` on one pod does not reach the others. Configure a shared `cacheHandler` (e.g. Redis) and coordinate tags (module 09).
