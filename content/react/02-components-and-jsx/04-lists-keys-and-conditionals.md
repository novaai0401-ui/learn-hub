---
title: Lists, keys and conditional rendering
description: Rendering collections with map, choosing keys, and conditional patterns that keep or reset state.
minutes: 11
objectives:
  - Render lists with stable keys
  - Explain the bug caused by index keys on reorderable lists
  - Choose between ternary, && and early return for conditionals
---

## Explain it like I'm 10

To show a list, you turn each item of data into an element. Each item needs a key, a stable name, so React can tell which item is which when the list changes. You can also show or hide parts depending on conditions, and that choice can keep or reset a component's state.

Think of name tags at a party. If guests swap seats, name tags let you know who is who. Without them (or using seat numbers), you might give Sam's drink to Ana.

Example: a shopping list (Milk, Eggs, Bread) where each row has its own text box. You type "2 litres" in the Milk row, then delete Milk. With position keys, Eggs moves into position 0 and takes over Milk's old row, so Eggs now shows "2 litres". Using each item's own id as the key fixes it.

**Words to know**
- **map**: turning each array item into an element.
- **key**: a stable, unique identifier for a list item.
- **Index key**: using the position as key; breaks when items move or are removed.
- **Conditional rendering**: showing elements based on a condition.
- **State reset**: a component losing its state because React treats it as new.

## Lists

```tsx
function TodoList({ todos }: { todos: Todo[] }) {
  return (
    <ul>
      {todos.map(t => <TodoRow key={t.id} todo={t} />)}
    </ul>
  );
}
```

Keys must be **unique among siblings** and **stable across renders**. Good: database ids, slugs. Bad: `Math.random()` (remounts every render), array index for lists that reorder, insert or delete.

## Why index keys break

React matches old and new children by key. With index keys, deleting the first row makes the *second* item inherit the first row's fiber, including its uncontrolled input value and local state.

```ts run
type Row = { key: string; label: string };
type Fiber = { key: string; label: string; draft: string }; // draft = local state (e.g. an uncontrolled input)

function reconcile(old: Fiber[], next: Row[]): Fiber[] {
  const byKey = new Map(old.map(f => [f.key, f]));
  return next.map(r => {
    const f = byKey.get(r.key);
    return f ? { ...f, label: r.label } : { key: r.key, label: r.label, draft: "" };
  });
}

const items = ["Milk", "Eggs", "Bread"];
const withIndex = (xs: string[]) => xs.map((label, i) => ({ key: String(i), label }));
const withId = (xs: string[]) => xs.map(label => ({ key: label, label }));

for (const [name, keyer] of [["index keys", withIndex], ["stable keys", withId]] as const) {
  let fibers = reconcile([], keyer(items));
  fibers[0].draft = "2 litres";              // user typed in the Milk row
  fibers = reconcile(fibers, keyer(items.slice(1)));  // delete Milk
  console.log(name, "->", fibers.map(f => `${f.label}[${f.draft}]`).join(" "));
}
```

With index keys, "Eggs" now shows "2 litres". Index keys are fine only for static lists that never reorder and hold no state.

## Conditional rendering and state

```tsx
{isLoggedIn ? <Dashboard /> : <Login />}       // different types: swap unmounts one, mounts the other
{error && <ErrorBanner error={error} />}        // boolean guard; beware numbers
if (!user) return <Spinner />;                   // early return before the main JSX
```

State lives at a **position in the tree**, keyed by type + key. Two subtle consequences:

```tsx
// Same type at same position: state is KEPT when isAdmin flips
{isAdmin ? <Form role="admin" /> : <Form role="user" />}
// Force a reset by giving each a key
{isAdmin ? <Form key="admin" role="admin" /> : <Form key="user" role="user" />}
// Classic: reset a profile form when the selected user changes
<ProfileForm key={userId} userId={userId} />
```

## Exercise: detect bad keys

Write `keyProblems(keys)` returning a list of problems: `"duplicate:<k>"` for each duplicated key (once per key, in first-seen order) and `"missing"` if any key is `null`/`undefined`.

```ts exercise id=key-problems
function keyProblems(keys: (string | number | null | undefined)[]): string[] {
  // TODO
  return [];
}
console.log(keyProblems(["a", "b", "a", null, "c", "b", "a"]).join(" "));
console.log(keyProblems([1, 2, 3]).length);
```

```text expect id=key-problems
duplicate:a duplicate:b missing
0
```

```ts solution id=key-problems
function keyProblems(keys: (string | number | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const dups: string[] = [];
  let missing = false;
  for (const k of keys) {
    if (k === null || k === undefined) { missing = true; continue; }
    const s = String(k);
    if (seen.has(s) && !dups.includes(s)) dups.push(s);
    seen.add(s);
  }
  return [...dups.map(d => `duplicate:${d}`), ...(missing ? ["missing"] : [])];
}
console.log(keyProblems(["a", "b", "a", null, "c", "b", "a"]).join(" "));
console.log(keyProblems([1, 2, 3]).length);
```

## Interview check

**Q: Why not use array index as key?**
> When items are inserted, removed or reordered, indexes shift, so React reuses the wrong fiber: local state, input values and focus move to the wrong item, and more DOM work happens.

**Q: Why not `Math.random()`?**
> Keys change every render, so every item unmounts and remounts: lost state, lost focus, and much slower.

**Q: How do you reset a component's state from the parent?**
> Change its `key`. A different key is a different identity, so React unmounts the old instance and mounts a fresh one.

**Q: Do keys need to be globally unique?**
> No, only among siblings in the same array.

**Q: Why is `key` not available as `props.key` in the child?**
> It is consumed by React for reconciliation. Pass it again under another name (`id`) if the child needs it.
