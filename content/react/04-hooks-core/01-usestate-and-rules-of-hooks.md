---
title: useState and the rules of hooks
description: Build a hooks runtime with a per-component hook list and update queue, and see exactly what breaks when a hook is conditional.
minutes: 15
objectives:
  - Implement useState with an update queue and Object.is bail-out
  - Explain the rules of hooks in terms of the hook list
  - Use lazy initial state and know when it matters
---

## Explain it like I'm 10

useState gives a component a piece of memory that survives between renders, plus a function to change it. React stores each component's hooks in a list and matches them up by the order you call them. That is why hooks must always be called in the same order, never inside conditions or loops.

Think of a row of numbered cubbies. The first hook call uses cubby 1, the second uses cubby 2. If you skip the first call one day, the second hook opens cubby 1 and finds the wrong thing.

Example: const [name, setName] = useState("Ana"); const [age, setAge] = useState(10). If you put the first one inside an if that sometimes skips, age might read "Ana".

**Words to know**
- **useState**: a hook returning a value and a setter.
- **Hook list**: React's per-component list of hook slots.
- **Update queue**: pending state changes waiting for the next render.
- **Rules of hooks**: call hooks at the top level, in the same order, only from components or custom hooks.

## The API

```tsx
const [value, setValue] = useState(initial);
const [rows, setRows] = useState(() => parseHugeCsv(raw));   // lazy init: runs on mount only
setValue(v => v + 1);                                         // updater form
```

- `setValue` identity is **stable** for the lifetime of the component (safe to omit from deps).
- Setting a value `Object.is`-equal to the current one bails out (React may still render that one component once before bailing, but children and effects are skipped).
- `useState(expensive())` calls `expensive()` on **every** render and throws the result away after mount. Pass a function instead.

## A runtime that works the way React does

Each component instance (fiber) has a list of hooks. During render a cursor walks the list; the Nth `useState` call reads the Nth hook. Updates are queued on the hook and processed at the next render.

```ts run
type Hook = { state: unknown; queue: unknown[] };
type Instance = { hooks: Hook[]; render: () => unknown; out?: unknown };
let current: Instance | null = null;
let cursor = 0;
let renders = 0;
const dirty = new Set<Instance>();

function useState<T>(initial: T | (() => T)): [T, (u: T | ((p: T) => T)) => void] {
  const inst = current!;
  const i = cursor++;
  if (!inst.hooks[i]) {
    inst.hooks[i] = { state: typeof initial === "function" ? (initial as () => T)() : initial, queue: [] };
  }
  const hook = inst.hooks[i];
  for (const u of hook.queue) hook.state = typeof u === "function" ? (u as (p: T) => T)(hook.state as T) : u;
  hook.queue = [];
  const setState = (u: T | ((p: T) => T)) => {
    const next = typeof u === "function" ? (u as (p: T) => T)(hook.state as T) : u;  // eager check
    if (hook.queue.length === 0 && Object.is(next, hook.state)) return;              // bail out
    hook.queue.push(u);
    dirty.add(inst);
  };
  return [hook.state as T, setState];
}
function renderInstance(inst: Instance) { current = inst; cursor = 0; renders++; inst.out = inst.render(); current = null; }
function flush() { for (const inst of [...dirty]) { dirty.delete(inst); renderInstance(inst); } }

let api: { inc: () => void; set: (n: number) => void } = null!;
const counter: Instance = { hooks: [], render() {
  const [n, setN] = useState(() => 10);
  const [label] = useState("clicks");
  api = { inc: () => setN(c => c + 1), set: (v) => setN(v) };
  return `${label}: ${n}`;
}};
renderInstance(counter);
api.inc(); api.inc(); api.inc();   // three queued updaters, one render (batched)
flush();
console.log(counter.out, "renders:", renders);
api.set(13);                        // same value: bail out
flush();
console.log(counter.out, "renders:", renders);
```

Simplification: React's eager bail-out only applies when the fiber has no other pending work; otherwise it renders and compares afterwards. The batching here is the module-06 topic.

## Why the rules of hooks exist

1. Only call hooks **at the top level** of a component or custom hook: not in conditions, loops, nested functions or after an early return.
2. Only call hooks from **React functions** (components and custom hooks), not regular functions or class components.

The list is matched **by position**, so a conditional hook shifts every hook after it:

```ts run
let hooks: unknown[] = [];
let cursor = 0;
function useState<T>(init: T): T { const i = cursor++; if (i >= hooks.length) hooks.push(init); return hooks[i] as T; }

function Form(showAge: boolean) {
  cursor = 0;
  const name = useState("Ada");
  const age = showAge ? useState(36) : undefined;   // BREAKS RULE 1
  const theme = useState("dark");
  return { name, age, theme };
}
console.log(JSON.stringify(Form(false)));  // mount: slots = ["Ada","dark"]
console.log(JSON.stringify(Form(true)));   // age reads slot 1 ("dark"), theme gets a new slot
```

Real React detects a changed hook count or type order and throws "Rendered more hooks than during the previous render", and the `eslint-plugin-react-hooks` rule `rules-of-hooks` catches it at build time. The `use` API in React 19 is the one exception: it may be called conditionally because it does not occupy a state slot in the same way.

## Exercise: functional updates

`clickThreeTimes` calls `setCount(count + 1)` three times. Change it so the result is `3` (and keep a single render).

```ts exercise id=functional-update
let state = 0;
const queue: Array<number | ((n: number) => number)> = [];
const setCount = (u: number | ((n: number) => number)) => queue.push(u);
function flush() { for (const u of queue.splice(0)) state = typeof u === "function" ? u(state) : u; }

function clickThreeTimes() {
  const count = state;          // the render's snapshot
  setCount(count + 1);          // TODO
  setCount(count + 1);
  setCount(count + 1);
}
clickThreeTimes();
flush();
console.log(state);
```

```text expect id=functional-update
3
```

```ts solution id=functional-update
let state = 0;
const queue: Array<number | ((n: number) => number)> = [];
const setCount = (u: number | ((n: number) => number)) => queue.push(u);
function flush() { for (const u of queue.splice(0)) state = typeof u === "function" ? u(state) : u; }

function clickThreeTimes() {
  setCount(c => c + 1);
  setCount(c => c + 1);
  setCount(c => c + 1);
}
clickThreeTimes();
flush();
console.log(state);
```

## Exercise: lazy initial state

`expensive` should run only once across three renders. Fix the `useState` call.

```ts exercise id=lazy-init
let calls = 0;
const expensive = () => { calls++; return [1, 2, 3]; };
const slots: unknown[] = [];
let cursor = 0;
function useState<T>(init: T | (() => T)): T {
  const i = cursor++;
  if (i >= slots.length) slots.push(typeof init === "function" ? (init as () => T)() : init);
  return slots[i] as T;
}
function List() { cursor = 0; const rows = useState(expensive()); return rows.length; } // TODO
List(); List(); List();
console.log("expensive calls:", calls);
```

```text expect id=lazy-init
expensive calls: 1
```

```ts solution id=lazy-init
let calls = 0;
const expensive = () => { calls++; return [1, 2, 3]; };
const slots: unknown[] = [];
let cursor = 0;
function useState<T>(init: T | (() => T)): T {
  const i = cursor++;
  if (i >= slots.length) slots.push(typeof init === "function" ? (init as () => T)() : init);
  return slots[i] as T;
}
function List() { cursor = 0; const rows = useState(expensive); return rows.length; }
List(); List(); List();
console.log("expensive calls:", calls);
```

## Interview check

**Q: Why can't hooks be called conditionally?**
> React stores hooks in a list on the fiber and matches each call to a slot by call order. A conditional call shifts the order, so later hooks read another hook's state. React throws when the count changes.

**Q: Where is hook state physically stored?**
> In `fiber.memoizedState`, a linked list of hook objects each with `memoizedState`, a `queue` of pending updates and a `next` pointer.

**Q: Is the setter from `useState` stable?**
> Yes, the same function for the component's lifetime, as is `dispatch` from `useReducer`. That is why lint does not require them in dependency arrays.

**Q: What does `useState(() => x)` buy you?**
> The initialiser runs only on mount. Passing `x()` directly computes it every render and discards it.

**Q: What happens if you set state to the same value?**
> React compares with `Object.is` and bails out without rendering children or running effects. Mutating an object and setting it again therefore does nothing.
