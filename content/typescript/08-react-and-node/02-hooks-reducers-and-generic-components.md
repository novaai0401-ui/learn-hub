---
title: Hooks, reducers and generic components
description: Typing useState, useRef, useReducer with action unions, context with a safe hook, and generic list components.
minutes: 13
objectives:
  - Type useState and useRef for nullable and DOM values
  - Write reducers over discriminated action unions with exhaustive checks
  - Build generic components whose callbacks infer item types
---

## Explain it like I'm 10

React hooks hold state and other values inside components, and they can be typed. useState knows the type of its value, useRef knows what it points to, useReducer uses a list of allowed actions, and context can be wrapped so using it outside its provider fails loudly. Components themselves can be generic.

Think of a TV remote. useReducer is a remote with only certain buttons: each button (action) is a named instruction, and the TV (reducer) knows exactly what to do for each.

Example: actions are { type: "add", text: string }, { type: "remove", index: number } or { type: "setFilter", filter }. The reducer's "add" case can read text; the "remove" case can read index but not text. A generic List<T> knows each item is T.

**Words to know**
- **Hook**: a React function like useState that adds state or behaviour.
- **useRef**: holds a mutable value or a DOM element reference.
- **Reducer**: a function (state, action) that returns the new state.
- **Action union**: a discriminated union of allowed actions.
- **Context**: shared data available to nested components.
- **Generic component**: a component with a type parameter.

## `useState` and `useRef` (static)

```tsx
const [count, setCount] = useState(0);                     // number, inferred
const [user, setUser] = useState<User | null>(null);       // annotate when the initial value is narrower
const inputRef = useRef<HTMLInputElement>(null);           // RefObject<HTMLInputElement | null>
const timer = useRef<number | undefined>(undefined);       // mutable box

useEffect(() => { inputRef.current?.focus(); }, []);
```

## Context with a safe accessor

```tsx
type Auth = { user: string; logout: () => void };
const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;                         // narrowed to Auth: no `!` at every call site
}
```

## Reducers: the runnable part

`useReducer` is just a pure `(state, action) => state` function, so we can run it directly.

```typescript run
type State = { items: string[]; filter: "all" | "done" };
type Action =
  | { type: "add"; text: string }
  | { type: "remove"; index: number }
  | { type: "setFilter"; filter: State["filter"] };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "add": return { ...state, items: [...state.items, action.text] };
    case "remove": return { ...state, items: state.items.filter((_, i) => i !== action.index) };
    case "setFilter": return { ...state, filter: action.filter };
  }
}

const actions: Action[] = [{ type: "add", text: "a" }, { type: "add", text: "b" }, { type: "remove", index: 0 }];
console.log(actions.reduce(reducer, { items: [], filter: "all" }));
```

The switch has no `default` yet the return type checks, because TS sees it is exhaustive.

## Generic components (static)

```tsx
type ListProps<T> = {
  items: readonly T[];
  getKey: (item: T) => string | number;
  renderItem: (item: T) => React.ReactNode;
};
function List<T>({ items, getKey, renderItem }: ListProps<T>) {
  return <ul>{items.map((i) => <li key={getKey(i)}>{renderItem(i)}</li>)}</ul>;
}

<List items={users} getKey={(u) => u.id} renderItem={(u) => u.name} />; // u: User, inferred
```

In a `.tsx` file an arrow generic needs `<T,>(props: ListProps<T>) => ...` to avoid being parsed as JSX.

## Exercise: cart reducer with exhaustive default

Complete the reducer. The `default` branch must throw via `assertNever` so unknown actions coming
from untyped sources fail loudly.

```typescript exercise id=cart-reducer
type Item = { sku: string; qty: number };
type Action =
  | { type: "add"; sku: string }
  | { type: "decrement"; sku: string }
  | { type: "clear" };

function assertNever(x: never): never { throw new Error(`unknown action ${(x as { type: string }).type}`); }

function cart(state: Item[], action: Action): Item[] {
  switch (action.type) {
    case "add": {
      const found = state.find((i) => i.sku === action.sku);
      return found
        ? state.map((i) => (i.sku === action.sku ? { ...i, qty: i.qty + 1 } : i))
        : [...state, { sku: action.sku, qty: 1 }];
    }
    // TODO: decrement (remove the item when qty hits 0), clear, default -> assertNever
    default: return state;
  }
}

const s = ([{ type: "add", sku: "a" }, { type: "add", sku: "a" }, { type: "add", sku: "b" },
  { type: "decrement", sku: "b" }, { type: "decrement", sku: "a" }] as Action[]).reduce(cart, []);
console.log(s);
console.log(cart(s, { type: "clear" }).length);
try { cart(s, { type: "explode" } as unknown as Action); } catch (e) { console.log((e as Error).message); }
```

```text expect id=cart-reducer
[
  {
    "sku": "a",
    "qty": 1
  }
]
0
unknown action explode
```

```typescript solution id=cart-reducer
type Item = { sku: string; qty: number };
type Action =
  | { type: "add"; sku: string }
  | { type: "decrement"; sku: string }
  | { type: "clear" };

function assertNever(x: never): never { throw new Error(`unknown action ${(x as { type: string }).type}`); }

function cart(state: Item[], action: Action): Item[] {
  switch (action.type) {
    case "add": {
      const found = state.find((i) => i.sku === action.sku);
      return found
        ? state.map((i) => (i.sku === action.sku ? { ...i, qty: i.qty + 1 } : i))
        : [...state, { sku: action.sku, qty: 1 }];
    }
    case "decrement":
      return state
        .map((i) => (i.sku === action.sku ? { ...i, qty: i.qty - 1 } : i))
        .filter((i) => i.qty > 0);
    case "clear":
      return [];
    default:
      return assertNever(action);
  }
}

const s = ([{ type: "add", sku: "a" }, { type: "add", sku: "a" }, { type: "add", sku: "b" },
  { type: "decrement", sku: "b" }, { type: "decrement", sku: "a" }] as Action[]).reduce(cart, []);
console.log(s);
console.log(cart(s, { type: "clear" }).length);
try { cart(s, { type: "explode" } as unknown as Action); } catch (e) { console.log((e as Error).message); }
```

## Exercise: generic groupBy for a list component

`groupBy(items, getKey)` returns `Record<K, T[]>` where `K` is inferred from the key function.
Groups keep first-seen key order.

```typescript exercise id=group-by
function groupBy<T, K extends PropertyKey>(items: readonly T[], getKey: (item: T) => K): Record<K, T[]> {
  // TODO
  return {} as Record<K, T[]>;
}

const tasks = [
  { title: "a", status: "todo" as const },
  { title: "b", status: "done" as const },
  { title: "c", status: "todo" as const },
];
const groups = groupBy(tasks, (t) => t.status);   // Record<"todo" | "done", ...>
console.log(groups.todo.map((t) => t.title).join(","), groups.done.length, Object.keys(groups).join(","));
```

```text expect id=group-by
a,c 1 todo,done
```

```typescript solution id=group-by
function groupBy<T, K extends PropertyKey>(items: readonly T[], getKey: (item: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const item of items) {
    const k = getKey(item);
    (out[k] ??= []).push(item);
  }
  return out;
}

const tasks = [
  { title: "a", status: "todo" as const },
  { title: "b", status: "done" as const },
  { title: "c", status: "todo" as const },
];
const groups = groupBy(tasks, (t) => t.status);
console.log(groups.todo.map((t) => t.title).join(","), groups.done.length, Object.keys(groups).join(","));
```

## Interview check

**Q: When must you pass a type argument to `useState`?**
> When the initial value does not describe all future values: `useState<User | null>(null)`,
> `useState<string[]>([])` (otherwise `never[]`).

**Q: `useRef<T>(null)` vs `useRef<T | undefined>()`?**
> The first is the DOM-ref pattern (React sets `.current`); the second is a mutable instance variable.
> In React 19 types both return `RefObject`, with `current` typed `T | null` for the first.

**Q: How do you avoid `!` on `useContext` results?**
> Create the context as `T | null` and expose a custom hook that throws when null, returning `T`.

**Q: How do you write a generic arrow component in `.tsx`?**
> `const List = <T,>(props: ListProps<T>) => ...` – the trailing comma (or `T extends unknown`)
> disambiguates from a JSX tag.
