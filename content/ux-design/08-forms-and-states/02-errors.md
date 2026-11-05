---
title: Error design
description: Messages that help, prevention, recovery and accessible announcement.
minutes: 12
objectives:
  - Write error messages with cause and fix
  - Keep user input on failure
  - Wire errors for assistive technology
---

## Explain it like I'm 10

Errors will happen, so design them well. A good error message says what went wrong and how to fix it, in plain words, next to the problem. Better still, prevent errors. And make sure screen reader users hear about errors too.

It is like a helpful teacher. Instead of writing "Wrong!" on your work, they write "You forgot to carry the 1 in the second line." Even better, they give you squared paper so your columns line up and mistakes are less likely.

Tiny example: bad, "Error 422". Good, "Card number must be 16 digits. You entered 15." Keep what the user typed. Move focus to the first error, and announce it for screen readers.

Words to know:
- Error message: text explaining a problem.
- Prevention: design that stops mistakes happening.
- Recovery: helping the user fix the problem.
- Constraint: a limit that stops invalid input.
- Live region: an area screen readers announce when it changes.
- Focus: which element is active for keyboard input.
- aria-describedby: links an error message to its field for screen readers.

## A good error message

Says what happened, why, and what to do, in user language, without blame. Near the problem.

| Bad | Better |
|---|---|
| Error 422 | That card has expired. Use another or update the date. |
| Invalid input | Enter a date like 31/12/2026. |
| Something went wrong | We couldn't save. Your changes are kept here. Try again. |

**Levels**: inline for fields, a summary at the top for long forms, toast for transient, page for fatal, and a boundary for a broken widget. React error boundaries contain failure to part of the page. Retry with backoff for network failures, and queue offline work.

Never discard input. Treat session expiry as a form-saving problem.

```tsx
import React from "react";
export default function App() {
  const [v, setV] = React.useState("");
  const err = v && !v.includes("@") ? "Enter an email like name@example.com" : "";
  return (
    <div>
      <label htmlFor="m">Email</label><br />
      <input id="m" value={v} onChange={e => setV(e.target.value)} aria-invalid={!!err} aria-describedby={err ? "me" : undefined} />
      {err && <p id="me" role="alert" style={{ color: "#b42318" }}>Error: {err}</p>}
    </div>
  );
}
```

```js run
const map = { 401: "Please sign in again. Your work is saved.", 409: "Someone else changed this. Review their edit.", 429: "Too many tries. Wait a minute.", 500: "We couldn't do that. Try again." };
const msg = s => map[s] ?? map[500];
console.log(msg(409)); console.log(msg(503));
```

## Exercise

```js exercise id=retry
// Exponential backoff delays with cap: base * 2^attempt, capped at max.
function delays(base, max, n) {
  return [];
}
console.log(delays(500, 4000, 5).join(" "));
```

```text expect id=retry
500 1000 2000 4000 4000
```

```js solution id=retry
function delays(base, max, n) {
  return Array.from({ length: n }, (_, i) => Math.min(base * 2 ** i, max));
}
console.log(delays(500, 4000, 5).join(" "));
```

## Interview check

**Q: What makes a good error message?**

> Cause and next step, plain words, near the problem, no blame.

**Q: How does a screen reader learn of an error?**

> `aria-invalid`, `aria-describedby`, and focus moved to the summary or a live region announcing it.

**Q: Toast for form errors?**

> No. It vanishes, and it is far from the field.

**Q: How do you handle a 409 conflict?**

> Show both versions, or merge. Never silently overwrite.

**Q: Where do error boundaries belong?**

> Around independent regions, so one failed widget does not blank the page.

