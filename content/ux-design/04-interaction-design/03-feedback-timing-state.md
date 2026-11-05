---
title: Feedback, timing and state
description: Response-time limits, undo versus confirm, microinteractions, motion and state modelling.
minutes: 13
objectives:
  - Apply the 0.1, 1 and 10 second limits
  - Prefer undo over confirmation where possible
  - Enumerate UI states with a state machine
---

## Explain it like I'm 10

People feel how fast an interface responds. About a tenth of a second feels instant, about one second keeps their flow, and about ten seconds is the limit before attention wanders. This lesson covers feedback for each, why undo is better than asking "are you sure?", small animations, and planning every state of a screen.

It is like a vending machine. Pressing a button should light it up at once. If the drink takes a few seconds, show it is coming. And if you picked the wrong drink, letting you change your mind is kinder than asking "are you really sure?" every time.

Tiny example: deleting an email shows "Deleted, Undo" for 5 seconds instead of a popup. People click through popups without reading, but undo actually rescues mistakes.

Words to know:
- Response time: how long before the interface reacts.
- Feedback: a sign that the system noticed your action.
- Undo: reversing an action after it happens.
- Confirmation dialog: a popup asking you to confirm.
- Microinteraction: a small single-purpose moment, like a like-button animation.
- Motion: animation used to explain changes.
- State: a situation a screen can be in, like loading or error.

## Three time limits

Nielsen, after Miller 1968 and Card: **0.1 s** feels instant, **1 s** keeps flow, **10 s** is the limit of
attention. Anything longer needs progress, and an option to cancel. The **Doherty threshold** (about
400 ms) is the often-cited rate where productivity rises when systems respond under it.

```js run
const indicator = ms => ms < 100 ? "none" : ms < 1000 ? "subtle state change" : ms < 10000 ? "spinner or skeleton" : "progress bar and cancel";
for (const ms of [50, 400, 3000, 30000]) console.log(ms, indicator(ms));
```

Do not show a spinner instantly; a short delay avoids a flash on fast responses.

## Undo beats confirm

Confirmation dialogs get habituated: people click through. Prefer undo for reversible actions (Gmail's
"Undo send"). Keep confirms for truly irreversible, high-cost actions, and name the object and the
consequence in the button: "Delete 12 invoices", not "OK". For the most destructive, require typing the name.

## Microinteractions and motion

Saffer's model: trigger, rules, feedback, loops and modes. Motion should explain change. Typical durations are
100 to 300 ms, with ease-out on enter. Respect `prefers-reduced-motion`.

```css
.btn { transition: transform 150ms ease-out; }
.btn:active { transform: scale(0.97); }
@media (prefers-reduced-motion: reduce) { .btn { transition: none; } }
```

## Model states explicitly

Boolean flags (`isLoading`, `isError`) allow impossible combinations. A state machine lists every state, which
doubles as a checklist for the designer.

```js exercise id=machine
// Transition table for a save button. Unknown events leave state unchanged.
const t = { idle: { SAVE: "saving" }, saving: { OK: "saved", FAIL: "error" }, saved: { EDIT: "idle" }, error: { SAVE: "saving" } };
function next(state, event) {
  return state; // TODO
}
let s = "idle";
for (const e of ["SAVE", "SAVE", "FAIL", "SAVE", "OK"]) { s = next(s, e); console.log(s); }
```

```text expect id=machine
saving
saving
error
saving
saved
```

```js solution id=machine
const t = { idle: { SAVE: "saving" }, saving: { OK: "saved", FAIL: "error" }, saved: { EDIT: "idle" }, error: { SAVE: "saving" } };
function next(state, event) {
  return t[state][event] ?? state;
}
let s = "idle";
for (const e of ["SAVE", "SAVE", "FAIL", "SAVE", "OK"]) { s = next(s, e); console.log(s); }
```

Note the second `SAVE` is ignored: the double-submit bug disappears by construction.

## Interview check

**Q: When do you show a progress bar rather than a spinner?**

> When the wait can exceed roughly 10 s or progress is measurable. Add cancel.

**Q: Undo or confirm?**

> Undo for reversible actions, because confirms become reflex. Confirm only for irreversible, costly ones.

**Q: How do you avoid spinner flash?**

> Delay showing it by a few hundred ms, and once shown, keep it long enough to avoid flicker.

**Q: Why a state machine for UI?**

> It makes impossible states unrepresentable, and lists all states for design review.

**Q: What does prefers-reduced-motion require?**

> Remove non-essential motion. Keep meaning through a fade or instant change, since motion can trigger vestibular symptoms.

