---
title: Identity and state preservation
description: How React decides whether state survives a render, using position, type and key, and how to use that deliberately.
minutes: 11
objectives:
  - Predict whether state is preserved or reset given a JSX change
  - Use keys to reset state intentionally
  - Explain state preservation across conditional branches
---

## Explain it like I'm 10

React keeps a component's state only if, on the next render, the same type of component appears in the same place in the tree with the same key. Change the type, move it, or change its key, and React throws away the old state and starts fresh.

Think of lockers in a hallway. React decides whose stuff is in a locker by the locker's position and the name tag on it, not by who you think should be there.

Example: a ternary shows <Counter /> for Alice or <Counter /> for Bob in the same spot. The count carries over when you switch, because it is the same type in the same place. Give them key="alice" and key="bob" and each gets its own fresh count.

**Words to know**
- **Identity**: how React decides a component is "the same one" as before.
- **Position**: where in the parent's children a component appears.
- **Type**: which component or tag is rendered.
- **key**: an explicit identity; changing it forces a reset.
- **State preservation**: keeping state across renders.

## The rule

State belongs to a **slot in the rendered tree**, identified by the path of `(type, key or index)` from the root. If the slot's identity is the same in the next render, state is preserved; otherwise it is destroyed.

```text
render 1:  App > div > [0] Counter          render 2 (isFancy): App > div > [0] Counter
           same path, same type  -> state kept, even though a prop changed

render 1:  App > div > [0] Counter          render 2: App > section > [0] Counter
           parent type changed   -> subtree remounted, state lost
```

## A model of slot identity

```ts run
type El = { type: string; key?: string; children?: El[] };
function paths(el: El, prefix = "", index = 0, out: string[] = []): string[] {
  const id = `${prefix}/${el.type}${el.key ? "#" + el.key : "@" + index}`;
  out.push(id);
  (el.children ?? []).forEach((c, i) => paths(c, id, i, out));
  return out;
}
function survivors(a: El, b: El) {
  const before = new Set(paths(a));
  const counterPath = paths(b).find(p => p.includes("Counter"))!;
  return before.has(counterPath);
}
const v1: El = { type: "App", children: [{ type: "div", children: [{ type: "Counter" }] }] };
const v2: El = { type: "App", children: [{ type: "div", children: [{ type: "Counter" }] }] };
const v3: El = { type: "App", children: [{ type: "section", children: [{ type: "Counter" }] }] };
console.log("same wrapper keeps Counter:", survivors(v1, v2));
console.log("different wrapper keeps Counter:", survivors(v1, v3));
```

## Ternaries at the same position

```tsx
// One slot, same type both branches: state is SHARED between "Alice" and "Bob"
{isPlayerA ? <Score person="Alice" /> : <Score person="Bob" />}

// Fix 1: different keys
{isPlayerA ? <Score key="A" person="Alice" /> : <Score key="B" person="Bob" />}

// Fix 2: different positions (each && occupies its own child slot)
{isPlayerA && <Score person="Alice" />}
{!isPlayerA && <Score person="Bob" />}
```

Fix 2 works because the children array is `[slot0, slot1]`; `false` still occupies a slot.

## Exercise: preserved or reset?

For each scenario, set the answer to `"kept"` or `"reset"`. The check prints the number you got right.

```ts exercise id=kept-or-reset
const answers: Record<string, "kept" | "reset"> = {
  // <Counter color={c}/> where c changes from red to blue
  propChange: "reset",
  // {flag ? <Counter key="x"/> : <Counter key="y"/>} and flag flips
  keyChange: "kept",
  // {flag ? <Counter/> : <p>off</p>} toggled away and back
  swappedOut: "kept",
  // {flag ? <Counter/> : <Counter/>} and flag flips (no keys)
  sameSlotSameType: "reset",
};
const truth = { propChange: "kept", keyChange: "reset", swappedOut: "reset", sameSlotSameType: "kept" };
const score = Object.entries(truth).filter(([k, v]) => answers[k] === v).length;
console.log(`${score}/4`);
```

```text expect id=kept-or-reset
4/4
```

```ts solution id=kept-or-reset
const answers: Record<string, "kept" | "reset"> = {
  propChange: "kept",
  keyChange: "reset",
  swappedOut: "reset",
  sameSlotSameType: "kept",
};
const truth = { propChange: "kept", keyChange: "reset", swappedOut: "reset", sameSlotSameType: "kept" };
const score = Object.entries(truth).filter(([k, v]) => answers[k] === v).length;
console.log(`${score}/4`);
```

## Preserving state when hidden

Unmounting destroys state. Options if you need to keep it (e.g. tabs):
- Lift the state up, or into a store.
- Keep it mounted and hide with CSS (`hidden`), at the cost of keeping it rendered.
- React 19.2 `<Activity mode="hidden">`: keeps state and DOM, unmounts effects, and renders hidden content at low priority.

```tsx
<Activity mode={tab === "inbox" ? "visible" : "hidden"}><Inbox /></Activity>
```

## Interview check

**Q: When is component state preserved across renders?**
> When the same component type renders at the same position (same parent path and same key or index). Changing props does not reset state.

**Q: How do you reset a form when the selected record changes?**
> `<Form key={recordId} />`. Avoid a `useEffect` that copies props into state.

**Q: Why does `{a ? <X/> : <X/>}` share state?**
> Both branches produce the same type at the same child index, so React sees one continuous instance.

**Q: Does moving a keyed child to a different parent preserve its state?**
> No. Keys are scoped to a sibling list; reparenting unmounts and remounts.

**Q: What does `<Activity>` add over conditional rendering?**
> Hidden content keeps its state and DOM while effects are cleaned up, and it can pre-render at low priority, so switching back is instant.
