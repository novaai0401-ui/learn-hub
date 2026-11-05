---
title: Container/presentational and hooks as patterns
description: Separating data from rendering, and why custom hooks are the modern strategy and observer, illustrated with a tiny hook runtime you can run.
minutes: 15
objectives:
  - Split a component into a data hook and a presentational component
  - See custom hooks as strategy (injected behaviour) and observer (subscriptions)
  - Explain the rules of hooks from how a hook runtime stores state
---

## Explain it like I'm 10

A common front-end idea is to separate getting data from showing it. Custom React hooks are the modern way to package the "getting data and logic" part so many components can reuse it.

**Picture it:** a puppet show. Someone backstage (container) decides what happens; the puppet on stage (presentational) just moves as told. A hook is like a reusable backstage helper you can hire for any show.

**Tiny example:** a `UserCard` takes name and photo and draws them. A `useUser(id)` hook fetches the user and returns it. Any screen can call the hook and pass results to the card. With Server Components, the fetching part can run on the server and only the interactive parts are sent to the browser.

React remembers each hook by its call order, which is why hooks cannot be called inside an if.

**Words to know:**
- **Container component**: handles data and logic.
- **Presentational component**: just renders what it is given.
- **Hook**: a function starting with `use` that taps into React features like state.
- **Custom hook**: your own hook combining others.
- **Server Component**: a component that runs on the server and sends no code to the browser.
- **Client bundle**: the JavaScript downloaded by the browser.

## Container / presentational

Dan Abramov popularised the split in 2015: **presentational** components receive data and callbacks
via props and only render; **container** components fetch data, hold state and pass it down. In 2019
he added a note that hooks make the strict split unnecessary: the *concern* separation now lives in a
custom hook.

```tsx
// Presentational: pure function of props, trivially testable, Storybook-friendly
function UserList({ users, onSelect }: { users: User[]; onSelect(id: string): void }) {
  return <ul>{users.map((u) => <li key={u.id} onClick={() => onSelect(u.id)}>{u.name}</li>)}</ul>;
}

// Modern "container": a custom hook owns the data concern
function useUsers(api: UsersApi) {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => { let live = true; api.list().then((u) => live && setUsers(u)); return () => { live = false; }; }, [api]);
  return users;
}

function UsersScreen({ api }: { api: UsersApi }) {
  const users = useUsers(api);
  return <UserList users={users} onSelect={(id) => navigate(`/users/${id}`)} />;
}
```

## Server Components: the split, moved across the network

React Server Components (stable in **React 19**, released December 2024; used by the **Next.js App
Router** since Next.js 13.4) turn container/presentational into an architectural boundary:

| | Server Component (the default in the App Router) | Client Component (`"use client"` at the top of the file) |
|---|---|---|
| Runs | on the server (at request time or build time); its code never ships to the browser | on the server for the initial HTML, then hydrates and runs in the browser |
| Can | be `async` and `await` data directly, read secrets, query the database, import heavy libraries for free | use state, effects, refs, context, event handlers, browser APIs |
| Cannot | use `useState`/`useEffect`, event handlers or browser APIs | be `async` (in React 19), import server-only modules |
| Role in the old pattern | the **container**: fetches and shapes data | the **presentational / interactive** leaf |

Rules that interviewers probe, because they are the design constraints:

1. **`"use client"` marks a boundary, not a component.** Everything imported from that file
   downwards becomes client code. Put the directive on small interactive leaves (a `LikeButton`),
   not on a layout, or the whole subtree ships as JavaScript.
2. **Props crossing the boundary must be serialisable**: primitives, plain objects and arrays,
   `Date`, `Map`, `Set`, typed arrays, promises, JSX, and server functions. Not ordinary functions,
   class instances or symbols you created. The RSC payload is a serialised tree, not live objects.
3. **Composition through `children`**: a client component cannot *import* a server component, but it
   can *receive* one as `children` or another JSX prop. That is how a client `<Tabs>` wraps
   server-rendered panels (the slot pattern).
4. **Mutations go through server functions** (`"use server"`), called from forms (`<form
   action={save}>`) or event handlers. They are public HTTP endpoints, so validate and authorise
   inside them.
5. **Data fetching patterns**: fetch in parallel (`Promise.all`) instead of a waterfall of awaits,
   stream slow parts behind `<Suspense>`, and pass a promise to a client component to unwrap with
   `use(promise)` when only a leaf needs it.

```tsx
// app/products/[id]/page.tsx: Server Component (container)
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, reviews] = await Promise.all([db.product(id), db.reviews(id)]);   // parallel, server-only
  return (
    <ProductLayout title={product.name}>                       {/* server */}
      <AddToCart productId={product.id} price={product.price} /> {/* client leaf: serialisable props */}
      <Suspense fallback={<Spinner />}><Reviews data={reviews} /></Suspense>
    </ProductLayout>
  );
}
// components/add-to-cart.tsx
"use client";
export function AddToCart({ productId, price }: { productId: string; price: number }) {
  const [qty, setQty] = useState(1);
  return <button onClick={() => addToCart(productId, qty)}>Add {qty} for {price * qty}</button>;  // addToCart: a "use server" function
}
```

The cell below simulates the boundary check a bundler and the RSC serialiser enforce: walking the
props passed from a server component into a client component and reporting what cannot cross.

```typescript run
type Problem = { path: string; reason: string };
function checkSerialisable(value: unknown, path = "props", seen = new Set<unknown>()): Problem[] {
  if (value === null || ["string", "number", "boolean", "undefined", "bigint"].includes(typeof value)) return [];
  if (typeof value === "function") return (value as any).$$typeof === "server-reference" ? [] : [{ path, reason: "function (only server functions can be passed)" }];
  if (typeof value === "symbol") return [{ path, reason: "symbol" }];
  if (seen.has(value)) return [];
  seen.add(value);
  if (value instanceof Date || value instanceof Promise) return [];
  if (value instanceof Map || value instanceof Set) return [...value].flatMap((v, i) => checkSerialisable(v, `${path}[${i}]`, seen));
  if (Array.isArray(value)) return value.flatMap((v, i) => checkSerialisable(v, `${path}[${i}]`, seen));
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return [{ path, reason: `class instance (${proto.constructor.name})` }];
  return Object.entries(value as object).flatMap(([k, v]) => checkSerialisable(v, `${path}.${k}`, seen));
}
class Money { constructor(public cents: number) {} }
const saveCart = Object.assign(async () => {}, { $$typeof: "server-reference" });   // stands in for a "use server" function
const props = {
  productId: "p-1",
  price: new Money(1999),                       // class instance: will not survive serialisation
  addedAt: new Date(0),
  onAdd: () => console.log("clicked"),          // plain closure: not allowed
  save: saveCart,                               // server function reference: allowed
  tags: new Set(["sale", "new"]),
  reviews: Promise.resolve([{ stars: 5 }]),      // promises can be passed and unwrapped with use()
};
console.log(checkSerialisable(props));
```

Trade-offs to state: less client JavaScript and direct data access, at the cost of a server in the
request path for dynamic pages, a new mental model (two module graphs), caching rules to learn, and
more care with secrets (anything passed as a prop to a client component is sent to the browser).

## How hooks work: a runnable mini runtime

Cells here run without React, so this is a faithful **simplification** of React's model: each
component instance keeps an array of hook slots, and hooks are matched to slots **by call order**.
(React stores a linked list of hooks on the fiber; the effect is the same.)

```typescript run
type Slot = { value?: unknown; deps?: unknown[]; cleanup?: (() => void) | void };
let slots: Slot[] = [];
let cursor = 0;
let rerender = () => {};
const effects: (() => void)[] = [];

function useState<T>(initial: T): [T, (v: T) => void] {
  const i = cursor++;
  if (!(i in slots)) slots[i] = { value: initial };
  const set = (v: T) => { if (!Object.is(v, slots[i].value)) { slots[i].value = v; rerender(); } };
  return [slots[i].value as T, set];
}
function useEffect(fn: () => (() => void) | void, deps: unknown[]) {
  const i = cursor++;
  const prev = slots[i];
  const changed = !prev || deps.some((d, k) => !Object.is(d, prev.deps![k]));
  if (!prev) slots[i] = { deps };
  if (changed) effects.push(() => { prev?.cleanup?.(); slots[i].deps = deps; slots[i].cleanup = fn(); });
}
function render<P>(Component: (p: P) => string, props: P) {
  rerender = () => render(Component, props);
  cursor = 0;
  const out = Component(props);
  console.log("render:", out);
  effects.splice(0).forEach((e) => e());   // effects run after render ("commit")
}

// A custom hook = reusable stateful logic built from primitives
function useCounter(step: number) {
  const [n, setN] = useState(0);
  useEffect(() => { console.log("  effect: n is", n); }, [n]);
  return { n, inc: () => setN(n + step) };
}
let api: ReturnType<typeof useCounter>;
const Counter = (p: { step: number }) => { api = useCounter(p.step); return `count=${api.n}`; };

render(Counter, { step: 5 });
api!.inc();
api!.inc();
```

This also explains the **rules of hooks**: if a hook is called conditionally, the cursor shifts and
every later hook reads another hook's slot. That is why React requires hooks at the top level, in the
same order every render (the `eslint-plugin-react-hooks` rule enforces it).

## Hooks as GoF patterns

| Hook idea | Pattern |
|---|---|
| `useSort(items, compare)`; passing a reducer to `useReducer` | **Strategy**: inject the varying algorithm |
| `useSyncExternalStore(subscribe, getSnapshot)`, `useMediaQuery`, `useOnlineStatus` | **Observer**: subscribe on mount, unsubscribe in cleanup |
| `useEffect` cleanup | resource lifecycle / dispose pattern |
| Context + provider | dependency injection / service locator |
| `useReducer` | command (actions) plus state machine |

## Exercise: an observer hook

Using the same mini runtime, write `useOnline(source)` that subscribes on mount via `useEffect` and
returns the current status; the `source` is an observable with `subscribe(fn)` returning an
unsubscribe and `get()`. Each status change must re-render.

```typescript exercise id=observer-hook
type Slot = { value?: unknown; deps?: unknown[]; cleanup?: (() => void) | void };
let slots: Slot[] = []; let cursor = 0; let rerender = () => {}; const effects: (() => void)[] = [];
function useState<T>(initial: T): [T, (v: T) => void] {
  const i = cursor++; if (!(i in slots)) slots[i] = { value: initial };
  return [slots[i].value as T, (v: T) => { if (!Object.is(v, slots[i].value)) { slots[i].value = v; rerender(); } }];
}
function useEffect(fn: () => (() => void) | void, deps: unknown[]) {
  const i = cursor++; const prev = slots[i];
  const changed = !prev || deps.some((d, k) => !Object.is(d, prev.deps![k]));
  if (!prev) slots[i] = { deps };
  if (changed) effects.push(() => { prev?.cleanup?.(); slots[i].deps = deps; slots[i].cleanup = fn(); });
}
function render<P>(C: (p: P) => string, props: P) { rerender = () => render(C, props); cursor = 0; console.log(C(props)); effects.splice(0).forEach((e) => e()); }

const listeners = new Set<(v: boolean) => void>();
let online = true;
const source = { get: () => online, subscribe: (fn: (v: boolean) => void) => { listeners.add(fn); return () => listeners.delete(fn); } };
const setOnline = (v: boolean) => { online = v; listeners.forEach((l) => l(v)); };

function useOnline(src: typeof source): boolean {
  // TODO: useState seeded from src.get(), useEffect subscribing with [src]
  return src.get();
}
const Badge = (p: { src: typeof source }) => (useOnline(p.src) ? "online" : "offline");

render(Badge, { src: source });
setOnline(false);
setOnline(true);
console.log("listeners:", listeners.size);
```

```text expect id=observer-hook
online
offline
online
listeners: 1
```

```typescript solution id=observer-hook
type Slot = { value?: unknown; deps?: unknown[]; cleanup?: (() => void) | void };
let slots: Slot[] = []; let cursor = 0; let rerender = () => {}; const effects: (() => void)[] = [];
function useState<T>(initial: T): [T, (v: T) => void] {
  const i = cursor++; if (!(i in slots)) slots[i] = { value: initial };
  return [slots[i].value as T, (v: T) => { if (!Object.is(v, slots[i].value)) { slots[i].value = v; rerender(); } }];
}
function useEffect(fn: () => (() => void) | void, deps: unknown[]) {
  const i = cursor++; const prev = slots[i];
  const changed = !prev || deps.some((d, k) => !Object.is(d, prev.deps![k]));
  if (!prev) slots[i] = { deps };
  if (changed) effects.push(() => { prev?.cleanup?.(); slots[i].deps = deps; slots[i].cleanup = fn(); });
}
function render<P>(C: (p: P) => string, props: P) { rerender = () => render(C, props); cursor = 0; console.log(C(props)); effects.splice(0).forEach((e) => e()); }

const listeners = new Set<(v: boolean) => void>();
let online = true;
const source = { get: () => online, subscribe: (fn: (v: boolean) => void) => { listeners.add(fn); return () => listeners.delete(fn); } };
const setOnline = (v: boolean) => { online = v; listeners.forEach((l) => l(v)); };

function useOnline(src: typeof source): boolean {
  const [value, setValue] = useState(src.get());
  useEffect(() => src.subscribe(setValue), [src]);
  return value;
}
const Badge = (p: { src: typeof source }) => (useOnline(p.src) ? "online" : "offline");

render(Badge, { src: source });
setOnline(false);
setOnline(true);
console.log("listeners:", listeners.size);
```

## Exercise: what ends up in the client bundle?

Each module has an optional `"use client"` directive, an optional `serverOnly` flag (it imports
`server-only`, a database driver or secrets) and a list of imports. A module is **client code** if
it has `"use client"` or is imported (directly or transitively) by client code. Implement
`analyse(modules, entry)` starting from the server entry: print the sorted client modules, then one
error per client module that is `serverOnly` (as `error: <name> is server-only but imported into the
client graph`).

```typescript exercise id=rsc-boundary
type Mod = { useClient?: boolean; serverOnly?: boolean; imports: string[] };
const modules: Record<string, Mod> = {
  page: { imports: ["layout", "productCard", "db"] },
  layout: { imports: ["nav"] },
  nav: { useClient: true, imports: ["icons", "useCart"] },
  icons: { imports: [] },
  useCart: { imports: ["analytics"] },
  analytics: { imports: [] },
  productCard: { imports: ["price", "addToCart"] },
  price: { imports: [] },
  addToCart: { useClient: true, imports: ["price", "db"] },
  db: { serverOnly: true, imports: [] },
};
function analyse(mods: Record<string, Mod>, entry: string): string[] {
  return []; // TODO
}
console.log(analyse(modules, "page").join("\n"));
```

```text expect id=rsc-boundary
client: addToCart, analytics, db, icons, nav, price, useCart
error: db is server-only but imported into the client graph
```

```typescript solution id=rsc-boundary
type Mod = { useClient?: boolean; serverOnly?: boolean; imports: string[] };
const modules: Record<string, Mod> = {
  page: { imports: ["layout", "productCard", "db"] },
  layout: { imports: ["nav"] },
  nav: { useClient: true, imports: ["icons", "useCart"] },
  icons: { imports: [] },
  useCart: { imports: ["analytics"] },
  analytics: { imports: [] },
  productCard: { imports: ["price", "addToCart"] },
  price: { imports: [] },
  addToCart: { useClient: true, imports: ["price", "db"] },
  db: { serverOnly: true, imports: [] },
};
function analyse(mods: Record<string, Mod>, entry: string): string[] {
  const client = new Set<string>();
  const seen = new Set<string>();
  const walk = (name: string, inClient: boolean) => {
    const isClient = inClient || Boolean(mods[name].useClient);
    const key = `${name}:${isClient}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (isClient) client.add(name);
    for (const dep of mods[name].imports) walk(dep, isClient);
  };
  walk(entry, false);
  const sorted = [...client].sort();
  return [`client: ${sorted.join(", ")}`, ...sorted.filter((m) => mods[m].serverOnly).map((m) => `error: ${m} is server-only but imported into the client graph`)];
}
console.log(analyse(modules, "page").join("\n"));
```

## Interview check

**Q: What is the container/presentational pattern and is it still relevant?**
> Containers own data and state; presentational components render props. With hooks the strict
> component split is less necessary, because a custom hook now carries the data concern, but the
> separation of concerns remains the point.

**Q: Why must hooks be called in the same order on every render?**
> React matches hook calls to stored state by call order on the component's fiber. A conditional call
> shifts every later hook onto another hook's state.

**Q: How is a custom hook a strategy or an observer?**
> Strategy when behaviour is injected (a comparator, reducer or fetcher passed in). Observer when it
> subscribes to an external source in an effect and unsubscribes in the cleanup.

**Q: What must an effect that subscribes always return?**
> A cleanup that unsubscribes, otherwise listeners leak and fire for unmounted components; React 18
> Strict Mode mounts, unmounts and remounts in development to surface missing cleanups.

**Q: How do Server Components change this split?**
> Data fetching moves into async server components whose code never ships to the browser, and
> interactive client components (`"use client"`) receive data as props: container/presentational
> across the network. The directive marks a module-graph boundary, so keep it on small leaves; props
> crossing it must be serialisable (no closures or class instances, but server functions, promises
> and JSX are fine); and a client component can render server components passed in as `children`.
