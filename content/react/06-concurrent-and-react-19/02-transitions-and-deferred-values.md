---
title: useTransition and useDeferredValue
description: Marking updates as non-urgent, interruptible rendering, isPending, deferred values, and how they compare to debouncing.
minutes: 13
objectives:
  - Use startTransition to keep input responsive during expensive renders
  - Use useDeferredValue for a lagging copy of a value
  - Explain interruption with a scheduler model
---

## Explain it like I'm 10

Some updates are urgent, like showing the letter you just typed. Others can wait a little, like re-drawing a big filtered list. useTransition lets you mark an update as non-urgent, so React can interrupt it if something urgent comes. useDeferredValue gives you a lagging copy of a value for the slow part of the screen.

Think of a waiter. Bringing water to a thirsty customer is urgent. Rearranging the dessert display can wait and be dropped halfway if a new order comes in.

Example: typing "cat" into a search over 10,000 items. The input updates instantly; the list updates in a transition, and isPending can show a small spinner.

Where the picture stops working: unlike debouncing, there is no fixed delay; React starts the slow work immediately and only abandons it when newer input arrives.

**Words to know**
- **Transition**: a non-urgent, interruptible update.
- **useTransition**: returns isPending and startTransition.
- **useDeferredValue**: returns a version of a value that may lag behind.
- **isPending**: true while a transition is still rendering.
- **Interruptible rendering**: rendering React can pause or throw away.

## The idea

Some updates are **urgent** (typing, clicking: the user expects immediate feedback); others are **transitions** (showing the filtered list, switching tab content). React 18 lets you mark the second kind so it renders at lower priority and can be interrupted.

```tsx
function Search() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  return (
    <>
      <input value={text} onChange={e => {
        setText(e.target.value);                         // urgent
        startTransition(() => setQuery(e.target.value)); // can be interrupted by the next keystroke
      }} />
      {isPending && <Spinner />}
      <Results query={query} />                          {/* expensive */}
    </>
  );
}
```

```tsx
function Search2() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);            // lags behind during heavy renders
  const stale = deferred !== text;
  return (
    <>
      <input value={text} onChange={e => setText(e.target.value)} />
      <div style={{ opacity: stale ? 0.5 : 1 }}><SlowList query={deferred} /></div>  {/* SlowList must be memo */}
    </>
  );
}
```

- `useTransition` when you own the setter. `useDeferredValue` when you receive a value (prop) and cannot wrap its update.
- `useDeferredValue(value, initialValue)` (React 19) renders `initialValue` first, then the real value in the background.
- Transitions also prevent already-revealed Suspense content from being replaced by a fallback: React keeps the old UI while the new one suspends.
- In React 19, `startTransition` accepts **async** functions (Actions); `isPending` stays true until they settle.

## Interruption model

```ts run
// Each keystroke schedules an urgent update (input) and a transition (list).
// A transition render takes 3 units; urgent work arriving mid-render discards it.
type Work = { kind: "urgent" | "transition"; value: string };
const log: string[] = [];
const keystrokes: Record<number, string> = { 0: "r", 2: "re", 3: "rea", 8: "reac" };
let pendingTransition: Work | null = null;
let progress = 0;
for (let t = 0; t < 12; t++) {
  const key = keystrokes[t];
  if (key) {
    log.push(`t${t} urgent: input shows "${key}"`);
    if (pendingTransition && progress > 0) log.push(`t${t}   discard transition "${pendingTransition.value}" at ${progress}/3`);
    pendingTransition = { kind: "transition", value: key };
    progress = 0;
    continue;
  }
  if (pendingTransition) {
    progress++;
    if (progress === 3) { log.push(`t${t} commit list for "${pendingTransition.value}"`); pendingTransition = null; progress = 0; }
  }
}
console.log(log.join("\n"));
```

The list only commits for "rea" and "reac": the half-finished render for "r" was thrown away and "re" was superseded before it started, so typing was never blocked. A debounce would have waited a fixed delay even on a fast machine.

## Caveats

- State updates in a transition must be inside the callback synchronously (React 19 tracks async actions, but updates after an `await` inside `startTransition` need another `startTransition` wrap, a documented limitation).
- Controlled input values cannot be transitions: the input must update urgently.
- Transitions do not make rendering cheaper; they make it **interruptible**. The slow component should be memoised so the urgent render can skip it.

## Exercise: which state goes where?

For each update, decide `"urgent"` or `"transition"`. The check prints the score.

```ts exercise id=urgent-or-transition
const answers: Record<string, "urgent" | "transition"> = {
  inputText: "transition",
  filteredList: "urgent",
  tabContent: "urgent",
  checkboxChecked: "transition",
  chartForNewRange: "urgent",
};
const truth = { inputText: "urgent", filteredList: "transition", tabContent: "transition", checkboxChecked: "urgent", chartForNewRange: "transition" };
console.log(`${Object.entries(truth).filter(([k, v]) => answers[k] === v).length}/5`);
```

```text expect id=urgent-or-transition
5/5
```

```ts solution id=urgent-or-transition
const answers: Record<string, "urgent" | "transition"> = {
  inputText: "urgent",
  filteredList: "transition",
  tabContent: "transition",
  checkboxChecked: "urgent",
  chartForNewRange: "transition",
};
const truth = { inputText: "urgent", filteredList: "transition", tabContent: "transition", checkboxChecked: "urgent", chartForNewRange: "transition" };
console.log(`${Object.entries(truth).filter(([k, v]) => answers[k] === v).length}/5`);
```

## Interview check

**Q: What does startTransition actually do?**
> It marks the state updates inside it as low priority (transition lanes). React renders them concurrently, yielding to the browser, and abandons the render if a more urgent update arrives.

**Q: useTransition vs useDeferredValue?**
> `useTransition` wraps the setter you control and gives `isPending`. `useDeferredValue` gives a lagging copy of a value you receive; React re-renders with the new value in the background.

**Q: How is this different from debouncing?**
> Debounce delays work by a fixed time even on fast devices and still blocks once it runs. Transitions start immediately, are interruptible, and adapt to device speed. Debounce is still right for limiting network calls.

**Q: Why should the slow child be wrapped in memo when using useDeferredValue?**
> The urgent render passes the old deferred value; with `memo` the child skips that render, so only the background render pays the cost.

**Q: Can a controlled input's value be updated in a transition?**
> No, it must be urgent or the input would lag and drop characters.
