---
title: Empty, loading and optimistic states
description: The states mocks forget, skeletons versus spinners, and optimistic UI.
minutes: 12
objectives:
  - List the states of a data view
  - Choose skeleton, spinner or progress
  - Implement optimistic update with rollback
---

## Explain it like I'm 10

Designs often show only the perfect, full screen. Real screens also have empty, loading, error and partial states. This lesson covers each, when to use a skeleton instead of a spinner, and optimistic UI, which shows success before the server confirms.

It is like a new photo album. Before any photos, it should say "Add your first photo" instead of being blank. While photos load, grey boxes in their places show where they will appear.

Tiny example: you tap "like". The heart fills at once, and the request goes in the background. If it fails, the heart empties again and a message says "Could not save, try again". A skeleton of grey bars suits loading a list; a spinner suits a short unknown wait.

Words to know:
- Empty state: what a screen shows when there is no data.
- Loading state: what shows while data is coming.
- Error state: what shows when something fails.
- Skeleton screen: grey placeholder shapes in the layout.
- Spinner: a turning icon showing activity.
- Optimistic UI: showing the expected result before the server confirms.
- Rollback: undoing the optimistic change if it fails.

## The state checklist

Every data view has at least: loading, empty (first use), empty (no results), partial, error, success, stale, offline, too much data, long
text, no permission. Bring this list to design review.

**Empty states** are onboarding: explain what goes here, and offer the action. "No projects yet. Create your first."
"No results" needs a way out: clear filters.

**Skeletons** suit known layouts over about a second, and reduce layout shift. **Spinners** suit small unknown waits.
**Progress bars** suit long measurable tasks. Skeletons must match the final layout, or they mislead. Respect reduced motion.

**Onboarding and notifications** are states too. Teach in context at the moment of need, in place of a tour people skip. Keep notifications relevant and batched, offer per-channel controls, and watch the disable rate as a guardrail.

## Optimistic UI

Update the UI immediately, send the request, and roll back on failure. Use it for likely-success, low-risk actions such as likes.
Avoid it for payments. React 19's `useOptimistic` and TanStack Query's `onMutate` support this.

```js run
function optimistic(state, apply, ok) {
  const prev = state; let s = apply(state); console.log("shown", s);
  if (!ok) { s = prev; console.log("rolled back", s); }
  return s;
}
optimistic(10, x => x + 1, false);
```

```tsx
import { useState } from "react";
export default function App() {
  const [likes, setLikes] = useState(10);
  const [err, setErr] = useState("");
  function like() {
    setErr(""); setLikes(n => n + 1);
    setTimeout(() => { if (Math.random() < 0.5) { setLikes(n => n - 1); setErr("Couldn't save. Try again."); } }, 400);
  }
  return <div><button onClick={like}>Like {likes}</button> <span role="status">{err}</span></div>;
}
```

## Exercise

```js exercise id=view
// Pick the view state from query info.
function view({ loading, error, items, filtered }) {
  return "";
}
console.log(view({ loading: true, items: [] }));
console.log(view({ error: true, items: [1] }));
console.log(view({ items: [], filtered: true }));
console.log(view({ items: [] }));
console.log(view({ items: [1] }));
```

```text expect id=view
skeleton
error-with-stale
no-results
first-use
list
```

```js solution id=view
function view({ loading, error, items, filtered }) {
  if (loading && !items.length) return "skeleton";
  if (error) return items.length ? "error-with-stale" : "error";
  if (!items.length) return filtered ? "no-results" : "first-use";
  return "list";
}
console.log(view({ loading: true, items: [] }));
console.log(view({ error: true, items: [1] }));
console.log(view({ items: [], filtered: true }));
console.log(view({ items: [] }));
console.log(view({ items: [1] }));
```

## Interview check

**Q: Skeleton or spinner?**

> Skeleton for a known layout loading a while; spinner for short unknown waits inside a region.

**Q: When is optimistic UI wrong?**

> When failure is likely or costly, such as payments.

**Q: What must a rollback do?**

> Restore state, tell the user, and offer a retry.

**Q: What should an empty state contain?**

> What it is, why it is empty, and a next action.

**Q: Show stale data on refetch failure?**

> Usually yes, marked as stale, with retry. Blanking loses value.

