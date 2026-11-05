---
title: Hydration errors
description: Why server and client renders diverge, the usual culprits, how to debug them and a mismatch detector you build.
minutes: 16
objectives:
  - Explain hydration and what React 19 does on a mismatch
  - Recognise the common causes and their correct fixes
  - Build a detector that diffs server and client render output
---

## Explain it like I'm 10

Hydration is when React in the browser takes over HTML made by the server. If the browser draws something different from what the server sent, you get a hydration error. Common causes are things that differ between the two, such as the current time, random numbers, or reading browser-only values during render.

Think of a jigsaw printed by the server and the browser checking each piece matches its own picture. If the clock on the server's picture says 10:00 and the browser's says 10:01, the pieces do not match.

Example: rendering new Date().toLocaleTimeString() gives different text on server and client. Fix: show it after mount in an effect, or mark that one element to ignore the difference.

**Words to know**
- **Hydration**: attaching React to server-rendered HTML.
- **Hydration mismatch**: client output differs from server HTML.
- **Browser-only API**: something like window or localStorage that does not exist on the server.
- **suppressHydrationWarning**: an attribute to ignore a known one-element text difference.
- **Invalid nesting**: HTML like a div inside a p, which the browser repairs differently.

## What hydration is

The server sends HTML. In the browser, React renders the same Client Components again and **attaches**
to the existing DOM instead of recreating it. It assumes the first client render produces the same output
as the server. When it does not, React 19 logs a single diff-style error ("Hydration failed because the
server rendered text didn't match the client") and **re-renders that subtree on the client** up to the
nearest Suspense boundary: slower, flicker, lost state, and in some cases mismatched attributes are left unpatched.

## Common causes and fixes

| Cause | Example | Fix |
|---|---|---|
| Time | `new Date().toLocaleTimeString()` in render | render on server only, or set it in `useEffect`; format with fixed timezone/locale |
| Locale/timezone | `toLocaleDateString()` differs server (UTC) vs browser | pass explicit `timeZone` and locale, or format on server and pass a string |
| Randomness | `Math.random()` keys / ids | `useId()` for ids; seed or generate on server and pass down |
| Browser-only APIs | `typeof window !== "undefined" ? a : b` in render | `useEffect` + state, `useSyncExternalStore` with a server snapshot, or `dynamic(..., { ssr: false })` |
| Storage | theme from `localStorage` in render | cookie read on server, or inline script + `suppressHydrationWarning` on `<html>` (next-themes pattern) |
| Invalid HTML nesting | `<p><div/></p>`, `<a>` in `<a>`, `<tr>` outside `<tbody>` | fix markup; the browser parser rewrote the DOM |
| Browser extensions | Grammarly/translation inject attributes into `<body>` | not your bug; `suppressHydrationWarning` on `body` if noisy |
| Data differs | client fetches newer data on mount and renders it in the first pass | render the server-provided data first; update after mount |

`suppressHydrationWarning` silences only **one level** (that element's attributes/text), and only hides the
warning; it does not make the content correct. Use it for timestamps or theme attributes intentionally different.

Debugging: the Next dev overlay shows the diff with `+ client / - server`; reproduce with JS disabled to view
server HTML; compare `view-source` against the Elements panel; disable extensions; check `TZ` env of the pod.

## Simulation: mismatch detector

```typescript run
// Renders are strings like '<div class="a"><span>12:00</span></div>'. Tokenise and diff in order.
function tokens(html: string) { return html.match(/<[^>]+>|[^<]+/g) ?? []; }
function detect(server: string, client: string) {
  const s = tokens(server), c = tokens(client);
  const n = Math.max(s.length, c.length);
  for (let i = 0; i < n; i++) {
    if (s[i] !== c[i]) {
      const kind = !s[i] || !c[i] ? "extra node" : s[i].startsWith("<") !== c[i].startsWith("<") ? "node type" : s[i].startsWith("<") ? "tag/attribute" : "text";
      return { mismatch: true, at: i, kind, server: s[i] ?? null, client: c[i] ?? null };
    }
  }
  return { mismatch: false };
}
const render = (env: { now: string; isBrowser: boolean }) =>
  `<p>Rendered at <time>${env.now}</time></p>${env.isBrowser ? '<button>Install app</button>' : ""}`;
console.log(detect(render({ now: "10:00", isBrowser: false }), render({ now: "10:00", isBrowser: false })));
console.log(detect(render({ now: "10:00", isBrowser: false }), render({ now: "10:01", isBrowser: true })));
console.log(detect('<div class="light">x</div>', '<div class="dark">x</div>'));
```

Simplification: React compares fibers against DOM nodes, not strings, and its recovery re-renders from the
nearest Suspense boundary.

## Exercise: diagnose the cause

`cause(snippet)` classifies a render snippet into one of: `"time"` (uses `new Date` or `Date.now`),
`"random"` (`Math.random`), `"browser-api"` (`window`, `localStorage`, `navigator`), `"nesting"` (a `<div>`
inside a `<p>`), else `"ok"`. Check in that order.

```typescript exercise id=hydration-cause
function cause(src: string): string {
  // TODO
  return "ok";
}
const snippets = [
  "<span>{new Date().toLocaleTimeString()}</span>",
  "<li key={Math.random()}>x</li>",
  "{typeof window !== 'undefined' && <Install/>}",
  "<p>Intro <div>block</div></p>",
  "<span>{props.label}</span>",
];
for (const s of snippets) console.log(cause(s));
```

```text expect id=hydration-cause
time
random
browser-api
nesting
ok
```

```typescript solution id=hydration-cause
function cause(src: string): string {
  if (/new Date\(|Date\.now\(/.test(src)) return "time";
  if (/Math\.random\(/.test(src)) return "random";
  if (/\bwindow\b|localStorage|navigator/.test(src)) return "browser-api";
  if (/<p[\s>][^]*<div[\s>]/.test(src)) return "nesting";
  return "ok";
}
const snippets = [
  "<span>{new Date().toLocaleTimeString()}</span>",
  "<li key={Math.random()}>x</li>",
  "{typeof window !== 'undefined' && <Install/>}",
  "<p>Intro <div>block</div></p>",
  "<span>{props.label}</span>",
];
for (const s of snippets) console.log(cause(s));
```

## Interview check

**Q: What is a hydration error and what does React do about it?**
> The first client render of a server-rendered subtree differs from the server HTML. React reports the mismatch and falls back to client rendering that subtree (to the nearest Suspense boundary), discarding the server HTML there.

**Q: Why is `typeof window !== "undefined"` in render a bug?**
> It evaluates differently on server and client in the same render pass, producing different output. Gate browser-only UI behind `useEffect`/state or `useSyncExternalStore` with a server snapshot, or load it with `ssr: false`.

**Q: How do you render a timestamp without a mismatch?**
> Format on the server with explicit locale/timezone and pass the string, or render a placeholder and set the local time in an effect; for an intentionally different value, `suppressHydrationWarning` on that element.

**Q: Hydration errors only in production on Kubernetes. What do you check?**
> Pod `TZ`/locale vs users, `Intl` data in the Node image (full ICU), environment variables that differ between server and client builds, CDN-modified HTML (minifiers, injected scripts), and stale HTML from a previous deploy served with new JS.

**Q: How does next-themes avoid a flash and mismatch for dark mode?**
> It injects a blocking inline script that sets the class on `<html>` before paint, and you put `suppressHydrationWarning` on `<html>` because that attribute intentionally differs from the server render.
