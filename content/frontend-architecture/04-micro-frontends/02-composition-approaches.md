---
title: Composition approaches
description: Build-time packages, server-side and edge composition, client-side composition with Module Federation, import maps and single-spa, iframes and Web Components, with their trade-offs and a fragment composer with timeouts.
minutes: 16
objectives:
  - Compare build-time, server/edge and client-side composition on coupling, performance, isolation and SEO
  - Describe single-spa lifecycles, import maps, iframes and Web Components as composition tools
  - Implement a server-side fragment composer with per-fragment timeouts and fallbacks
---

## Explain it like I'm 10

Once a site is split into pieces, something has to put them together on the page. That can happen when building, on the server, at the edge, or in the browser, each with different trade-offs.

**Picture it:** making a photo collage. You could glue all photos onto one board before the party (build time). You could have a helper arrange them as each guest arrives (server). Or each guest could pin their own photo up when they come in (client). Glued boards are solid but must be redone for any change; pinning is flexible but messier.

**Tiny example:** a server asks the header, product, recommendations and footer services for their HTML, all at once. Recommendations needs 300 ms, but the server waits only 50 ms, so it shows a "popular items" fallback instead; the footer fails, so it gets an empty fallback. The page is ready in about 50 ms, not 300.

Iframes isolate completely but feel clunky; Web Components wrap pieces as custom HTML tags.

**Words to know:**
- **Composition**: assembling MFEs into one page.
- **Build-time integration**: MFEs installed as packages and bundled together.
- **Server-side / edge composition**: assembling HTML on a server or CDN.
- **Client-side composition**: loading pieces in the browser, such as with Module Federation.
- **Import map**: a browser feature mapping module names to URLs.
- **single-spa**: a framework that mounts and unmounts apps in the browser.
- **Fragment**: a piece of HTML from one service.

## The spectrum

| Approach | Where composed | Independent deploy | Runtime cost | Isolation | Notes |
|---|---|---|---|---|---|
| **Build-time packages** (`@acme/checkout` in package.json) | CI of the host | no: host must rebuild | lowest | none | really a modular monolith with versioned packages |
| **Server-side** (SSI, ESI, Podium, Next.js multi-zones, a BFF stitching HTML) | origin server | yes | low, good LCP and SEO | per request | needs fragment timeouts and fallbacks |
| **Edge-side** (ESI on a CDN, edge workers stitching fragments) | CDN edge | yes | low latency | per request | cache per fragment |
| **Client-side, Module Federation** | browser, at runtime | yes | shared deps negotiated | same JS realm | the most common SPA approach |
| **Client-side, import maps / SystemJS + single-spa** | browser | yes | similar | same realm | framework-agnostic orchestration |
| **Web Components** | browser | yes (if loaded at runtime) | per component | Shadow DOM for styles | framework-agnostic contract (attributes, events) |
| **iframes** | browser | yes | heavy (full document each) | strongest (separate realm, separate origin possible) | awkward routing, resizing, a11y and focus, shared auth |

Often the answer is a **mix**: server-side composition of page-level slices (routes) for performance and SEO, plus client-side federation for widgets that appear on many pages.

## Client-side orchestration

**single-spa** registers applications with an activity function and lifecycle hooks:

```js
import { registerApplication, start } from "single-spa";
registerApplication({
  name: "@acme/checkout",
  app: () => System.import("@acme/checkout"),      // or import() from a federated remote
  activeWhen: ["/checkout"],
  customProps: { authToken$ },
});
start();
// each app exports: bootstrap(), mount(props), unmount(props)  (all return promises)
```

**Import maps** let the browser resolve bare specifiers to URLs, so a deploy is "update the map":

```html
<script type="importmap">
{ "imports": {
    "@acme/checkout": "https://cdn.acme.com/checkout/4.2.1/main.js",
    "react": "https://cdn.acme.com/shared/react@18.3.1.js"
} }
</script>
```

**Web Components** give a neutral contract. Each MFE registers a custom element; the host passes data via attributes/properties and listens to DOM events:

```js
class CheckoutWidget extends HTMLElement {
  connectedCallback() {
    const root = this.attachShadow({ mode: "open" });  // style isolation
    this.unmount = mountReactApp(root, { cartId: this.getAttribute("cart-id") });
  }
  disconnectedCallback() { this.unmount(); }
}
customElements.define("acme-checkout", CheckoutWidget);
```

Caveats: Shadow DOM blocks global styles (good for isolation, painful for a shared design system unless tokens are CSS custom properties, which do inherit through the shadow boundary); React 19 supports custom elements properly (properties and custom events), earlier versions only passed attributes as strings.

**iframes** are the right tool when you need hard isolation: third-party or untrusted content, a legacy app you cannot touch, different security contexts. Communicate with `postMessage` and always check `event.origin`.

## Server-side fragment composition

The core problem of server composition is that the page is only as fast as the slowest fragment. Real implementations (Podium, Tailor, ESI) give each fragment a **timeout and a fallback**, and fetch them in parallel.

```js run
const sleep = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
const fragments = {
  header:  () => sleep(5,  "<header>Acme</header>"),
  recs:    () => sleep(300, "<section>recommendations</section>"),   // slow service
  product: () => sleep(10, "<main>Product 42</main>"),
  footer:  () => Promise.reject(new Error("503")),
};
const template = "{{header}}{{product}}{{recs}}{{footer}}";

async function compose(template, fragments, { timeoutMs, fallbacks }) {
  const names = [...template.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]);
  const results = await Promise.all(names.map(async name => {
    let timer;
    const timeout = new Promise(r => { timer = setTimeout(() => r({ name, html: fallbacks[name] ?? "", status: "timeout" }), timeoutMs); });
    const work = fragments[name]().then(
      html => ({ name, html, status: "ok" }),
      err => ({ name, html: fallbacks[name] ?? "", status: "error " + err.message }));
    const res = await Promise.race([work, timeout]);
    clearTimeout(timer);
    return res;
  }));
  results.forEach(r => console.log(`${r.name.padEnd(8)} ${r.status}`));
  return results.reduce((html, r) => html.replace(`{{${r.name}}}`, r.html), template);
}
const html = await compose(template, fragments, {
  timeoutMs: 50,
  fallbacks: { recs: "<section>popular items</section>", footer: "<footer></footer>" },
});
console.log(html);
```

The page renders in about 50 ms instead of 300 ms. Production versions also stream: flush the header as soon as it arrives, then the rest (HTTP chunked transfer, as React's streaming SSR does).

```js exercise id=critical
// Extend the composer: fragments marked critical must succeed; if a critical fragment fails
// or times out, compose should return "500" instead of HTML. Non-critical fragments fall back.
const sleep = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
async function compose(template, fragments, { timeoutMs, fallbacks, critical }) {
  // TODO: parallel fetch with timeout, fallbacks for non-critical, "500" if any critical fails
  return template;
}
const frags = {
  nav: () => sleep(5, "<nav/>"),
  cart: () => sleep(200, "<cart/>"),
  ads: () => Promise.reject(new Error("down")),
};
console.log(await compose("{{nav}}{{ads}}", frags, { timeoutMs: 40, fallbacks: {}, critical: ["nav"] }));
console.log(await compose("{{nav}}{{cart}}", frags, { timeoutMs: 40, fallbacks: {}, critical: ["cart"] }));
```

```text expect id=critical
<nav/>
500
```

```js solution id=critical
const sleep = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
async function compose(template, fragments, { timeoutMs, fallbacks, critical }) {
  const names = [...template.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]);
  const results = await Promise.all(names.map(async name => {
    let timer;
    const timeout = new Promise(r => { timer = setTimeout(() => r({ name, ok: false }), timeoutMs); });
    const work = fragments[name]().then(html => ({ name, ok: true, html }), () => ({ name, ok: false }));
    const res = await Promise.race([work, timeout]);
    clearTimeout(timer);
    return res;
  }));
  if (results.some(r => !r.ok && critical.includes(r.name))) return "500";
  return results.reduce((html, r) => html.replace(`{{${r.name}}}`, r.ok ? r.html : (fallbacks[r.name] ?? "")), template);
}
const frags = {
  nav: () => sleep(5, "<nav/>"),
  cart: () => sleep(200, "<cart/>"),
  ads: () => Promise.reject(new Error("down")),
};
console.log(await compose("{{nav}}{{ads}}", frags, { timeoutMs: 40, fallbacks: {}, critical: ["nav"] }));
console.log(await compose("{{nav}}{{cart}}", frags, { timeoutMs: 40, fallbacks: {}, critical: ["cart"] }));
```

(The slow `cart` promise keeps its timer alive after the race; the cell still finishes because the runner waits for the top-level promise, and the 200 ms timer then fires harmlessly.)

## Interview check

**Q: Compare iframes, Web Components and Module Federation for composition.**
> iframes give the strongest isolation (separate document and realm) at the cost of weight, awkward layout, routing, focus and shared auth. Web Components give a framework-neutral DOM contract with optional Shadow DOM style isolation but share the JS realm. Module Federation shares modules and dependencies inside one realm with the best runtime efficiency, but couples teams on shared versions and offers no isolation.

**Q: When is server-side composition better than client-side?**
> When first-load performance and SEO matter (content pages, product pages): HTML arrives assembled, LCP is earlier, and no client orchestration JS is needed. The trade-off is server infrastructure, fragment timeouts and harder client-side interactivity across fragments.

**Q: How do you stop one slow fragment from slowing the whole page?**
> Fetch fragments in parallel, give each a timeout and a fallback (cached version, placeholder, or nothing), mark only the essential ones as critical, and stream the response so early fragments flush first.

**Q: What does single-spa add on top of dynamic imports?**
> An orchestration layer: registered applications with activity functions tied to routes and a bootstrap/mount/unmount lifecycle, so multiple frameworks can be mounted and unmounted cleanly as the URL changes.

**Q: Why might a design system break inside Shadow DOM?**
> Global stylesheets do not cross the shadow boundary. Use CSS custom properties for tokens (they inherit), adopt shared constructable stylesheets (`adoptedStyleSheets`), or ship the component styles inside each shadow root.
