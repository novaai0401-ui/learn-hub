---
title: Props, state and immutability
description: One-way data flow, read-only props, state as a snapshot, functional updates, and why mutation breaks rendering.
minutes: 13
objectives:
  - Distinguish props, state and derived values
  - Explain state as a per-render snapshot and use functional updates
  - Update nested objects and arrays immutably
---

## Explain it like I'm 10

Props are values a parent passes down to a child component, and the child must not change them. State is data a component owns and can update. Each render sees state as a fixed snapshot, and you update it by giving React a new value, not by editing the old one.

Think of a teacher handing worksheets to pupils (props). Pupils should not rewrite the worksheet. The pupil's own notebook is state, but to change it you start a fresh page, so React can tell something changed.

Example: count is 0. Calling setCount(count + 1) three times in one click still gives 1, because each call saw the snapshot 0. setCount(c => c + 1) three times gives 3.

**Words to know**
- **Props**: read-only inputs passed from parent to child.
- **State**: data a component owns that can change between renders.
- **One-way data flow**: data moves down via props; changes go up via callbacks.
- **Snapshot**: the fixed state values seen during one render.
- **Functional update**: passing a function to the setter that receives the latest value.
- **Immutability**: making new objects instead of changing existing ones.

## One-way data flow

Props flow **down**; events flow **up** via callbacks. A child never modifies its props.

```tsx
function Parent() {
  const [qty, setQty] = useState(1);
  return <Stepper value={qty} onChange={setQty} />;   // parent owns the state
}
function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <button onClick={() => onChange(value + 1)}>{value}</button>;
}
```

**Derive, don't sync.** If a value can be computed from props/state, compute it during render rather than storing it in state and keeping it in sync with an effect:

```tsx
const fullName = `${first} ${last}`;                 // good
// const [fullName, setFullName] = useState(""); useEffect(() => setFullName(...), [first,last]); // bad: extra render, can drift
```

## State is a snapshot

Each render sees its own constant state. `setX` does not change the variable in the running function; it **schedules** a new render.

```tsx
function Counter() {
  const [n, setN] = useState(0);
  function plusThree() {
    setN(n + 1); setN(n + 1); setN(n + 1);   // all read n = 0, result 1
    // setN(c => c + 1) x3                   // queue of updaters, result 3
  }
}
```

The model below is how React processes the update queue: values replace, functions are applied to the latest pending value.

```ts run
type Update<T> = T | ((prev: T) => T);
function processQueue<T>(base: T, queue: Update<T>[]): T {
  return queue.reduce<T>((s, u) => (typeof u === "function" ? (u as (p: T) => T)(s) : u), base);
}
const n = 0;
console.log("values:", processQueue(n, [n + 1, n + 1, n + 1]));
console.log("updaters:", processQueue(n, [(c: number) => c + 1, (c: number) => c + 1, (c: number) => c + 1]));
console.log("mixed:", processQueue(n, [n + 5, (c: number) => c + 1, 42, (c: number) => c * 2]));
```

## Why mutation breaks things

React bails out when `Object.is(oldState, newState)` is true. Mutating and setting the same reference looks like "no change", and memoized children and selectors compare references too.

```ts run
let state = { todos: [{ id: 1, done: false }] };
function setState(next: typeof state) {
  if (Object.is(next, state)) { console.log("bail out: same reference, no render"); return; }
  state = next; console.log("render with", JSON.stringify(next.todos));
}
state.todos[0].done = true;           // mutation
setState(state);                      // React sees no change
setState({ ...state, todos: state.todos.map(t => t.id === 1 ? { ...t, done: false } : t) });
```

Immutable update patterns:

| Change | Pattern |
|---|---|
| Add to array | `[...arr, x]` |
| Remove | `arr.filter(x => x.id !== id)` |
| Replace one | `arr.map(x => x.id === id ? { ...x, done: true } : x)` |
| Insert at i | `[...arr.slice(0, i), x, ...arr.slice(i)]` or `arr.toSpliced(i, 0, x)` |
| Nested object | `{ ...s, address: { ...s.address, city } }` |
| Sort | `arr.toSorted(cmp)` (ES2023) not `arr.sort()` |

## Exercise: immutable nested update

Implement `setCity(user, city)` that returns a **new** user with a new `address`, leaving `tags` shared (structural sharing). The check prints three booleans.

```ts exercise id=nested-update
type User = { name: string; address: { city: string; zip: string }; tags: string[] };
function setCity(u: User, city: string): User {
  u.address.city = city; // TODO: do not mutate
  return u;
}
const u1: User = { name: "Ada", address: { city: "London", zip: "N1" }, tags: ["admin"] };
const u2 = setCity(u1, "Paris");
console.log(u1.address.city, u2.address.city, u1 !== u2, u1.address !== u2.address, u1.tags === u2.tags);
```

```text expect id=nested-update
London Paris true true true
```

```ts solution id=nested-update
type User = { name: string; address: { city: string; zip: string }; tags: string[] };
function setCity(u: User, city: string): User {
  return { ...u, address: { ...u.address, city } };
}
const u1: User = { name: "Ada", address: { city: "London", zip: "N1" }, tags: ["admin"] };
const u2 = setCity(u1, "Paris");
console.log(u1.address.city, u2.address.city, u1 !== u2, u1.address !== u2.address, u1.tags === u2.tags);
```

## Interview check

**Q: Props vs state?**
> Props are inputs owned by the parent and read-only in the child. State is owned by the component, persists across renders on its fiber, and changing it schedules a re-render.

**Q: Why does calling `setCount(count + 1)` three times add only one?**
> All three read the same snapshot `count`. Use the updater form `setCount(c => c + 1)`, which React applies to the latest queued value.

**Q: Is `setState` asynchronous?**
> It is not async in the Promise sense; it enqueues an update and React renders later in a batch. The variable in the current closure never changes.

**Q: What is structural sharing and why does it matter?**
> Copy only the path that changed and reuse untouched subtrees. Unchanged references let `memo`, selectors and `useMemo` skip work cheaply.

**Q: When should you not put something in state?**
> When it can be derived from props or other state, when it never affects rendering (use a ref), or when it belongs in the URL or a server cache.
