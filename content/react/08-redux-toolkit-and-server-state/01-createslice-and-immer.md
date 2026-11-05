---
title: createSlice and Immer
description: How createSlice generates action creators and a reducer, how Immer turns mutations into immutable updates with proxies, and the rules that come with it.
minutes: 15
objectives:
  - Write a slice with reducers, prepare callbacks and extraReducers
  - Implement a copy-on-write produce with Proxy and explain structural sharing
  - Avoid the two classic Immer mistakes
---

## Explain it like I'm 10

Redux Toolkit's createSlice writes a lot of Redux boilerplate for you: give it a name, starting state and reducer functions, and it creates the reducer and action creators. Inside those reducers you can write code that looks like it changes state directly, because a library called Immer turns those changes into a fresh copy and leaves the original state untouched.

Think of tracing paper. You scribble changes on the tracing sheet laid over the original drawing. At the end, Immer makes a new drawing with your changes, and the original is untouched.

Example: in a todos slice, state.push(newTodo) looks like mutation, but Immer produces a new array and leaves the old one as it was. Todos you did not touch are reused, not copied.

Where the picture stops working: you must either change the draft or return a new value, not both, and changes outside the reducer are not protected.

**Words to know**
- **Slice**: a piece of Redux state with its reducer and actions.
- **createSlice**: generates a reducer and action creators.
- **Action creator**: a function that builds an action object.
- **Immer**: a library that turns "mutations" on a draft into immutable updates.
- **Draft**: a proxy copy you can change safely.
- **Copy-on-write**: copying an object only when it is actually changed.

## createSlice

```ts
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

type Todo = { id: string; text: string; done: boolean };
const todosSlice = createSlice({
  name: "todos",
  initialState: [] as Todo[],
  reducers: {
    added: {
      reducer(state, action: PayloadAction<Todo>) { state.push(action.payload); },   // "mutation" via Immer
      prepare(text: string) { return { payload: { id: nanoid(), text, done: false } }; },
    },
    toggled(state, action: PayloadAction<string>) {
      const t = state.find(t => t.id === action.payload);
      if (t) t.done = !t.done;
    },
    cleared: () => [],                                     // returning a new value is also allowed
  },
  extraReducers: builder => {
    builder.addCase(userLoggedOut, () => []);             // respond to actions defined elsewhere
  },
  selectors: { selectDone: state => state.filter(t => t.done) },   // RTK 2
});
export const { added, toggled, cleared } = todosSlice.actions;    // added.type === "todos/added"
export default todosSlice.reducer;
```

`createSlice` = `createAction` for each case + `createReducer` (a lookup table wrapped in Immer). Action types are `"<name>/<key>"`. Action creators have `.type` and `.match(action)` (a type guard).

## How Immer works: copy-on-write proxies

`produce(base, recipe)` hands the recipe a **Proxy draft**. Reads pass through to the original. The first write to a node creates a shallow copy of that node and marks its ancestors modified. At the end, modified nodes are finalised into new objects; untouched subtrees keep their original references, and the result is frozen in development.

```ts run
function produce<T extends object>(base: T, recipe: (draft: T) => void | T): T {
  type Meta = { base: any; copy: any; modified: boolean; parent?: Meta; key?: PropertyKey; children: Map<PropertyKey, any> };
  const metas = new WeakMap<object, Meta>();
  function markModified(m: Meta) {
    if (m.modified) return;
    m.modified = true;
    m.copy = Array.isArray(m.base) ? [...m.base] : { ...m.base };
    if (m.parent) markModified(m.parent);
  }
  function createDraft(value: any, parent?: Meta, key?: PropertyKey): any {
    const meta: Meta = { base: value, copy: undefined, modified: false, parent, key, children: new Map() };
    const proxy = new Proxy(value, {
      get(_t, prop) {
        const source = meta.modified ? meta.copy : meta.base;
        const v = source[prop];
        if (v !== null && typeof v === "object" && v === meta.base[prop]) {   // lazily draft children
          if (!meta.children.has(prop)) meta.children.set(prop, createDraft(v, meta, prop));
          return meta.children.get(prop);
        }
        return typeof v === "function" ? v.bind(proxy) : v;
      },
      set(_t, prop, v) {
        markModified(meta);
        meta.copy[prop] = v;
        meta.children.delete(prop);
        return true;
      },
      deleteProperty(_t, prop) { markModified(meta); delete meta.copy[prop]; return true; },
    });
    metas.set(proxy, meta);
    return proxy;
  }
  function finalize(draft: any): any {
    const meta = metas.get(draft);
    if (!meta) return draft;
    if (!meta.modified) return meta.base;                                 // structural sharing
    for (const [k, child] of meta.children) {
      if (meta.copy[k] === meta.base[k]) meta.copy[k] = finalize(child);
    }
    for (const k of Object.keys(meta.copy)) {                             // drafts assigned elsewhere
      if (metas.has(meta.copy[k])) meta.copy[k] = finalize(meta.copy[k]);
    }
    return Object.freeze(meta.copy);
  }
  const root = createDraft(base);
  const returned = recipe(root);
  return returned !== undefined ? returned : finalize(root);
}

const state = { user: { name: "Ada", prefs: { theme: "light" } }, todos: [{ id: 1, done: false }, { id: 2, done: false }] };
const next = produce(state, d => {
  d.todos[1].done = true;
  d.todos.push({ id: 3, done: false });
});
console.log(JSON.stringify(next.todos));
console.log("original untouched:", state.todos[1].done === false, state.todos.length);
console.log("todos copied:", next.todos !== state.todos, "| todo[0] shared:", next.todos[0] === state.todos[0], "| user shared:", next.user === state.user);
console.log("no-op returns base:", produce(state, d => { void d.user.name; }) === state);
```

Simplification: real Immer also handles Maps/Sets, patches (`produceWithPatches`, used by RTK Query for optimistic updates), auto-freezing in production, and reverting to the base when a write sets the same value.

## Two classic mistakes

```ts
// 1. Mutate AND return: Immer throws "An immer producer returned a new value *and* modified its draft"
reducers: { bad(state, a) { state.items.push(a.payload); return state.items; } }

// 2. Reassigning the draft variable does nothing; return the new value instead
reducers: { reset(state) { state = initialState; } }          // BUG: no effect
reducers: { reset() { return initialState; } }                // correct
```

Also: arrow functions with expression bodies return the mutation's result (`(s) => s.push(x)` returns a number). Use braces. And logging a draft shows a Proxy; use `current(draft)` from RTK.

## Exercise: write case reducers

Using the `produce` from above (provided in the hidden setup as `produceLite`), implement the `renamed` and `removed` cases of a slice-like reducer by mutating the draft.

```ts setup
function produceLite<T>(base: T, recipe: (d: T) => void): T {
  const copy = structuredClone(base);
  recipe(copy);
  return JSON.stringify(copy) === JSON.stringify(base) ? base : copy;
}
```

```ts exercise id=slice-cases
type Item = { id: number; name: string };
type Act = { type: "items/renamed"; payload: { id: number; name: string } } | { type: "items/removed"; payload: number };
function reducer(state: Item[], action: Act): Item[] {
  return produceLite(state, draft => {
    switch (action.type) {
      case "items/renamed":
        // TODO: find the item and set its name
        break;
      case "items/removed":
        // TODO: splice it out of the draft
        break;
    }
  });
}
let s: Item[] = [{ id: 1, name: "a" }, { id: 2, name: "b" }];
s = reducer(s, { type: "items/renamed", payload: { id: 2, name: "B" } });
s = reducer(s, { type: "items/removed", payload: 1 });
console.log(JSON.stringify(s));
```

```text expect id=slice-cases
[{"id":2,"name":"B"}]
```

```ts solution id=slice-cases
type Item = { id: number; name: string };
type Act = { type: "items/renamed"; payload: { id: number; name: string } } | { type: "items/removed"; payload: number };
function reducer(state: Item[], action: Act): Item[] {
  return produceLite(state, draft => {
    switch (action.type) {
      case "items/renamed": {
        const item = draft.find(i => i.id === action.payload.id);
        if (item) item.name = action.payload.name;
        break;
      }
      case "items/removed": {
        const i = draft.findIndex(x => x.id === action.payload);
        if (i >= 0) draft.splice(i, 1);
        break;
      }
    }
  });
}
let s: Item[] = [{ id: 1, name: "a" }, { id: 2, name: "b" }];
s = reducer(s, { type: "items/renamed", payload: { id: 2, name: "B" } });
s = reducer(s, { type: "items/removed", payload: 1 });
console.log(JSON.stringify(s));
```

(The setup's `produceLite` deep-clones for simplicity; it does not preserve structural sharing like real Immer.)

## Interview check

**Q: How can createSlice reducers "mutate" state?**
> They run inside Immer's `produce`. The draft is a Proxy that records writes, copies only the modified path, and returns a new immutable object with untouched branches shared.

**Q: What does createSlice generate?**
> Action creators (with `type` and `match`) named `"slice/caseName"`, a reducer built with `createReducer`, optional memoised selectors, and `prepare` support for payload construction.

**Q: When do you use extraReducers?**
> To respond to actions not defined by this slice: another slice's actions, `createAsyncThunk` lifecycle actions (`pending/fulfilled/rejected`), or RTK Query matchers.

**Q: What is wrong with `reset(state) { state = initialState }`?**
> Reassigning the local parameter does not change the draft. Return the replacement value instead.

**Q: Is Immer free?**
> No. Proxies and finalisation cost more than hand-written spreads, noticeable for very large updates in hot loops, but for typical reducers the readability and safety are worth it.
