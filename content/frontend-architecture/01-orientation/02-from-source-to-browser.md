---
title: From source to the browser
description: The end-to-end path of front-end code, from TypeScript in a repo to pixels on a user's screen, and where each later module plugs in.
minutes: 12
objectives:
  - Trace the stages from source to running code (transpile, bundle, minify, hash, deploy, fetch, parse, execute, render)
  - Estimate download cost from size, round trips and bandwidth
  - Locate where bundlers, CDNs and the browser each make the app fast or slow
---

## Explain it like I'm 10

This lesson follows front-end code on its whole journey, from the files a developer writes to pixels on a user's screen, and shows where each later topic fits.

**Picture it:** making a cake for a shop. You write a recipe (source code), translate it into steps the kitchen understands (compile), mix everything into a few trays (bundle), deliver them to shops near customers (CDN), and finally the customer unboxes and eats it (the browser downloads, runs and draws the page). Every step can be slow or fast.

**Tiny example:** a TypeScript file is turned into JavaScript, combined with others into a 200 KB bundle, compressed to about 60 KB, cached near the user, downloaded, parsed and run, and then the page paints. Shrinking any step makes the page appear sooner.

**Words to know:**
- **Source code**: what developers write, such as TypeScript and CSS.
- **Compile / transpile**: convert code into a form browsers run.
- **Bundle**: one or a few files combining many modules.
- **CDN**: content delivery network, servers near users that serve files.
- **Parse**: the browser reading code before running it.
- **Paint**: drawing pixels on the screen.

## The pipeline

```text
 repo (TS/TSX, CSS, assets)
   |  transpile      Babel / SWC / esbuild / tsc: syntax down-levelling, JSX, types stripped
   |  bundle         Webpack / Rollup / Rolldown / Turbopack: module graph -> chunks
   |  optimise       tree shaking, minify (Terser/SWC/esbuild), CSS extraction, images
   |  fingerprint    main.3f9a1c.js  (contenthash -> immutable caching)
   v
 CI artifact  -> container image / static bucket -> CDN edge
   |
   v  browser
 DNS -> TCP/TLS (or QUIC) -> HTML -> discover CSS/JS -> download -> parse/compile -> execute
   -> hydrate / render -> paint -> user input (INP)
```

Every arrow is a place a senior engineer can win or lose seconds:

- **Transpile target** decides how much polyfill and down-levelled code ships (module 03).
- **Chunking** decides how much JS the first route pays for (module 02).
- **Hashing** decides whether repeat visits download anything (module 02, module 07).
- **Discovery** decides when the browser even knows it needs a resource (resource hints, module 07).
- **Parse and execute** is CPU on the user's device. A 300 kB gzipped bundle can be 1 MB+ of JS to parse; on a mid-range phone that is hundreds of milliseconds.

## A first cost model

Download time is roughly `round trips x RTT + bytes / bandwidth`. A new connection costs DNS + TCP + TLS (often 3 RTTs over TCP with TLS 1.2, fewer with TLS 1.3 or HTTP/3). Then requests that are only discovered after an earlier file arrives add more RTTs: a **request chain**.

```js run
// Model a request waterfall. Each resource starts after its dependency finishes.
const RTT = 0.1;                 // seconds
const BW = 1.5e6 / 8;            // 1.5 Mbit/s in bytes per second (slow 4G-ish)
const resources = [
  { name: "html",     bytes: 20e3,  after: null, newConn: true },
  { name: "app.css",  bytes: 40e3,  after: "html" },
  { name: "app.js",   bytes: 180e3, after: "html" },
  { name: "font.woff2", bytes: 30e3, after: "app.css" },   // discovered only from CSS
];
const done = {};
for (const r of resources) {
  const start = r.after ? done[r.after] : 0;
  const rtts = r.newConn ? 3 : 1;             // DNS+TCP+TLS for the first, 1 RTT afterwards
  done[r.name] = start + rtts * RTT + r.bytes / BW;
  console.log(`${r.name.padEnd(11)} start ${start.toFixed(2)}s end ${done[r.name].toFixed(2)}s`);
}
```

The font waits for the CSS, which waits for the HTML: a three-step chain. `<link rel="preload" as="font" crossorigin>` in the HTML would move it to start with the CSS. That is the whole idea of the critical path, covered properly in module 07.

> Simplification: real browsers use parallel connections or HTTP/2 multiplexing, TCP slow start, and priorities. The model is only for reasoning about chains and byte counts.

```js exercise id=waterfall
// Implement finish(resources, rtt, bw): returns the time (seconds, 2 decimals as a string)
// when the LAST resource finishes. Same rules as above: a resource starts when its
// `after` dependency ends; it costs 1 RTT plus bytes / bw.
function finish(resources, rtt, bw) {
  // TODO
  return "0.00";
}
const rs = [
  { name: "html", bytes: 10000, after: null },
  { name: "css", bytes: 20000, after: "html" },
  { name: "js", bytes: 50000, after: "html" },
  { name: "font", bytes: 10000, after: "css" },
];
console.log(finish(rs, 0.1, 100000));
rs[3].after = "html";     // preloaded: discovered from the HTML
console.log(finish(rs, 0.1, 100000));
```

```text expect id=waterfall
0.80
0.80
```

```js solution id=waterfall
function finish(resources, rtt, bw) {
  const done = {};
  for (const r of resources) {
    const start = r.after ? done[r.after] : 0;
    done[r.name] = start + rtt + r.bytes / bw;
  }
  return Math.max(...Object.values(done)).toFixed(2);
}
const rs = [
  { name: "html", bytes: 10000, after: null },
  { name: "css", bytes: 20000, after: "html" },
  { name: "js", bytes: 50000, after: "html" },
  { name: "font", bytes: 10000, after: "css" },
];
console.log(finish(rs, 0.1, 100000));
rs[3].after = "html";
console.log(finish(rs, 0.1, 100000));
```

With these numbers html ends at 0.10 + 0.10 = 0.20, css at 0.20 + 0.10 + 0.20 = 0.50, js at 0.20 + 0.10 + 0.50 = 0.80, font at 0.50 + 0.10 + 0.10 = 0.70. So the last finisher is the JS and preloading the font does not move the total. The lesson: **optimise the longest chain**, not the one you happen to notice.

## Interview check

**Q: Walk me through what happens between `git push` and a user seeing the new UI.**
> CI installs, type-checks, tests, transpiles and bundles; output files get content hashes; assets are uploaded to a bucket/CDN and the HTML (short cache) is deployed last so it references the new hashed files. The browser fetches HTML, discovers CSS and JS, downloads, parses, executes, hydrates and paints. Old hashed files stay available for users on the previous HTML.

**Q: Why deploy hashed assets before the HTML?**
> If the HTML goes first, users can receive HTML pointing to files that do not exist yet, causing 404s and a broken page. Assets first, HTML last, and keep old assets around for a while.

**Q: What is a request chain and why does it matter?**
> A resource that is only discovered after another one downloads (font from CSS, chunk from JS, image from a JS-rendered component). Each link adds at least one RTT. Flattening chains with preload, inlining or server rendering is often worth more than shaving bytes.

**Q: Why is bundle size more than a network problem?**
> JS must be parsed, compiled and executed on the main thread. Gzipped size understates the cost; uncompressed JS size drives CPU time, which hurts LCP (for client-rendered pages) and INP.

**Q: Where in the pipeline would you look first for a slow first load?**
> The waterfall: the longest critical chain, render-blocking CSS/JS, the LCP resource's discovery time, and the size of the initial JS. Then CPU (long tasks during hydration). Measure in the field before and after.
