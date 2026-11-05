---
title: Routing, shared state and communication
description: Who owns the URL, how MFEs navigate each other, what state may be shared, custom DOM events and a typed pub/sub bus with replay, and keeping the design system consistent.
minutes: 17
objectives:
  - Design two-level routing (shell owns top-level paths, each MFE owns its sub-tree)
  - Choose communication mechanisms (URL, props, custom events, a pub/sub bus, shared services) by coupling
  - Implement a pub/sub event bus with namespaced topics, versioned payloads, replay and unsubscribe
  - Keep design-system consistency across independently deployed MFEs
---

## Explain it like I'm 10

When several micro-frontends share one page, they must agree who controls the address bar, how they move between pages, and how they talk to each other without becoming tangled.

**Picture it:** shops in a shopping centre. The centre owns the map and signs (routing). Shops do not reach into each other's tills (no shared state), but they can use the public announcement system: "a customer just added a basket item" (events). Everyone also follows the centre's style rules so it looks like one place.

**Tiny example:** the cart MFE publishes "cart:updated with count 3". The header MFE listens and shows 3. A new header loaded later can ask the bus to replay the last message, so it shows 3 at once.

The most tangled option, a shared global store everyone writes to, should be avoided.

**Words to know:**
- **Routing**: mapping URLs to screens.
- **Shell / host**: the outer app that usually owns the top-level route.
- **Custom event**: a browser event with your own name and data.
- **Pub/sub bus**: a publish-subscribe channel for messages.
- **Replay**: delivering the last message to new subscribers.
- **Coupling**: how much pieces depend on each other.
- **Design system**: shared components and styles.

## Routing

**The shell owns the top level**: `/search/*` goes to search, `/checkout/*` to checkout. Each MFE owns everything below its prefix with its own router configured with a `basename`.

```text
URL /checkout/payment?step=2
 shell router:     /checkout/*  -> mount <CheckoutRemote basename="/checkout" />
 checkout router:  /payment     -> <PaymentStep />
```

Rules that keep this sane:

- **One history.** All routers must share the same `window.history` (one `BrowserRouter` instance in the shell passing a `navigate` function, or each MFE listening to `popstate`). Two routers both pushing state cause double renders and broken back buttons.
- **Cross-MFE navigation by URL, not by import.** Checkout navigating to an order page calls `navigate("/account/orders/42")`; it never imports account's components.
- **Route manifests.** Each MFE declares its prefixes in the registry so the shell can lazy-load it and 404 correctly.
- **Deep links and SSR.** Hard refresh on `/checkout/payment` must work: the server (or CDN rewrite) serves the shell for every MFE prefix.

## Communication, from least to most coupled

| Mechanism | Use for | Coupling |
|---|---|---|
| **URL** (path, query) | navigation, shareable state (filters, selected id) | lowest; survives reloads |
| **Props / attributes** from shell to MFE | context the shell owns (user, locale, feature flags) | contract = prop types |
| **Custom DOM events** | fire-and-forget notifications ("cart:updated") | contract = event name + detail schema |
| **Pub/sub bus** (shared module or `window` singleton) | many-to-many events, late subscribers needing the last value | contract = topics + payload versions |
| **Shared services** (auth client, analytics, feature flags) provided by the shell | cross-cutting capabilities | API contract, singleton |
| **Shared global store** (one Redux store for all MFEs) | almost never | highest: every team depends on every team's state shape |

```js
// Custom DOM events: native, framework-neutral
window.dispatchEvent(new CustomEvent("acme:cart:updated", { detail: { v: 1, count: 3 } }));
window.addEventListener("acme:cart:updated", e => setBadge(e.detail.count));
```

Prefer each MFE owning its **server state** (fetching from its own BFF) over sharing client state. Two MFEs needing the same data should each fetch it (with HTTP caching) or subscribe to an event, rather than reading each other's stores.

## A pub/sub bus

```js run
function createBus() {
  const subs = new Map();          // topic -> Set of handlers
  const last = new Map();          // topic -> last payload (for replay)
  return {
    publish(topic, payload) {
      if (!/^[a-z]+:[a-z-]+$/.test(topic)) throw new Error(`bad topic ${topic}: use <domain>:<event>`);
      last.set(topic, payload);
      for (const h of subs.get(topic) ?? []) {
        try { h(payload); } catch (e) { console.log(`handler for ${topic} failed: ${e.message}`); }  // isolate MFEs
      }
    },
    subscribe(topic, handler, { replay = false } = {}) {
      if (!subs.has(topic)) subs.set(topic, new Set());
      subs.get(topic).add(handler);
      if (replay && last.has(topic)) handler(last.get(topic));
      return () => subs.get(topic).delete(handler);         // unsubscribe on unmount
    },
  };
}
const bus = createBus();               // in production: one instance, shared as a MF singleton or on window
const unsubHeader = bus.subscribe("cart:updated", p => console.log(`header badge -> ${p.count}`));
bus.subscribe("cart:updated", () => { throw new Error("analytics bug"); });
bus.publish("cart:updated", { v: 1, count: 2 });
// recommendations MFE mounts later and wants the current value
bus.subscribe("cart:updated", p => console.log(`recs sees count ${p.count}`), { replay: true });
unsubHeader();
bus.publish("cart:updated", { v: 1, count: 3 });
try { bus.publish("CartUpdated", {}); } catch (e) { console.log(e.message); }
```

Design notes that come up in interviews:

- **Namespaced topics** (`<domain>:<event>`) owned by the publishing team, documented like an API.
- **Versioned payloads** (`v: 1`). Add fields freely; for breaking changes publish `v: 2` alongside `v: 1` until consumers migrate.
- **Isolation**: a throwing subscriber must not break the publisher or other subscribers.
- **Unsubscribe on unmount**, or a remounted MFE leaks handlers and handles events twice.
- **Replay** only for state-like topics. Pure events ("payment:submitted") should not replay.

```js exercise id=bus
// Implement createBus with: subscribe(topic, fn) -> unsubscribe fn; publish(topic, payload);
// and versioning: subscribe(topic, fn, { version }) only receives payloads whose `v` equals version
// (default: receive all). Handlers run in subscription order.
function createBus() {
  // TODO
  return { subscribe() { return () => {}; }, publish() {} };
}
const bus = createBus();
const log = [];
bus.subscribe("user:login", p => log.push(`all:${p.v}`));
const off = bus.subscribe("user:login", p => log.push(`v1:${p.name}`), { version: 1 });
bus.subscribe("user:login", p => log.push(`v2:${p.user.name}`), { version: 2 });
bus.publish("user:login", { v: 1, name: "ann" });
bus.publish("user:login", { v: 2, user: { name: "ann" } });
off();
bus.publish("user:login", { v: 1, name: "bob" });
console.log(log.join(" "));
```

```text expect id=bus
all:1 v1:ann all:2 v2:ann all:1
```

```js solution id=bus
function createBus() {
  const subs = new Map();
  return {
    subscribe(topic, fn, { version } = {}) {
      const entry = { fn, version };
      if (!subs.has(topic)) subs.set(topic, []);
      subs.get(topic).push(entry);
      return () => subs.set(topic, subs.get(topic).filter(e => e !== entry));
    },
    publish(topic, payload) {
      for (const { fn, version } of subs.get(topic) ?? []) {
        if (version === undefined || version === payload.v) fn(payload);
      }
    },
  };
}
const bus = createBus();
const log = [];
bus.subscribe("user:login", p => log.push(`all:${p.v}`));
const off = bus.subscribe("user:login", p => log.push(`v1:${p.name}`), { version: 1 });
bus.subscribe("user:login", p => log.push(`v2:${p.user.name}`), { version: 2 });
bus.publish("user:login", { v: 1, name: "ann" });
bus.publish("user:login", { v: 2, user: { name: "ann" } });
off();
bus.publish("user:login", { v: 1, name: "bob" });
console.log(log.join(" "));
```

## Shared-state anti-patterns

Most MFE outages that are not deploy-related come from state that two teams touch without a contract. The ones interviewers probe:

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| **One global store** (a shared Redux store, reducers injected by each MFE) | every deploy can break another team's selectors; reducer and middleware versions must stay compatible | each MFE owns its store; publish events or expose a small query API |
| **Reading another MFE's store or context directly** (`import { store } from "checkout/store"`) | a compile-time-looking import that is really a runtime coupling to internals | an exposed, versioned facade (`checkout/api` with `getCartCount()`), or the event bus with replay |
| **`window.*` globals** (`window.user`, `window.cart`) | no owner, no type, no version, race conditions on who sets it first | shell-provided services passed as props or through a shared singleton module with a typed API |
| **Shared `localStorage`/`sessionStorage` keys** | schema changes break the other team on the next page load, with no error at deploy time | namespace keys per MFE (`checkout:v2:draft`), treat any cross-MFE key as a versioned contract |
| **Duplicated server state** (two MFEs each caching `/me` and disagreeing after an update) | stale UI, double requests | one owner of the data (often the shell for user/session), others subscribe or refetch on an event |
| **Shared mutable singleton with version skew** (two copies of a store library because the singleton share failed) | two sources of truth that silently diverge | `singleton: true` plus `strictVersion` for stateful libraries; fail fast |
| **Synchronous cross-MFE calls during render** | one MFE's slowness or exception blocks another's render | async events, error boundaries per MFE, timeouts |

The common fix is the same principle as microservices: **each piece of state has exactly one owner**, other MFEs see it only through a published, versioned contract (props, events, a facade), and the shell owns the cross-cutting state (session, locale, feature flags, theme).

```js exercise id=state-lint
// Lint MFE runtime access logs for anti-patterns. Each access is { mfe, kind, target } where kind is one of
// "window-write", "window-read", "storage", "import", "event". Rules (report each finding once, in input order):
//  - "window-write" of any target by any MFE other than "shell"       -> "<mfe>: writes window.<target>"
//  - "storage" whose target does not start with "<mfe>:"                -> "<mfe>: un-namespaced storage key <target>"
//  - "import" whose target is "<otherMfe>/<path>" and path is not "api" -> "<mfe>: imports internals of <target>"
//    (an import of its own "<mfe>/..." is fine)
//  - "event" and "window-read" are fine.
// Return the findings, or ["clean"].
function lint(accesses) {
  // TODO
  return ["clean"];
}
console.log(lint([
  { mfe: "shell", kind: "window-write", target: "acmeConfig" },
  { mfe: "checkout", kind: "window-write", target: "cart" },
  { mfe: "checkout", kind: "storage", target: "checkout:v2:draft" },
  { mfe: "search", kind: "storage", target: "recentSearches" },
  { mfe: "account", kind: "import", target: "checkout/store" },
  { mfe: "account", kind: "import", target: "checkout/api" },
  { mfe: "account", kind: "import", target: "account/hooks" },
  { mfe: "search", kind: "event", target: "cart:updated" },
  { mfe: "checkout", kind: "window-write", target: "cart" },
]).join("\n"));
```

```text expect id=state-lint
checkout: writes window.cart
search: un-namespaced storage key recentSearches
account: imports internals of checkout/store
```

```js solution id=state-lint
function lint(accesses) {
  const out = [];
  const add = f => { if (!out.includes(f)) out.push(f); };
  for (const { mfe, kind, target } of accesses) {
    if (kind === "window-write" && mfe !== "shell") add(`${mfe}: writes window.${target}`);
    if (kind === "storage" && !target.startsWith(`${mfe}:`)) add(`${mfe}: un-namespaced storage key ${target}`);
    if (kind === "import") {
      const [owner, ...rest] = target.split("/");
      if (owner !== mfe && rest.join("/") !== "api") add(`${mfe}: imports internals of ${target}`);
    }
  }
  return out.length ? out : ["clean"];
}
console.log(lint([
  { mfe: "shell", kind: "window-write", target: "acmeConfig" },
  { mfe: "checkout", kind: "window-write", target: "cart" },
  { mfe: "checkout", kind: "storage", target: "checkout:v2:draft" },
  { mfe: "search", kind: "storage", target: "recentSearches" },
  { mfe: "account", kind: "import", target: "checkout/store" },
  { mfe: "account", kind: "import", target: "checkout/api" },
  { mfe: "account", kind: "import", target: "account/hooks" },
  { mfe: "search", kind: "event", target: "cart:updated" },
  { mfe: "checkout", kind: "window-write", target: "cart" },
]).join("\n"));
```

In a real platform the same rules run statically: ESLint `no-restricted-imports` or dependency-cruiser rules forbidding `<other-remote>/*` except `/api`, a lint rule banning `window.` assignments outside the shell, and a storage wrapper that prefixes keys with the MFE name.

## Design-system consistency

Independently deployed MFEs drift visually unless the platform makes consistency the easy path:

- **Design system as a federated singleton** (one runtime copy, one CSS) or as a versioned package with a narrow allowed range enforced in CI (for example all MFEs on `@acme/ds@^4`).
- **Tokens as CSS custom properties** set once by the shell (`--color-primary`), so a theme change does not need every MFE to redeploy (module 06).
- **Shell-owned chrome**: header, navigation, footer, toasts, modals root belong to the shell; MFEs render inside a content region.
- **Lint and visual regression** in each MFE's pipeline against the DS stories.
- **Scorecards**: track DS version and adoption per MFE on a dashboard; nudge laggards.

## Interview check

**Q: Who owns routing in a micro-frontend architecture?**
> The shell owns top-level path prefixes and mounting; each MFE owns its sub-routes under a basename. All share one history, navigate across MFEs by URL, and the server serves the shell for deep links on every prefix.

**Q: How should MFEs communicate?**
> Prefer the URL and props from the shell; use custom events or a small pub/sub bus with namespaced, versioned topics for notifications; provide cross-cutting services (auth, flags) from the shell. Avoid a shared global store, which recouples every team.

**Q: Why not a single Redux store shared by all MFEs?**
> Every team then depends on the store's shape and middleware, reducers from different deploys must stay compatible, and a change in one MFE can break another at runtime. It turns independent deploys back into coordinated releases.

**Q: How do you evolve an event payload without breaking consumers?**
> Treat it like an API: additive changes only within a version; for breaking changes publish the new version alongside the old one, let consumers subscribe by version, and remove the old version once telemetry shows no subscribers.

**Q: How do you keep twelve MFEs visually consistent?**
> A shared design system loaded as a singleton or pinned to a narrow range, tokens as CSS custom properties controlled by the shell, shell-owned chrome, visual regression tests against DS stories, and an adoption dashboard with an upgrade policy.
