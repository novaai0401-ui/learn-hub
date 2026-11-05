---
title: Coding rounds - thinking aloud and pacing
description: The phases of a strong coding interview, how to think aloud usefully, how to pace 45 minutes, and what senior candidates are expected to do differently.
minutes: 14
objectives:
  - Run a coding interview through clarify, examples, approach, code, test and complexity
  - Think aloud in a way that gives the interviewer signal and invites hints
  - Pace a 45-minute round and recover when stuck
---

## Explain it like I'm 10

In a coding interview, how you work matters as much as the final code. Saying your thinking aloud, in a useful way, lets the interviewer follow and help.

**Picture it:** a cooking show. The chef does not cook in silence. They say "I am browning the onions first because it adds flavour", taste, and fix things as they go. A good show also keeps time: starter, main and pudding all fit in the hour.

**Tiny example:** a 45-minute round leaves about 40 usable minutes: roughly 4 clarifying, 3 working a couple of examples by hand, 6 agreeing an approach before you type, 18 coding, 5 testing by tracing examples and edge cases, and 3 on complexity and follow-ups. Senior candidates are expected to drive this without being asked.

**Words to know:**
- **Thinking aloud**: explaining your reasoning as you work.
- **Clarifying**: asking about inputs, limits and edge cases before coding.
- **Brute force**: the simplest correct solution, often slow.
- **Complexity**: how time or memory grows with input size.
- **Edge case**: an unusual input, like an empty list.
- **Dry run**: stepping through code by hand with an example.

## The phases

| Phase | Minutes (of ~40 usable) | What you say |
|---|---|---|
| 1. Clarify | 3–5 | inputs, outputs, constraints, edge cases, scale |
| 2. Examples | 2–3 | a normal case and an edge case, worked by hand |
| 3. Approach | 5–7 | brute force first, its complexity, then a better idea; **get buy-in before coding** |
| 4. Code | 15–20 | narrate intent, not keystrokes |
| 5. Test | 5 | trace an example, then edge cases; fix bugs you find |
| 6. Complexity and follow-ups | 2–3 | time/space, trade-offs, how you would productionise it |

Tech Interview Handbook and most interviewer guides weight **communication and process** alongside correctness. A correct solution delivered in silence scores below a slightly buggy one where the interviewer could follow every decision.

## Thinking aloud usefully

- **Narrate decisions, not syntax.** "I'll use a Map keyed by id so lookups are O(1)" beats "now I'm typing const map equals...".
- **State trade-offs as you choose.** "Sorting costs O(n log n) but makes the two-pointer pass trivial; with n up to 10^5 that's fine."
- **Say when you are unsure.** "I think this off-by-one is right; I'll verify when tracing." It invites a hint at the right moment.
- **Pause deliberately.** "Let me think for 30 seconds" is fine. Long silent stretches are not.
- **Take hints gracefully.** A hint is not a failure; ignoring one is.

## What changes at senior level

Interviewers expect seniors to: ask about scale and constraints unprompted, name edge cases before being asked, write clean, well-named, testable code (small functions, no magic numbers), mention **production concerns** (input validation, error handling, observability, cancellation for async work), and discuss trade-offs of alternatives. For front-end rounds, expect "build a component" problems where accessibility (keyboard navigation, ARIA roles) and state management are part of the bar.

## Pacing check

```js run
const plan = { clarify: 4, examples: 3, approach: 6, code: 18, test: 5, complexity: 3 };
function pace(log, total = 45) {
  let t = 0;
  for (const [phase, mins] of log) {
    t += mins;
    const over = mins - (plan[phase] ?? 0);
    console.log(`${phase.padEnd(10)} ${String(mins).padStart(2)}m  (t=${t})${over > 3 ? "  <- over budget by " + over + "m" : ""}`);
  }
  console.log(t > total ? `ran out of time by ${t - total}m` : `${total - t}m spare`);
}
pace([["clarify", 1], ["approach", 2], ["code", 30], ["test", 6], ["complexity", 2]]);
```

Typical failure: rushing clarification and approach and skipping examples saves 10 minutes against the plan, then coding a misunderstood problem runs 12 minutes over budget.

## Exercise: phase coverage

Given an ordered list of phases a candidate went through, write `review(phases)` that prints:

1. `missing: <phases>` from `clarify, examples, approach, code, test, complexity` that never appear (or `missing: none`)
2. `coded before approach` if `code` appears before the first `approach` (or `approach` is missing while `code` is present), else `order ok`

```js exercise id=phase-review
function review(phases) {
  // TODO
}
review(["clarify", "code", "test"]);
review(["clarify", "examples", "approach", "code", "test", "complexity"]);
review(["approach", "clarify", "code", "approach", "test"]);
```

```text expect id=phase-review
missing: examples,approach,complexity
coded before approach
missing: none
order ok
missing: examples,complexity
order ok
```

```js solution id=phase-review
const ALL = ["clarify", "examples", "approach", "code", "test", "complexity"];
function review(phases) {
  const missing = ALL.filter(p => !phases.includes(p));
  console.log(`missing: ${missing.length ? missing.join(",") : "none"}`);
  const a = phases.indexOf("approach"), c = phases.indexOf("code");
  console.log(c !== -1 && (a === -1 || c < a) ? "coded before approach" : "order ok");
}
review(["clarify", "code", "test"]);
review(["clarify", "examples", "approach", "code", "test", "complexity"]);
review(["approach", "clarify", "code", "approach", "test"]);
```

## Interview check

**Q: Why should you explain your approach before coding?**
> It lets the interviewer correct a misunderstanding or steer you before you spend 20 minutes on the wrong solution, and it shows structured thinking, which is scored independently of the code.

**Q: You are stuck. What do you do?**
> Say so and think out loud: restate the problem, go back to a small example, consider a brute-force solution, and name the specific part you are stuck on. That makes a useful hint possible.

**Q: Should you start with the brute-force solution?**
> State it and its complexity, briefly. It proves you can solve the problem and gives a baseline. Then improve, unless the interviewer asks you to just code brute force first.

**Q: How do you test in an interview without running code?**
> Trace a normal example line by line with concrete values, then edge cases (empty input, one element, duplicates, very large values), and fix bugs aloud as you find them.

**Q: What extra do interviewers expect from a 13-year engineer in a coding round?**
> Unprompted clarification of constraints, clean and well-structured code, edge cases and error handling, production concerns, clear trade-off discussion, and calm handling of hints. Raw speed matters less than judgment.
