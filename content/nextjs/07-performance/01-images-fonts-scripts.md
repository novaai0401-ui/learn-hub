---
title: Images, fonts and scripts
description: What next/image, next/font and next/script actually do, their defaults in 16, and how they move LCP and CLS.
minutes: 15
objectives:
  - Configure next/image for local and remote images with correct sizes
  - Explain how next/font removes layout shift and third-party requests
  - Pick a next/script strategy for each third-party script
---

## Explain it like I'm 10

Images, fonts and scripts are often what make pages slow or jumpy. Next.js has three helpers. next/image serves images in the right size and format and saves space so the page does not jump. next/font downloads fonts at build time and avoids layout shifts. next/script controls when third-party scripts load.

Think of packing for a trip. Bring the right size of clothes (image sizes), pack them in advance (fonts at build time), and only unpack the beach gear when you reach the beach (scripts loaded later).

Example: a 4000-pixel photo is shown in a 400-pixel slot on a phone with a 2x screen. The browser needs about 800 pixels, so from the widths next/image offers it picks the 828-pixel version instead of the huge file.

**Words to know**
- **next/image**: optimised image component with sizes and lazy loading.
- **srcset / sizes**: lists of image widths and hints for which to use.
- **next/font**: self-hosted fonts with size-adjusted fallbacks.
- **next/script**: loads scripts with strategies like afterInteractive or lazyOnload.
- **LCP**: Largest Contentful Paint, when the main content appears.
- **CLS**: Cumulative Layout Shift, how much the page jumps around.

## next/image

What it does: serves resized, modern-format (AVIF/WebP) images from `/_next/image` on demand, generates
`srcset`, lazy-loads by default, and **requires dimensions** (`width`/`height`, a static import, or `fill`
inside a sized parent) so the browser reserves space: no CLS.

```tsx
import Image from "next/image";
import hero from "./hero.jpg";                     // static import: width/height/blurDataURL known at build

<Image src={hero} alt="..." loading="eager" fetchPriority="high" placeholder="blur" sizes="100vw" />          // LCP image
<Image src="https://cdn.acme.com/p/1.jpg" alt="..." width={400} height={300}
       sizes="(max-width: 768px) 100vw, 400px" />
```

- LCP image: mark it high priority. `priority` was deprecated in **16** in favour of `preload`; the 16 docs recommend `loading="eager"` or `fetchPriority="high"` in most cases, and `preload` (a `<link rel=preload>` in the head) only when needed.
- `sizes` matters: without it on a responsive image, the browser may download a too-large candidate.
- Remote hosts must be allow-listed with `images.remotePatterns` (`images.domains` deprecated in 16).
- 16 changed defaults: `minimumCacheTTL` 60 s -> **4 hours**, `qualities` -> `[75]` only, `imageSizes` drops `16`, local images with query strings need `images.localPatterns`, local IP upstreams blocked (`dangerouslyAllowLocalIP`), at most 3 redirects.
- Self-hosting: optimisation runs in your Node pods with `sharp` (bundled in standalone output) and is CPU heavy; cache `/_next/image` responses at the CDN/ingress, or use a `loader` for an external image CDN.

## next/font

```tsx
import { Inter } from "next/font/google";
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
export default function RootLayout({ children }) {
  return <html className={inter.variable}><body>{children}</body></html>;
}
```

- Google fonts are **downloaded at build** and self-hosted from your domain: no request to Google at runtime (privacy, no extra DNS/TLS).
- Generates a size-adjusted fallback font (`size-adjust`, `ascent-override`) so the swap does not shift text: lower CLS.
- Preloads the font files for the route that uses them. `next/font/local` for your own files.

## next/script

| strategy | When it loads | Use for |
|---|---|---|
| `beforeInteractive` | injected in the initial HTML, before hydration (root layout only) | bot detection, consent managers that must run first |
| `afterInteractive` (default) | after some hydration | tag managers, analytics |
| `lazyOnload` | browser idle | chat widgets, social embeds |
| `worker` (experimental) | Partytown web worker | heavy third parties (Pages Router only) |

Scripts load once per app even across navigations. `onLoad`/`onReady` need a Client Component.
Also: `@next/third-parties` for Google Tag Manager, Analytics, Maps and YouTube embeds.

## Simulation: choosing an image candidate

```typescript run
// Browser picks the smallest srcset width >= slot width * DPR. next/image builds srcset from deviceSizes + imageSizes.
const deviceSizes = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
const imageSizes = [32, 48, 64, 96, 128, 256, 384];           // 16 removed in Next 16
const all = [...imageSizes, ...deviceSizes].sort((a, b) => a - b);
function pick(slotCssPx: number, dpr: number) {
  const need = slotCssPx * dpr;
  return all.find((w) => w >= need) ?? all[all.length - 1];
}
console.log("400px slot @2x ->", pick(400, 2));
console.log("no sizes attr: browser assumes 100vw on a 1440px screen @2x ->", pick(1440, 2));
```

Simplification: real `srcset` for fixed-width images uses 1x/2x descriptors; with `sizes` it uses width descriptors as above.

## Exercise: script strategy

Return the `next/script` strategy for each third party.

```typescript exercise id=script-strategy
function strategy(kind: string): string {
  // TODO: consent-manager, analytics, chat-widget, tag-manager
  return "afterInteractive";
}
for (const k of ["consent-manager", "analytics", "chat-widget", "tag-manager"]) console.log(k, strategy(k));
```

```text expect id=script-strategy
consent-manager beforeInteractive
analytics afterInteractive
chat-widget lazyOnload
tag-manager afterInteractive
```

```typescript solution id=script-strategy
function strategy(kind: string): string {
  if (kind === "consent-manager") return "beforeInteractive";
  if (kind === "chat-widget") return "lazyOnload";
  return "afterInteractive";
}
for (const k of ["consent-manager", "analytics", "chat-widget", "tag-manager"]) console.log(k, strategy(k));
```

## Interview check

**Q: How does next/image prevent CLS?**
> It requires known dimensions (props, static import, or `fill` in a sized container) and renders width/height so the browser reserves the box before the image loads.

**Q: How do you speed up the LCP hero image?**
> Do not lazy-load it: `loading="eager"` + `fetchPriority="high"` (or `preload`; `priority` before 16), correct `sizes`, a modern format, and keep it out of Suspense boundaries so it is in the first HTML flush.

**Q: Why use next/font instead of a Google Fonts link?**
> Fonts are self-hosted at build (no runtime third-party request), preloaded, and paired with a metric-adjusted fallback so the swap causes no layout shift.

**Q: What should you watch when self-hosting image optimisation?**
> CPU and memory in pods (sharp), cache TTLs (16 default 4 h), allow-listed remotePatterns to avoid an open proxy, and caching `/_next/image` responses at the ingress/CDN; or offload to an image CDN with a custom loader.

**Q: Which next/image defaults changed in 16?**
> `minimumCacheTTL` 4 hours, `qualities` `[75]`, `16` removed from `imageSizes`, query strings on local images need `localPatterns`, local IPs blocked, `images.domains` and `next/legacy/image` deprecated, `priority` deprecated for `preload`.
