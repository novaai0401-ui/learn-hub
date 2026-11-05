---
title: Rapid-fire React and Redux questions
description: Forty short questions with crisp answers spanning rendering, hooks, concurrency, React 19, Redux and performance, plus a self-check drill.
minutes: 15
objectives:
  - Answer the most common React and Redux questions in two sentences each
  - Spot the precise wording interviewers listen for
  - Drill weak areas with a self-scoring quiz
---

## Explain it like I'm 10

This lesson is a quick-fire quiz: about forty short questions with crisp answers covering how React renders, hooks, concurrent features, React 19, Redux and performance. It ends with a self-check drill and a small runnable puzzle.

Think of practising times tables with flashcards. Each card is short; the goal is to answer quickly and correctly, and spot which ones you still hesitate on.

Example: "Why do keys matter?" Answer in one line: keys tell React which list item is which, so state and DOM stay with the right item when the list changes.

**Words to know**
- **Rapid-fire**: many short questions asked quickly.
- **Reconciliation**: React comparing old and new trees to update the screen.
- **Concurrency**: React's ability to pause and prioritise rendering work.
- **Batching**: grouping updates into one render.
- **Self-check drill**: questions you answer on your own and then compare.

## Rendering and reconciliation

| Question | Answer |
|---|---|
| What triggers a render? | Initial mount, own state change, parent render, context change (plus external store subscriptions). |
| Render vs commit? | Render calls components and diffs (pure, interruptible); commit applies DOM changes, refs and effects (sync). |
| Why keys? | Identify children across renders so state and DOM are matched to the right item. |
| Index as key? | Only for static lists; reorders and deletions move state to the wrong row. |
| Type change at same position? | Unmounts and remounts the subtree; state is lost. |
| What is Fiber? | The reconciler's unit of work and linked tree enabling interruptible, prioritised rendering (React 16). |
| What are lanes? | Bitmask priorities assigned to updates; React renders highest-priority lanes first. |
| Element vs component? | Component is the function; element is the immutable `{type, props, key}` object it returns. |

## Hooks

| Question | Answer |
|---|---|
| Rules of hooks? | Call at the top level of components/custom hooks only; order must be identical every render. |
| Why? | Hooks are stored by call order on the fiber. |
| `setState` three times with `count + 1`? | Adds one; use the updater form. |
| Effect dependency comparison? | `Object.is`, element by element. |
| Cleanup timing? | Before the next run of the effect and on unmount. |
| useLayoutEffect? | Before paint, synchronous, for measuring; blocks the frame. |
| useRef vs useState? | Ref changes do not re-render; state changes do. |
| useMemo guarantee? | None; it is a performance hint. |
| useCallback? | `useMemo(() => fn, deps)`; useful for memo children and hook deps. |
| useId? | SSR-stable unique ids from tree position; not for keys. |
| useSyncExternalStore? | Tear-free subscription to external stores; `getSnapshot` must be cached. |
| useEffectEvent? | React 19.2: non-reactive function reading latest values from inside effects. |

## Concurrency and React 19

| Question | Answer |
|---|---|
| Automatic batching? | React 18: updates from any source in one task render once. |
| startTransition? | Marks updates non-urgent and interruptible; `isPending` while rendering. |
| useDeferredValue? | A lagging copy of a value rendered in the background. |
| Suspense mechanism? | A component throws a promise; nearest boundary shows fallback and retries. |
| Error boundary limits? | Not event handlers, async code, SSR, or itself. |
| Actions? | Async functions in transitions; React manages pending, errors and optimistic state. |
| useActionState? | `[state, dispatch, isPending]` for an action reducer, often a form action. |
| useOptimistic? | Temporary state shown while an action is pending; reverts automatically. |
| `use`? | Reads promises (suspends) or context; may be conditional. |
| ref in React 19? | A normal prop on function components; forwardRef unnecessary. |
| Server Components? | Server-only components with no client JS; output is a serialised tree. |
| React Compiler? | Build-time automatic memoisation (1.0 stable, Oct 2025), relies on Rules of React. |

## Redux and state

| Question | Answer |
|---|---|
| Three principles? | Single store, read-only state changed via actions, pure reducers. |
| Middleware signature? | `store => next => action`. |
| Thunk? | Middleware that calls dispatched functions with `(dispatch, getState)`. |
| Saga vs thunk? | Sagas: generators with declarative effects for complex orchestration; thunks: simple async functions. |
| Why Immer? | Write "mutating" reducers that produce immutable updates with structural sharing. |
| createAsyncThunk actions? | `pending`, `fulfilled`, `rejected`, with `meta.requestId` and `meta.arg`. |
| Entity adapter? | Normalised `{ids, entities}` with CRUD reducers and selectors. |
| RTK Query invalidation? | `providesTags` and `invalidatesTags`; matching subscribed queries refetch, matching unsubscribed entries are removed. |
| Reselect? | Memoised derived data; recomputes only when input selector results change by reference. |
| Context vs Redux? | Context transports a value without selectors; Redux is a store with subscriptions, middleware and devtools. |

## Self-check drill

Mark each statement true or false. The check prints your score; aim for 10/10 before an interview.

```ts exercise id=true-false
const answers: boolean[] = [
  true,  // 1. A child re-renders when its parent renders even if props are unchanged (no memo).
  true,  // 2. useEffect cleanup runs with the values from the render that created it.
  true,  // 3. React.memo prevents re-renders caused by context changes.
  true,  // 4. useSyncExternalStore updates can be made non-blocking with startTransition.
  true,  // 5. Error boundaries catch errors thrown in onClick handlers.
  true,  // 6. In React 18, setState calls inside setTimeout are batched with createRoot.
  true,  // 7. useMemo is guaranteed to keep its cached value.
  true,  // 8. Server Components can use useState.
  true,  // 9. Redux reducers may call APIs if they return quickly.
  true,  // 10. RTK Query shares one request between components using the same endpoint and args.
];
const truth = [true, true, false, false, false, true, false, false, false, true];
console.log(`${answers.filter((a, i) => a === truth[i]).length}/10`);
```

```text expect id=true-false
10/10
```

```ts solution id=true-false
const answers: boolean[] = [true, true, false, false, false, true, false, false, false, true];
const truth = [true, true, false, false, false, true, false, false, false, true];
console.log(`${answers.filter((a, i) => a === truth[i]).length}/10`);
```

## A quick runnable recap: predict the batch

```ts run
// What does the user see after one click handler runs these updates? (React 18+ semantics)
let count = 0;
const queue: Array<(c: number) => number> = [];
const setCount = (u: number | ((c: number) => number)) => queue.push(typeof u === "function" ? u : () => u);
function onClick() {
  setCount(count + 1);       // replace with 1
  setCount(c => c + 1);      // 2
  setCount(5);               // 5
  setCount(c => c * 2);      // 10
}
onClick();
count = queue.reduce((c, u) => u(c), count);
console.log("rendered once with count =", count);
```

## Interview check

**Q: In one sentence, what is reconciliation?**
> Comparing the new element tree with the previous fiber tree to decide which components to update, mount or unmount and which host nodes to change.

**Q: In one sentence, why do hooks have rules?**
> Hook state is stored by call order on the fiber, so the order must be the same on every render.

**Q: In one sentence, what did React 18 add?**
> A concurrent renderer opt-in via `createRoot`, with automatic batching, transitions, deferred values, streaming SSR with Suspense, and `useId`/`useSyncExternalStore`.

**Q: In one sentence, what did React 19 add?**
> Actions with `useActionState`, `useOptimistic` and form actions, the `use` API, ref as a prop, metadata/stylesheet support, and stable Server Components and Server Functions.

**Q: In one sentence, when is Redux the right choice?**
> When many features share complex, frequently updated client state and the team benefits from strict conventions, middleware and time-travel tooling; server data should still go through RTK Query or a similar cache.
