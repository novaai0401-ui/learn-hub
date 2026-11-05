---
title: The design challenge
description: A timed whiteboard, worked through for a real prompt.
minutes: 20
objectives:
  - Follow a repeatable challenge structure
  - Cover states, accessibility and metrics unprompted
---

## Explain it like I'm 10

A design challenge is a timed interview task: you get a prompt and design a solution on a whiteboard, thinking aloud. This lesson gives a 45-minute structure and works through a real prompt: appointment booking for a dental clinic.

It is like a cooking show challenge. You get a mystery basket and a time limit. You ask what the judges want, plan quickly, cook the main dish, and explain your choices as you go.

Tiny example: clarify first: who books, patients or staff, on phones or computers? Define success, like "booked in under a minute". Sketch the main flow: choose treatment, pick a time, confirm. Then cover states, like no slots left, accessibility, and how you would measure it.

Words to know:
- Design challenge: a timed interview task to design something.
- Prompt: the problem you are given.
- Clarifying questions: questions to understand the problem first.
- User flow: the steps a user takes to finish a task.
- Success metric: a number that shows the design works.
- Edge case: an unusual situation, like no available slots.

## Structure, for 45 minutes

| Time | Step |
|---|---|
| 5 | Clarify: users, platform, goal, constraints |
| 5 | Pick a user and job, and define a success metric |
| 5 | Map flow |
| 15 | Sketch two options, then choose |
| 10 | States, accessibility, performance, edge cases |
| 5 | Metrics, risks, next steps |

Think aloud, ask questions, and state assumptions. Interviewers grade reasoning, not drawing.

## Worked prompt: "Design appointment booking for a dental clinic"

**Clarify**: patients booking on phones, some elderly, Indian market, clinic staff confirm. Goal: reduce phone calls.

**Job story**: When my tooth hurts, I want the earliest slot near me, so I can get relief without phoning around.

**Metric**: booking completion rate, time to book, and share of phone bookings. Guardrail: no-shows.

**Flow**: reason, slot, details with OTP, confirmation, reminder. Guest flow first: no account.

**Options**: A, wizard, simple on small screens. B, single page with a calendar, faster for repeats. Choose A for first-time, elderly users, with earliest slot preselected (a default, Hick).

**States**: no slots (offer waitlist), slot taken during booking (409, offer the next), OTP failure, offline, loading skeleton.

**Accessibility**: big targets, real buttons for slots with full labels ("Tuesday 4 PM"), 200% zoom, no drag, paste allowed in OTP (3.3.8), and `autocomplete="one-time-code"`.

**Performance**: low-end Android on 3G, so server-render the shell, keep JS small.

**Ethics**: no fake "only 1 left", and health data needs consent and minimal collection.

```tsx
import { useState } from "react";
const slots = ["Tue 4:00 PM", "Tue 4:30 PM", "Wed 10:00 AM"];
export default function App() {
  const [pick, setPick] = useState(slots[0]);
  return (
    <fieldset>
      <legend>Choose a time</legend>
      {slots.map(s => (
        <label key={s} style={{ display: "block", padding: 12 }}>
          <input type="radio" name="slot" checked={pick === s} onChange={() => setPick(s)} /> {s}
        </label>
      ))}
      <p role="status">Selected: {pick}</p>
    </fieldset>
  );
}
```

```js run
const earliest = slots => [...slots].sort((a, b) => a - b)[0];
console.log(earliest([1630, 1600, 1000]));
```

## Exercise

```js exercise id=slot
// Booking conflict: if a slot was taken, return next free after it, or "waitlist".
function rebook(slots, taken, wanted) {
  return "";
}
console.log(rebook(["16:00", "16:30", "17:00"], ["16:00", "16:30"], "16:00"));
console.log(rebook(["16:00"], ["16:00"], "16:00"));
```

```text expect id=slot
17:00
waitlist
```

```js solution id=slot
function rebook(slots, taken, wanted) {
  const i = slots.indexOf(wanted);
  return slots.slice(i).find(s => !taken.includes(s)) ?? "waitlist";
}
console.log(rebook(["16:00", "16:30", "17:00"], ["16:00", "16:30"], "16:00"));
console.log(rebook(["16:00"], ["16:00"], "16:00"));
```

## Interview check

**Q: What do you do in the first five minutes?**

> Clarify users, goals, constraints, and agree a metric. Do not draw yet.

**Q: You run out of time.**

> Say what you would do next. Prioritise the core flow.

**Q: Why show two options?**

> It proves the choice was reasoned.

**Q: Should a front-end lead draw?**

> Boxes are enough. Add state and engineering depth.

**Q: Second prompt to practise?**

> "Redesign notifications for a team tool": reduce noise, grouping, preferences, digest, mute, and measure disable rate.
