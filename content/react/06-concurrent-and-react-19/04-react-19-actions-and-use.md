---
title: "React 19: Actions, useActionState, useOptimistic and use"
description: Async transitions as Actions, form actions, pending and error state, optimistic UI with automatic rollback, and reading promises and context with use.
minutes: 16
objectives:
  - Write a form with an Action, useActionState and useFormStatus
  - Implement optimistic updates with useOptimistic and explain rollback
  - Use the use API for promises and conditional context
  - List the other React 19 changes asked about in interviews
---

## Explain it like I'm 10

React 19 adds tools for the common job of "send something to the server and show what happens". An Action is an async function run inside a transition, with pending and error states handled for you. useActionState tracks an action's result. useOptimistic shows the expected result straight away and rolls back if it fails. use reads a promise or a context value.

Think of liking a friend's photo. The heart turns red instantly (optimistic), the app tells the server in the background, and if the server says no, the heart goes back to grey.

Example: a comment form with action={submitComment}. While it sends, the button shows "Posting..."; if it fails, an error message appears, with no manual loading flags.

**Words to know**
- **Action**: an async function used as a transition, often a form's action.
- **useActionState**: hook that holds an action's latest result and pending flag.
- **useOptimistic**: shows a temporary optimistic state during an action.
- **Rollback**: returning to the real state when the action ends or fails.
- **use**: reads a promise (suspending until ready) or a context.

## Actions

React 19 calls a function used in a transition an **Action**. `startTransition` accepts async functions; React tracks pending state across the `await`s, and errors propagate to the nearest error boundary.

```tsx
function UpdateName() {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submit = () => startTransition(async () => {
    const err = await updateName(name);
    if (err) { setError(err); return; }
    redirect("/profile");
  });
  return <button onClick={submit} disabled={isPending}>Update</button>;
}
```

## Form actions and useActionState

```tsx
async function save(prev: State, formData: FormData): Promise<State> {
  const name = String(formData.get("name"));
  if (!name) return { error: "Name required", name };
  await api.save(name);
  return { error: null, name };
}

function Profile() {
  const [state, formAction, isPending] = useActionState(save, { error: null, name: "" });
  return (
    <form action={formAction}>              {/* react-dom: action prop accepts a function */}
      <input name="name" defaultValue={state.name} />
      <SubmitButton />
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
function SubmitButton() {
  const { pending } = useFormStatus();     // react-dom: reads the parent <form>'s status, no prop drilling
  return <button disabled={pending}>Save</button>;
}
```

- `useActionState(fn, initial, permalink?)` returns `[state, dispatchAction, isPending]`; the reducer-like `fn(prevState, payload)` may be async. Calls are queued in order. (It was called `useFormState` in canary/RC builds.)
- `useFormStatus()` (from `react-dom`) returns `{ pending, data, method, action }` for the **parent `<form>`** of the component that calls it. It must be called in a component rendered *inside* the form: calling it in the component that renders the `<form>` itself always reports `pending: false`. `data` is the `FormData` being submitted, useful for showing "Saving ‘Ada’…". It only tracks forms whose `action` is a function (an Action), not a plain `onSubmit`.
- `useActionState`'s `isPending` covers that one action wherever it is dispatched from; `useFormStatus` is for reusable leaf components (a design-system submit button) that should not take a `pending` prop.
- After a successful form action, React **resets uncontrolled fields**. `requestFormReset` exists for manual control.
- With Server Functions (`"use server"`), the same form works before JavaScript loads (progressive enhancement) in frameworks like Next.js.

## useOptimistic

```tsx
function Thread({ messages, send }: Props) {
  const [optimistic, addOptimistic] = useOptimistic(messages, (cur, text: string) => [...cur, { text, sending: true }]);
  async function action(fd: FormData) {
    addOptimistic(String(fd.get("text")));   // shows instantly
    await send(fd);                          // parent updates `messages` when done
  }
  return <form action={action}>{optimistic.map(m => <p key={m.text}>{m.text}{m.sending && " (sending)"}</p>)}<input name="text" /></form>;
}
```

The optimistic value exists **only while the Action is pending**. When the transition finishes, React re-renders from the real `messages`: if the server call failed and `messages` did not change, the optimistic item simply disappears, which is the automatic rollback.

```ts run
// Model of useOptimistic: base state + a queue of optimistic updates applied while an action is pending.
type Msg = { text: string; sending?: boolean };
let base: Msg[] = [{ text: "hi" }];
let optimisticQueue: string[] = [];
const view = () => [...base, ...optimisticQueue.map(text => ({ text, sending: true }))].map(m => m.text + (m.sending ? "*" : "")).join(", ");

async function sendAction(text: string, ok: boolean) {
  optimisticQueue.push(text);                    // addOptimistic
  console.log("pending: ", view());
  await new Promise(r => setTimeout(r, 5));      // server call
  if (ok) base = [...base, { text }];            // real state updated by the action
  optimisticQueue = [];                          // transition ends: optimistic layer dropped
  console.log(ok ? "settled: " : "failed:  ", view());
}
await sendAction("hello", true);
await sendAction("oops", false);
```

## use

```tsx
function Comments({ commentsPromise }: { commentsPromise: Promise<Comment[]> }) {
  const comments = use(commentsPromise);   // suspends until resolved; rejects go to the error boundary
  return comments.map(c => <p key={c.id}>{c.body}</p>);
}
function Heading({ show }: { show: boolean }) {
  if (!show) return null;
  const theme = use(ThemeContext);         // allowed after an early return / in a condition
  return <h1 className={theme}>Hi</h1>;
}
```

- `use` may be called conditionally and in loops (it is not tracked as a hook slot), but only inside components or hooks, and not in try/catch.
- **Do not create the promise in the same client component's render**: a new promise every render suspends forever. Create it in a Server Component, a loader, or a cache, and pass it down.

## Other React 19 changes

| Change | Notes |
|---|---|
| `ref` as a prop | `forwardRef` unnecessary for function components |
| `<Context value>` as provider | `<Context.Provider>` still works, will be deprecated |
| Ref callback cleanup | return a function from a callback ref |
| Document metadata | `<title>`, `<meta>`, `<link>` rendered anywhere are hoisted to `<head>` |
| Stylesheets and scripts | `<link rel="stylesheet" precedence="...">` dedupes and orders; `preload`, `preinit` APIs |
| Hydration errors | one diff-style error instead of many; tolerant of extension-injected tags |
| Removed | `propTypes` and `defaultProps` for function components (use defaults in destructuring), string refs, legacy context, `ReactDOM.render`, `hydrate`, `unmountComponentAtNode` |

## Exercise: an action reducer

Implement `save(prev, form)` for `useActionState`: if `name` is empty, return `{ error: "Name required", saved: prev.saved }`; otherwise append the name to `saved` and clear the error. Calls run in order like React's action queue.

```ts exercise id=action-state
type State = { error: string | null; saved: string[] };
async function save(prev: State, form: Map<string, string>): Promise<State> {
  // TODO
  return prev;
}
let state: State = { error: null, saved: [] };
for (const name of ["ada", "", "grace"]) {
  state = await save(state, new Map([["name", name]]));
  console.log(JSON.stringify(state));
}
```

```text expect id=action-state
{"error":null,"saved":["ada"]}
{"error":"Name required","saved":["ada"]}
{"error":null,"saved":["ada","grace"]}
```

```ts solution id=action-state
type State = { error: string | null; saved: string[] };
async function save(prev: State, form: Map<string, string>): Promise<State> {
  const name = form.get("name") ?? "";
  if (!name) return { error: "Name required", saved: prev.saved };
  await Promise.resolve();
  return { error: null, saved: [...prev.saved, name] };
}
let state: State = { error: null, saved: [] };
for (const name of ["ada", "", "grace"]) {
  state = await save(state, new Map([["name", name]]));
  console.log(JSON.stringify(state));
}
```

## Interview check

**Q: What is an Action in React 19?**
> A function (sync or async) run inside a transition, for example via `startTransition`, `useActionState` or `<form action>`. React manages pending state, errors, optimistic updates and form resets around it.

**Q: How does useOptimistic roll back on failure?**
> The optimistic state is layered on top of the real state only while the Action is pending. When it finishes, React renders from the real state; if the server update failed, the optimistic entry disappears.

**Q: How is `use` different from hooks?**
> It can be called conditionally and in loops, reads promises (suspending) or context, and does not occupy an ordered hook slot. It still must be called during render of a component or hook.

**Q: Why does `use(fetch(url))` inside a client component loop?**
> Each render creates a new promise, which is pending, so the component suspends, re-renders, creates another promise, and never resolves. Promises must be cached or created outside render.

**Q: What replaces defaultProps for function components in React 19?**
> ES default parameters in destructuring: `function Button({ size = "md" })`.
