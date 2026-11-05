---
title: useReducer and useContext
description: Reducers for complex local state, dispatch stability, context as dependency injection, and the reducer plus context pattern.
minutes: 13
objectives:
  - Choose useReducer over useState for related state transitions
  - Write exhaustive reducers over discriminated unions
  - Provide and consume context, including React 19's <Context> provider syntax
---

## Explain it like I'm 10

useReducer manages state through a single function that takes the current state and an action and returns the new state. That is handy when state has many related parts. useContext lets a component read a value provided far above it, without passing it through every level in between. Together they make a neat way to share state in part of an app.

Think of a bank. You do not change your balance yourself; you hand a slip saying "deposit 5" (action) to the teller (reducer), who returns the new balance. Context is a notice pinned at the bank entrance that every room can read.

Example: dispatch({ type: "add", amount: 5 }) takes balance from 10 to 15. Any component inside the provider can read the balance and dispatch.

**Words to know**
- **Reducer**: a pure function (state, action) giving new state.
- **Action**: an object describing what happened.
- **dispatch**: the function that sends an action; its identity is stable.
- **Context**: a way to provide a value to a whole subtree.
- **Provider**: the component that supplies a context value.
- **Prop drilling**: passing props through many layers that do not use them.

## useReducer

```tsx
const [state, dispatch] = useReducer(reducer, initialArg, init?);
```

Prefer it when state has several fields that change together, when the next state depends on the previous in non-trivial ways, or when you want transitions testable in isolation. `dispatch` is stable, so passing it down never breaks memoisation.

```ts run
type State = { status: "idle" | "loading" | "success" | "error"; data: string[]; error?: string };
type Action =
  | { type: "fetch" }
  | { type: "resolve"; data: string[] }
  | { type: "reject"; error: string };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "fetch":   return s.status === "loading" ? s : { ...s, status: "loading", error: undefined };
    case "resolve": return { status: "success", data: a.data };
    case "reject":  return { ...s, status: "error", error: a.error };
    default: { const _never: never = a; return s; }   // compile error if a case is missing
  }
}
const steps: Action[] = [{ type: "fetch" }, { type: "fetch" }, { type: "reject", error: "500" }, { type: "fetch" }, { type: "resolve", data: ["a", "b"] }];
let s: State = { status: "idle", data: [] };
for (const a of steps) { const next = reducer(s, a); console.log(a.type.padEnd(8), next.status, next === s ? "(same ref, bail out)" : ""); s = next; }
```

Returning the **same reference** for a no-op lets React bail out, exactly like `useState`.

## useContext

Context passes a value to any descendant without prop drilling.

```tsx
const ThemeContext = createContext<"light" | "dark">("light");   // default used when no provider above

function App() {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  return (
    <ThemeContext value={theme}>          {/* React 19; before: <ThemeContext.Provider value={theme}> */}
      <Page />
    </ThemeContext>
  );
}
function Button() {
  const theme = useContext(ThemeContext);   // nearest provider above; re-renders when value changes
  return <button className={theme}>OK</button>;
}
```

Key facts:
- Consumers re-render when the provider's `value` changes by `Object.is`, **even if a `memo` parent in between did not re-render**.
- `<Ctx value={{ user, logout }}>` creates a new object every render, re-rendering all consumers: memoise the value.
- Context is dependency injection, not a state manager. It has no selectors: every consumer gets every change.

## Reducer + context: a scalable local pattern

```tsx
const TasksContext = createContext<Task[] | null>(null);
const TasksDispatchContext = createContext<Dispatch<TaskAction> | null>(null);

export function TasksProvider({ children }: { children: ReactNode }) {
  const [tasks, dispatch] = useReducer(tasksReducer, initialTasks);
  return (
    <TasksContext value={tasks}>
      <TasksDispatchContext value={dispatch}>{children}</TasksDispatchContext>
    </TasksContext>
  );
}
export const useTasks = () => useContext(TasksContext)!;
export const useTasksDispatch = () => useContext(TasksDispatchContext)!;   // stable: dispatch-only components never re-render
```

Splitting state and dispatch into two contexts means components that only dispatch never re-render on state changes.

## Exercise: cart reducer

Implement the reducer. `add` increments quantity if the item exists, otherwise appends with qty 1. `remove` deletes. `clear` empties. Unknown ids on `remove` must return the same state reference.

```ts exercise id=cart-reducer
type Line = { id: string; qty: number };
type Act = { type: "add"; id: string } | { type: "remove"; id: string } | { type: "clear" };
function cart(state: Line[], a: Act): Line[] {
  // TODO
  return state;
}
let s: Line[] = [];
for (const a of [{ type: "add", id: "x" }, { type: "add", id: "y" }, { type: "add", id: "x" }] as Act[]) s = cart(s, a);
console.log(JSON.stringify(s));
const before = s;
console.log(cart(s, { type: "remove", id: "zzz" }) === before);
console.log(JSON.stringify(cart(s, { type: "remove", id: "x" })), cart(s, { type: "clear" }).length);
```

```text expect id=cart-reducer
[{"id":"x","qty":2},{"id":"y","qty":1}]
true
[{"id":"y","qty":1}] 0
```

```ts solution id=cart-reducer
type Line = { id: string; qty: number };
type Act = { type: "add"; id: string } | { type: "remove"; id: string } | { type: "clear" };
function cart(state: Line[], a: Act): Line[] {
  switch (a.type) {
    case "add":
      return state.some(l => l.id === a.id)
        ? state.map(l => (l.id === a.id ? { ...l, qty: l.qty + 1 } : l))
        : [...state, { id: a.id, qty: 1 }];
    case "remove":
      return state.some(l => l.id === a.id) ? state.filter(l => l.id !== a.id) : state;
    case "clear":
      return [];
  }
}
let s: Line[] = [];
for (const a of [{ type: "add", id: "x" }, { type: "add", id: "y" }, { type: "add", id: "x" }] as Act[]) s = cart(s, a);
console.log(JSON.stringify(s));
const before = s;
console.log(cart(s, { type: "remove", id: "zzz" }) === before);
console.log(JSON.stringify(cart(s, { type: "remove", id: "x" })), cart(s, { type: "clear" }).length);
```

## Interview check

**Q: useState vs useReducer?**
> Same mechanism (useState is a reducer with a "set" action). Choose useReducer when several values change together, transitions are complex, or you want to test logic as a pure function and pass a stable `dispatch` down.

**Q: Why must reducers be pure?**
> React may call them more than once (StrictMode calls reducers twice in development) and during render. Side effects would duplicate; mutation would break bail-outs.

**Q: Does `React.memo` stop context updates?**
> No. A consumer re-renders when the context value changes regardless of memoised ancestors.

**Q: What is the default value of `createContext` used for?**
> Only when there is no matching provider above the consumer, typically tests or misuse. A `null` default plus a hook that throws gives a clear error.

**Q: How do you stop a context provider re-rendering every consumer on each parent render?**
> Memoise the value object (`useMemo`), split rarely and frequently changing values into separate contexts, and keep dispatch in its own context.
