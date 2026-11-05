---
title: Critical path, resource hints and image strategy
description: Render-blocking resources and critical CSS, preconnect, dns-prefetch, preload, modulepreload, prefetch, fetchpriority and Early Hints, fonts, and a responsive-image strategy with srcset and sizes.
minutes: 16
objectives:
  - Identify the critical rendering path of a page and shorten it
  - Choose the right resource hint (preconnect, preload, modulepreload, prefetch, fetchpriority, 103 Early Hints) and avoid misuse
  - Predict which srcset candidate a browser picks from sizes and device pixel ratio
  - Define an image and font strategy for a large site
---

## Explain it like I'm 10

The critical path is everything the browser must fetch and process before it can show the first view. Resource hints let you tell the browser early what it will need. Images and fonts often decide how fast a page feels.

**Picture it:** cooking breakfast. You cannot serve until the toast and eggs are ready. Telling the kitchen "start the toaster now" before you have even sat down is a resource hint. Bringing a huge platter when the guest asked for one egg is like sending a giant image to a small phone.

**Tiny example:** inlining the small bit of CSS needed for the top of the page, and loading the rest later, lets it paint sooner. A hero image offers 400, 800, 1200 and 2000 pixel versions in `srcset`, and `sizes` says it fills a phone's width. A 375 px phone picks 400; a sharp 3x phone needs about 1125, so it picks 1200.

**Words to know:**
- **Critical path**: resources needed for the first render.
- **Render-blocking**: a resource that stops the page drawing until loaded.
- **Critical CSS**: the minimum styles for the first view.
- **preconnect / dns-prefetch**: open a connection / look up an address early.
- **preload / modulepreload / prefetch**: fetch now / fetch a module now / fetch later.
- **fetchpriority**: a hint to raise or lower a fetch's priority.
- **Early Hints (103)**: the server sending hints before the full response.
- **srcset / sizes**: image candidates / display width.

## The critical path

The critical path is the minimum chain of requests and work before the first meaningful render. Render-blocking by default: **CSS in `<head>`** and **classic scripts without `defer`/`async`**. Basics (from the JavaScript track): `defer` app scripts, inline small critical CSS, load the rest asynchronously, avoid `@import` chains in CSS, and server-render the LCP content.

A senior addition: count **round trips** in the chain, not files. HTML -> CSS -> font discovered in CSS -> text renders is three dependent fetches. HTML -> JS -> fetch API data -> render LCP image is four, which is why client-rendered pages struggle with LCP.

## Resource hints

| Hint | Does | Use for | Misuse |
|---|---|---|---|
| `<link rel="dns-prefetch" href="//cdn.x.com">` | DNS only | many third-party origins, low cost | |
| `<link rel="preconnect" href="https://cdn.x.com" crossorigin>` | DNS + TCP + TLS | the 1 to 3 origins needed early (image CDN, API) | too many: wasted sockets, CPU |
| `<link rel="preload" as="image\|font\|style\|script" href>` | fetch now, high priority, for **this** page | late-discovered critical resources: LCP background image, fonts (`crossorigin` required), critical CSS | preloading things not used soon (console warning after 3 s), duplicate downloads when `as`/`crossorigin` mismatch |
| `<link rel="modulepreload" href>` | fetch + parse + compile an ES module | module graphs that would otherwise be discovered one import at a time | |
| `<link rel="prefetch" href>` | low-priority fetch into HTTP cache for a **future** navigation | the next likely route's chunk | prefetching big resources on metered connections |
| `fetchpriority="high\|low"` on img/link/script, `fetch(url, { priority })` | adjust priority | LCP image high, below-fold carousel images low | marking everything high |
| **Speculation Rules** `<script type="speculationrules">` | prefetch or prerender whole next pages (Chromium) | MPA navigations | prerendering pages with side effects |
| **103 Early Hints** | server sends `Link: <...>; rel=preload` headers before the final response | let the browser start critical fetches while the server is still rendering HTML | |

## Fonts

- Self-host WOFF2, subset to the scripts you need (`unicode-range`), preload the one or two fonts used above the fold.
- `font-display: swap` shows fallback text immediately (risk: CLS when the font swaps), `optional` uses the font only if it arrives very quickly (no CLS, sometimes no web font on first view).
- Reduce swap CLS with fallback metric overrides (`size-adjust`, `ascent-override`, `descent-override`); `next/font` generates these automatically.
- Variable fonts replace several weight files with one.

## Images

Responsive images let the browser download only what it needs:

```html
<img
  src="/img/hero-800.avif"
  srcset="/img/hero-400.avif 400w, /img/hero-800.avif 800w, /img/hero-1200.avif 1200w, /img/hero-2000.avif 2000w"
  sizes="(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 600px"
  width="1200" height="675" alt="Team at work"
  fetchpriority="high" decoding="async">
```

The browser evaluates `sizes` (first matching media condition) to get the slot width in CSS px, multiplies by the device pixel ratio, and picks a candidate. Browsers may choose differently (for example, a larger cached image, or a smaller one under Save-Data), but the typical choice is the **smallest candidate whose width is at least slot x DPR**, else the largest.

```js run
function chooseCandidate(srcset, sizes, viewport, dpr) {
  const cands = srcset.split(",").map(s => { const [url, w] = s.trim().split(/\s+/); return { url, w: parseInt(w) }; })
    .sort((a, b) => a.w - b.w);
  let slot = null;
  for (const part of sizes.split(",").map(s => s.trim())) {
    const m = /^\(max-width:\s*(\d+)px\)\s+(.+)$/.exec(part);
    const len = m ? m[2] : part;
    if (!m || viewport <= Number(m[1])) {
      slot = len.endsWith("vw") ? (viewport * parseFloat(len)) / 100 : parseFloat(len);
      break;
    }
  }
  const needed = slot * dpr;
  const pick = cands.find(c => c.w >= needed) ?? cands.at(-1);
  return `${viewport}px @${dpr}x: slot ${slot}px, need ${needed}w -> ${pick.url}`;
}
const srcset = "hero-400.avif 400w, hero-800.avif 800w, hero-1200.avif 1200w, hero-2000.avif 2000w";
const sizes = "(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 600px";
for (const [vw, dpr] of [[375, 3], [375, 1], [1000, 2], [1440, 1], [1440, 2]]) console.log(chooseCandidate(srcset, sizes, vw, dpr));
```

Without `sizes`, the browser assumes `100vw` and a desktop user downloads a 2000w image for a 600 px slot.

```js exercise id=srcset
// Implement pick(widths, slotCssPx, dpr, maxDpr): like the browser choice above, but cap the DPR
// at maxDpr (many teams cap at 2: 3x images cost a lot for little visible gain).
// Return the chosen width.
function pick(widths, slotCssPx, dpr, maxDpr) {
  // TODO
  return 0;
}
const widths = [320, 640, 960, 1280, 1920];
console.log(pick(widths, 360, 3, 2));
console.log(pick(widths, 360, 3, 3));
console.log(pick(widths, 300, 1, 2));
console.log(pick(widths, 1200, 2, 2));
```

```text expect id=srcset
960
1280
320
1920
```

```js solution id=srcset
function pick(widths, slotCssPx, dpr, maxDpr) {
  const need = slotCssPx * Math.min(dpr, maxDpr);
  const sorted = [...widths].sort((a, b) => a - b);
  return sorted.find(w => w >= need) ?? sorted.at(-1);
}
const widths = [320, 640, 960, 1280, 1920];
console.log(pick(widths, 360, 3, 2));
console.log(pick(widths, 360, 3, 3));
console.log(pick(widths, 300, 1, 2));
console.log(pick(widths, 1200, 2, 2));
```

Image strategy for a large site:

1. **An image CDN** (Cloudinary, imgix, Akamai Image Manager, Next.js `next/image` loader, or a self-hosted resizer) generating widths and formats on demand, negotiated by `Accept` (AVIF, then WebP, then JPEG) with `Vary: Accept`.
2. A shared `<Image>` component in the design system that **requires** `width`/`height` (or aspect ratio) and `sizes`, defaults to `loading="lazy"`, and has a `priority` prop for the LCP image (`fetchpriority="high"`, no lazy, optional preload).
3. Lint/CI checks for oversized images (Lighthouse "properly size images") and an image byte budget.
4. `<picture>` with `<source media>` for art direction (a different crop on mobile), not just resolution switching.

## Interview check

**Q: preload vs prefetch vs preconnect?**
> preconnect opens the connection (DNS, TCP, TLS) to an origin early. preload fetches a specific resource needed by the current page at high priority. prefetch fetches something likely needed for a future navigation at idle, low priority, into the HTTP cache.

**Q: How can preload make performance worse?**
> It competes for bandwidth with resources that are more important; preloading too much delays the real critical path. Mismatched `as` or `crossorigin` cause double downloads, and unused preloads waste bytes.

**Q: What does `sizes` do and what happens without it?**
> It tells the browser the rendered slot width before layout, so it can pick a srcset candidate early. Without it the browser assumes 100vw and over-downloads on wide screens.

**Q: How do you load web fonts without hurting LCP or CLS?**
> Self-host subsetted WOFF2, preload the critical one or two, use `font-display: swap` with metric-adjusted fallbacks (or `optional`), and limit the number of families and weights (variable fonts help).

**Q: What are 103 Early Hints?**
> An informational HTTP response sent before the final one, carrying `Link` preload/preconnect headers, so the browser can start fetching critical CSS, fonts or connecting to origins while the server is still generating the HTML.
