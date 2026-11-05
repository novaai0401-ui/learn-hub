---
title: "Coding task: counter and todo app"
description: The warm-up tasks done to a senior standard, with reducer logic, filters, derived counts, persistence and edge cases.
minutes: 15
objectives:
  - Build a counter with step, bounds and reset that handles rapid clicks correctly
  - Build a todo app with add, toggle, edit, delete, filter and derived counts
  - Talk through state shape, keys, accessibility and persistence choices
---

## Explain it like I'm 10

Two warm-up coding tasks: a counter and a to-do list. They sound easy, but interviewers look for a senior approach: clear state, logic in a reducer, values worked out from state instead of stored twice, saving to storage, and handling edge cases.

Think of tidying your room the right way: a place for everything, and you count your toys by looking at the shelf, not by keeping a separate tally that can get out of date.

Example: a to-do app has 3 items, 1 done. "2 left" is calculated from the list, not stored. Adding an empty item is rejected; filters show All, Active or Done.

**Words to know**
- **Machine-coding round**: an interview where you build a small working app.
- **Reducer**: a function handling all state changes in one place.
- **Derived state**: values calculated from other state.
- **Persistence**: saving data, for example in localStorage.
- **Edge case**: an unusual input like empty text or a very long list.

## How to approach any machine-coding task

1. Restate requirements and ask about scope (2 minutes): persistence? accessibility? tests?
2. Sketch state shape and components before typing.
3. Get a working vertical slice, then add edge cases.
4. Narrate trade-offs: what you would do with more time.

## Counter

```tsx
function Counter({ min = 0, max = 10, step = 1 }: { min?: number; max?: number; step?: number }) {
  const [count, setCount] = useState(min);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div role="group" aria-label="Counter">
      <button onClick={() => setCount(c => clamp(c - step))} disabled={count <= min} aria-label="Decrement">−</button>
      <output aria-live="polite">{count}</output>
      <button onClick={() => setCount(c => clamp(c + step))} disabled={count >= max} aria-label="Increment">+</button>
      <button onClick={() => setCount(min)}>Reset</button>
    </div>
  );
}
```

Senior details: updater form (rapid clicks and batching), clamping, disabled states, `aria-live` announcement, `<output>`.

## Todo app

```tsx
type Todo = { id: string; text: string; done: boolean };
type Filter = "all" | "active" | "done";

export function TodoApp() {
  const [todos, dispatch] = useReducer(todosReducer, undefined, () => load() ?? []);
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");
  useEffect(() => { localStorage.setItem("todos", JSON.stringify(todos)); }, [todos]);   // persist

  const visible = todos.filter(t => filter === "all" || (filter === "done") === t.done);   // derived
  const remaining = todos.filter(t => !t.done).length;

  return (
    <section>
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) { dispatch({ type: "add", text: text.trim(), id: crypto.randomUUID() }); setText(""); } }}>
        <label htmlFor="new-todo">New todo</label>
        <input id="new-todo" value={text} onChange={e => setText(e.target.value)} />
        <button>Add</button>
      </form>
      <ul>
        {visible.map(t => (
          <li key={t.id}>
            <input type="checkbox" checked={t.done} onChange={() => dispatch({ type: "toggle", id: t.id })} aria-label={`Mark ${t.text} done`} />
            {t.text}
            <button onClick={() => dispatch({ type: "remove", id: t.id })} aria-label={`Delete ${t.text}`}>×</button>
          </li>
        ))}
      </ul>
      <p>{remaining} item{remaining === 1 ? "" : "s"} left</p>
      {(["all", "active", "done"] as const).map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
    </section>
  );
}
```

Things the interviewer is checking: ids generated in the event handler (not during render), stable keys, derived `visible`/`remaining` instead of extra state, immutable reducer, form submit (Enter works), labels, filter could be URL state.

## The reducer, runnable

```ts run
type Todo = { id: string; text: string; done: boolean };
type Action =
  | { type: "add"; id: string; text: string }
  | { type: "toggle"; id: string }
  | { type: "edit"; id: string; text: string }
  | { type: "remove"; id: string }
  | { type: "clearDone" }
  | { type: "toggleAll" };
function todosReducer(state: Todo[], a: Action): Todo[] {
  switch (a.type) {
    case "add": return [...state, { id: a.id, text: a.text, done: false }];
    case "toggle": return state.map(t => (t.id === a.id ? { ...t, done: !t.done } : t));
    case "edit": return a.text.trim() ? state.map(t => (t.id === a.id ? { ...t, text: a.text.trim() } : t)) : state.filter(t => t.id !== a.id);
    case "remove": return state.filter(t => t.id !== a.id);
    case "clearDone": return state.some(t => t.done) ? state.filter(t => !t.done) : state;
    case "toggleAll": { const allDone = state.every(t => t.done); return state.map(t => ({ ...t, done: !allDone })); }
  }
}
let s: Todo[] = [];
let n = 0;
const id = () => `t${++n}`;   // deterministic ids for the demo
for (const a of [
  { type: "add", id: id(), text: "Write tests" }, { type: "add", id: id(), text: "Ship" }, { type: "add", id: id(), text: "Refactor" },
  { type: "toggle", id: "t1" }, { type: "edit", id: "t3", text: "   " }, { type: "toggleAll" },
] as Action[]) s = todosReducer(s, a);
console.log(s.map(t => `${t.done ? "[x]" : "[ ]"} ${t.text}`).join("\n"));
```

The `edit` with blank text deletes the item (TodoMVC convention), and `toggleAll` marks all done unless all are already done.

## Exercise: filter and counts

Implement `summary(todos, filter)` returning `{ visible: string[], remaining: number, hasDone: boolean }`.

```ts exercise id=todo-summary
type Todo = { id: string; text: string; done: boolean };
type Filter = "all" | "active" | "done";
function summary(todos: Todo[], filter: Filter) {
  // TODO
  return { visible: [] as string[], remaining: 0, hasDone: false };
}
const todos: Todo[] = [{ id: "1", text: "a", done: true }, { id: "2", text: "b", done: false }, { id: "3", text: "c", done: false }];
console.log(JSON.stringify(summary(todos, "active")), JSON.stringify(summary(todos, "done").visible), summary([], "all").hasDone);
```

```text expect id=todo-summary
{"visible":["b","c"],"remaining":2,"hasDone":true} ["a"] false
```

```ts solution id=todo-summary
type Todo = { id: string; text: string; done: boolean };
type Filter = "all" | "active" | "done";
function summary(todos: Todo[], filter: Filter) {
  const visible = todos.filter(t => filter === "all" || (filter === "done") === t.done).map(t => t.text);
  return { visible, remaining: todos.filter(t => !t.done).length, hasDone: todos.some(t => t.done) };
}
const todos: Todo[] = [{ id: "1", text: "a", done: true }, { id: "2", text: "b", done: false }, { id: "3", text: "c", done: false }];
console.log(JSON.stringify(summary(todos, "active")), JSON.stringify(summary(todos, "done").visible), summary([], "all").hasDone);
```

## Interview check

**Q: Why not store `visibleTodos` in state?**
> It is derived from `todos` and `filter`. Storing it duplicates data that can drift; compute it during render (memoise only if profiling shows it is expensive).

**Q: Where should the new todo id be generated?**
> In the event handler or action creator (`crypto.randomUUID()`, RTK's `prepare` with `nanoid`), never during render or inside the reducer, which must be pure and deterministic.

**Q: Why use a `<form>` with onSubmit instead of a button onClick?**
> Enter submits naturally, it is semantically correct, and it works with native validation and React 19 form actions.

**Q: How would you persist todos?**
> Lazy-initialise from `localStorage` in the reducer/state initialiser, write in an effect when `todos` changes, wrap in try/catch, and version the stored shape; for multi-tab sync listen to the `storage` event (a good `useSyncExternalStore` use).

**Q: How would you scale this to thousands of todos?**
> Normalise by id, memoise rows, select per-row data, virtualise the list, and move the filter into the URL.
