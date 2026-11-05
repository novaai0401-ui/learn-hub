---
title: Streaming with Suspense
description: How loading.tsx and Suspense boundaries let the server flush HTML early and fill slow parts later.
minutes: 14
objectives:
  - Explain how streamed HTML is assembled in the browser
  - Place Suspense boundaries to improve TTFB and LCP without layout shift
  - Model the flush timeline of a page with several boundaries
---

## Explain it like I'm 10

Streaming means the server sends the page in pieces: fast parts first, slow parts later. Suspense boundaries, and loading files, mark which parts can arrive later, with a placeholder shown in the meantime. Users see something useful sooner instead of a blank screen.

Think of a restaurant bringing bread and drinks first while the main course cooks, instead of making you wait for everything at once.

Example: a product page's header is ready at once, the price needs 80 ms and the reviews 900 ms. With a Suspense boundary around each, the browser sees the header and skeletons straight away, the price appears at about 80 ms and the reviews at about 900 ms. Without streaming, nothing arrives until the slowest part is done.

**Words to know**
- **Streaming**: sending HTML in chunks over one response.
- **Suspense boundary**: a wrapper with a fallback for slow children.
- **loading.tsx**: a file that creates a Suspense boundary for a route segment.
- **Flush**: sending a chunk of HTML to the browser.
- **TTFB**: time to first byte, how soon the server starts responding.

## Why stream

A dynamic page without streaming waits for its **slowest** query before sending a byte. With streaming,
the server sends the shell immediately, then each Suspense boundary's content as soon as its data
resolves, as an extra HTML chunk containing the markup plus a tiny inline script that swaps it into the
fallback's place. One HTTP response, chunked transfer encoding.

```tsx
export default function Page() {
  return (
    <>
      <Header />                                   {/* in the first flush */}
      <Suspense fallback={<PriceSkeleton />}>
        <Price id="42" />                          {/* 80 ms */}
      </Suspense>
      <Suspense fallback={<ReviewsSkeleton />}>
        <Reviews id="42" />                        {/* 900 ms */}
      </Suspense>
    </>
  );
}
```

`loading.tsx` is shorthand for a Suspense boundary around the whole page of a segment, and it is
**prefetched**, so navigations show it instantly.

Details that matter:

- **Selective hydration**: React hydrates boundaries independently and prioritises the one the user interacts with.
- Status code and headers are sent with the first byte. A `notFound()` or `redirect()` thrown after streaming has started cannot change the status: Next emits a `<meta name="robots" content="noindex">` / client-side redirect instead. Do auth checks and `notFound()` **before** the first Suspense boundary when status matters.
- Proxies must not buffer: nginx needs `X-Accel-Buffering: no` or `proxy_buffering off`; some load balancers buffer by default. Otherwise you get streaming in dev and one big response in prod.
- Skeletons must reserve the same size as the content, or streaming causes CLS.
- Bots: Next detects crawlers by user agent and can serve them blocking (non-streamed) metadata (`htmlLimitedBots`).

## Simulation: flush timeline

```typescript run
type Boundary = { name: string; dataMs: number; parent?: string };
function timeline(shellMs: number, bounds: Boundary[]) {
  const ready: Record<string, number> = {};
  const resolve = (b: Boundary): number => {
    if (ready[b.name] !== undefined) return ready[b.name];
    const parentReady = b.parent ? resolve(bounds.find((x) => x.name === b.parent)!) : shellMs;
    // a nested boundary can only reveal once its parent has revealed
    return (ready[b.name] = Math.max(parentReady, shellMs + b.dataMs));
  };
  const events = [{ t: shellMs, what: "shell + all fallbacks" }, ...bounds.map((b) => ({ t: resolve(b), what: b.name }))];
  return events.sort((a, b) => a.t - b.t || a.what.localeCompare(b.what)).map((e) => `${String(e.t).padStart(4)}ms  ${e.what}`).join("\n");
}
console.log("streamed:");
console.log(timeline(20, [{ name: "price", dataMs: 80 }, { name: "reviews", dataMs: 900 }, { name: "review-photos", dataMs: 300, parent: "reviews" }]));
console.log("not streamed: first byte at", 20 + 900, "ms");
```

Simplification: real data fetches start in parallel when the render reaches them; a component that
awaits before rendering a child creates a waterfall.

## Exercise: where is LCP?

`lcpTime(bounds, lcpIn)` returns when the LCP element becomes visible, given the boundary that contains
it (`"shell"` means not suspended). Then decide whether moving the hero image out of Suspense helps.

```typescript exercise id=stream-lcp
type B = { name: string; dataMs: number };
function lcpTime(shellMs: number, bounds: B[], lcpIn: string): number {
  // TODO
  return 0;
}
const bounds = [{ name: "hero", dataMs: 400 }, { name: "recs", dataMs: 1200 }];
console.log("hero suspended:", lcpTime(30, bounds, "hero"));
console.log("hero in shell:", lcpTime(30, bounds, "shell"));
console.log("unknown:", lcpTime(30, bounds, "nope"));
```

```text expect id=stream-lcp
hero suspended: 430
hero in shell: 30
unknown: -1
```

```typescript solution id=stream-lcp
type B = { name: string; dataMs: number };
function lcpTime(shellMs: number, bounds: B[], lcpIn: string): number {
  if (lcpIn === "shell") return shellMs;
  const b = bounds.find((x) => x.name === lcpIn);
  return b ? shellMs + b.dataMs : -1;
}
const bounds = [{ name: "hero", dataMs: 400 }, { name: "recs", dataMs: 1200 }];
console.log("hero suspended:", lcpTime(30, bounds, "hero"));
console.log("hero in shell:", lcpTime(30, bounds, "shell"));
console.log("unknown:", lcpTime(30, bounds, "nope"));
```

## Interview check

**Q: How does streaming work at the HTTP level?**
> One response with chunked transfer encoding (or HTTP/2 frames). The first chunk has the shell with fallbacks; later chunks contain hidden markup plus inline scripts that move it into place, and the RSC payload for those parts.

**Q: Streaming works locally but not behind nginx. Why?**
> nginx buffers proxied responses. Disable buffering (`X-Accel-Buffering: no` header or `proxy_buffering off`), and check the ingress/load balancer too.

**Q: Can you return a 404 from inside a streamed Suspense boundary?**
> Not as an HTTP status, which has already been sent as 200. Next renders the not-found UI and adds a noindex meta. Call `notFound()` before any Suspense boundary if the status code matters.

**Q: Does streaming hurt SEO?**
> No: crawlers receive the full HTML once the stream completes. Next can serve known bots blocking metadata in the head. Put content that matters for LCP in the shell.

**Q: How do you avoid CLS with streaming?**
> Skeleton fallbacks with the same dimensions as the final content, fixed aspect ratios for media, and avoid boundaries that push content below them when they resolve.
