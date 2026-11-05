---
title: Decorator and proxy
description: Decorators add behaviour while keeping the interface; proxies control access to an object with the same interface; JavaScript has a built-in Proxy.
minutes: 14
objectives:
  - Stack decorators (logging, retry, caching) around a service
  - Implement virtual, protection and caching proxies
  - Distinguish decorator, proxy and adapter by intent
---

## Explain it like I'm 10

A decorator wraps an object to add behaviour while looking exactly the same from outside. A proxy wraps an object to control access to it, also looking the same. JavaScript even has a built-in Proxy.

**Picture it:** a decorator is gift wrap: still the same present inside, now with a bow. You can add more wrapping layers. A proxy is a receptionist: you still talk to "the doctor's office", but the receptionist decides whether you get in now, later, or at all.

**Tiny example:** a fetch function wrapped by a logging decorator prints "called /users" and then calls the original. A caching proxy checks "have I fetched /users already?" and returns the saved answer without calling at all.

An adapter changes the shape; decorator and proxy keep it the same.

**Words to know:**
- **Decorator**: a wrapper adding behaviour with the same interface.
- **Proxy**: a stand-in that controls access to the real object.
- **Lazy loading**: creating the real object only when first needed.
- **JavaScript Proxy**: a built-in object that intercepts property reads, writes and calls.
- **Trap**: a Proxy handler function, such as `get` or `set`.

## Decorator

Intent: attach responsibilities to an object **dynamically**, keeping the same interface, as a
flexible alternative to subclassing. Decorators stack: `withLogging(withRetry(withCache(api)))`.

```typescript run
interface Api { get(path: string): Promise<string> }

let attempts = 0;
const flakyApi: Api = {
  async get(path) { attempts++; if (attempts < 3) throw new Error("503"); return `data:${path}`; },
};

const withRetry = (api: Api, times: number): Api => ({
  async get(path) {
    for (let i = 1; ; i++) {
      try { return await api.get(path); }
      catch (e) { if (i >= times) throw e; log.push(`retry ${i}`); }
    }
  },
});
const withCache = (api: Api): Api => {
  const cache = new Map<string, string>();
  return { async get(path) { if (!cache.has(path)) cache.set(path, await api.get(path)); else log.push("cache hit"); return cache.get(path)!; } };
};
const withLogging = (api: Api): Api => ({
  async get(path) { log.push(`GET ${path}`); const r = await api.get(path); log.push(`ok ${path}`); return r; },
});

const log: string[] = [];
const api = withLogging(withCache(withRetry(flakyApi, 5)));
console.log(await api.get("/users"));
console.log(await api.get("/users"));
console.log(log);
```

Order matters: cache outside retry means a cached hit never retries; logging outside cache logs
hits too. Java's I/O streams are the textbook decorator chain
(`new BufferedReader(new InputStreamReader(new FileInputStream(f)))`). TypeScript's `@decorator`
syntax (TC39 stage 3, supported natively in TypeScript 5.0+) is a language feature that *can*
implement this pattern on classes and methods, but it is not the same thing.

## Proxy

Intent: a surrogate with **the same interface** that controls access to the real subject. Kinds:

| Proxy kind | Controls |
|---|---|
| Virtual | Lazy creation of an expensive object |
| Protection | Authorisation checks |
| Remote | Hides network calls (gRPC stubs, Java RMI) |
| Caching / smart reference | Memoisation, reference counting, logging |

JavaScript ships a meta-programming `Proxy` (ES2015) that intercepts property access; Vue 3
reactivity and MobX are built on it, and Immer's drafts use it.

```typescript run
// Protection proxy with the built-in Proxy
type Doc = { title: string; body: string; delete(): string };
const doc: Doc = { title: "Plan", body: "...", delete: () => "deleted" };

function protect<T extends object>(target: T, role: string, writeRoles: string[]): T {
  return new Proxy(target, {
    get(t, prop, recv) {
      const v = Reflect.get(t, prop, recv);
      if (typeof v === "function" && !writeRoles.includes(role)) return () => `denied ${String(prop)} for ${role}`;
      return v;
    },
    set(t, prop, value) {
      if (!writeRoles.includes(role)) return true; // swallow (returning false would throw in strict mode)
      return Reflect.set(t, prop, value);
    },
  });
}
const viewerDoc = protect(doc, "viewer", ["admin"]);
viewerDoc.title = "Hacked";
console.log(viewerDoc.title, viewerDoc.delete());
console.log(protect(doc, "admin", ["admin"]).delete());

// Virtual proxy: create the heavy object on first use
let created = 0;
class Heavy { constructor() { created++; } render() { return "big chart"; } }
const lazy = { _real: undefined as Heavy | undefined, render() { return (this._real ??= new Heavy()).render(); } };
console.log("created before use:", created, "->", lazy.render(), lazy.render(), "created:", created);
```

## Decorator vs proxy vs adapter

| | Interface | Intent | Who creates the wrapped object |
|---|---|---|---|
| Adapter | **Different** from the wrapped one | Make it fit | Client passes it in |
| Decorator | Same | **Add** behaviour, stackable | Client composes the stack |
| Proxy | Same | **Control access** (lazy, auth, remote) | Often the proxy itself manages the subject's lifecycle |

## Exercise: a timing-free metrics decorator

Write `withCounter(fn)` that wraps any function, counts calls and failures, and exposes
`stats()` returning `{ calls, failures }`. Failures must still throw to the caller.

```typescript exercise id=counter-decorator
function withCounter<A extends unknown[], R>(fn: (...a: A) => R) {
  const wrapped = (...a: A): R => fn(...a); // TODO: count
  return Object.assign(wrapped, { stats: () => ({ calls: 0, failures: 0 }) });
}

const parse = withCounter((s: string) => { const n = Number(s); if (Number.isNaN(n)) throw new Error("NaN"); return n; });
console.log(parse("1") + parse("2"));
try { parse("x"); } catch (e) { console.log("caller saw", (e as Error).message); }
console.log(parse.stats());
```

```text expect id=counter-decorator
3
caller saw NaN
{
  "calls": 3,
  "failures": 1
}
```

```typescript solution id=counter-decorator
function withCounter<A extends unknown[], R>(fn: (...a: A) => R) {
  let calls = 0, failures = 0;
  const wrapped = (...a: A): R => {
    calls++;
    try { return fn(...a); } catch (e) { failures++; throw e; }
  };
  return Object.assign(wrapped, { stats: () => ({ calls, failures }) });
}

const parse = withCounter((s: string) => { const n = Number(s); if (Number.isNaN(n)) throw new Error("NaN"); return n; });
console.log(parse("1") + parse("2"));
try { parse("x"); } catch (e) { console.log("caller saw", (e as Error).message); }
console.log(parse.stats());
```

## Interview check

**Q: Decorator vs inheritance for adding behaviour?**
> Decorators compose at runtime and stack in any combination without a subclass per combination;
> inheritance fixes behaviour at compile time and multiplies classes.

**Q: Decorator vs proxy?**
> Same interface in both. A decorator adds responsibilities and is stacked by the client; a proxy
> controls access to a subject (lazy loading, authorisation, remoting, caching) and often manages it.

**Q: What can a JavaScript `Proxy` intercept, and who uses it?**
> Property get/set, `has`, `deleteProperty`, function `apply`, `construct` and more. Vue 3 reactivity,
> MobX, Immer drafts and some mocking libraries use it.

**Q: Why does decorator order matter?**
> Each layer sees only what the inner layers return: retry inside cache retries only on misses;
> logging outside cache records hits. Choose the order deliberately and test it.

**Q: Are TypeScript `@decorators` the decorator pattern?**
> They are a language feature for annotating and wrapping classes, methods and fields (standard
> decorators since TS 5.0; legacy `experimentalDecorators` for Angular/Nest). They can implement the
> pattern, but the pattern is about runtime object composition.
