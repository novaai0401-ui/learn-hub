---
title: Nielsen's ten heuristics
description: All ten, with front-end examples, and how to run a heuristic evaluation.
minutes: 15
objectives:
  - Recite the ten heuristics with examples
  - Run a heuristic evaluation with severity ratings
  - State its limits versus user testing
---

## Explain it like I'm 10

Jakob Nielsen wrote ten rules of thumb for usable interfaces, like "show what is happening", "let people undo", and "prevent errors". A heuristic evaluation is when a few experts check a design against these rules to find problems quickly.

It is like a checklist a teacher uses for essays: clear title, paragraphs, spelling checked. It does not replace readers, but it catches common problems fast.

Tiny example: an upload shows nothing for 10 seconds. That breaks "visibility of system status", so you add a progress bar. A delete with no undo breaks "user control and freedom". Three evaluators each list problems and rate how severe they are.

Words to know:
- Heuristic: a rule of thumb.
- Visibility of system status: always show what is going on.
- Match with the real world: use words and ideas users know.
- User control and freedom: easy ways out, like undo.
- Consistency and standards: same things look and work the same.
- Error prevention: design to stop mistakes happening.
- Heuristic evaluation: experts reviewing a design against the heuristics.
- Severity rating: how serious each problem is.

## The ten

| # | Heuristic | Front-end example |
|---|---|---|
| 1 | Visibility of system status | Upload progress, saved indicator |
| 2 | Match between system and the real world | "Shipping address", not "Entity locus" |
| 3 | User control and freedom | Undo, cancel, back button works |
| 4 | Consistency and standards | Same term and same component everywhere |
| 5 | Error prevention | Disable double submit, confirm risky actions |
| 6 | Recognition rather than recall | Recent searches, visible options |
| 7 | Flexibility and efficiency of use | Shortcuts, command palette |
| 8 | Aesthetic and minimalist design | Remove competing content |
| 9 | Help users recognize, diagnose, and recover from errors | Plain message with next step |
| 10 | Help and documentation | Contextual help |

Nielsen published the set in 1994 (developed with Molich from 1990), and NN/g refreshed the explanations in 2020; the ten names are unchanged.

## Heuristic evaluation

Three to five evaluators independently inspect the interface, then merge. Each finding gets a heuristic and
a severity from 0 to 4: 0 not a problem, 1 cosmetic, 2 minor, 3 major, 4 catastrophe. Severity considers
frequency, impact and persistence. It is cheap and finds many issues, yet it produces false positives and
misses domain problems. It complements user testing and does not replace it.

```js run
const findings = [
  { issue: "No save confirmation", h: 1, sev: 3 },
  { issue: "Two terms for customer", h: 4, sev: 2 },
  { issue: "Error shows stack trace", h: 9, sev: 4 },
];
for (const f of [...findings].sort((a, b) => b.sev - a.sev)) console.log(`S${f.sev} H${f.h} ${f.issue}`);
```

## Exercise

```js exercise id=merge
// Several evaluators rate the same issue. Merge to mean severity (1 decimal), sort descending.
const ratings = { "no undo": [3, 4, 3], typo: [1, 1, 0], "lost input": [4, 4, 4] };
function merged(r) {
  return [];
}
console.log(merged(ratings).join("; "));
```

```text expect id=merge
lost input 4.0; no undo 3.3; typo 0.7
```

```js solution id=merge
const ratings = { "no undo": [3, 4, 3], typo: [1, 1, 0], "lost input": [4, 4, 4] };
function merged(r) {
  return Object.entries(r)
    .map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length])
    .sort((a, b) => b[1] - a[1])
    .map(([k, m]) => `${k} ${m.toFixed(1)}`);
}
console.log(merged(ratings).join("; "));
```

## Interview check

**Q: Name the ten heuristics.**

> System status, real-world match, user control, consistency, error prevention, recognition over recall, flexibility, minimalist design, error recovery, help.

**Q: Which do SPAs break most?**

> User control: back button, refresh losing state, and system status when fetching silently.

**Q: Heuristic evaluation versus usability test?**

> The first uses experts and predicts problems cheaply. The second observes real users. Use the first to clear obvious issues, so tests reveal deeper ones.

**Q: Why several evaluators?**

> Single evaluators catch a fraction; Nielsen's data suggests three to five is the efficient range.

**Q: What decides severity?**

> Frequency, impact, persistence.

