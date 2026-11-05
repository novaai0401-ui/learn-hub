---
title: Definition of Done and Ready
description: The DoD as quality commitment, DoR as an optional practice, and strengthening Done.
minutes: 10
objectives:
  - Write a strong DoD
  - Explain why DoR is not in the Guide and its danger
---

## Explain it like I'm 10

The Definition of Done is the team's shared checklist for when any piece of work is truly finished, such as tested, reviewed and documented. The Definition of Ready is an optional checklist for when an item is clear enough to start. Done is part of Scrum; Ready is not.

Think of tidying your room. "Done" means bed made, toys away, floor clear, not just "I moved stuff around". "Ready" is like having bin bags before you start.

Tiny example: a feature works on one laptop but has no tests and was never reviewed. By the Definition of Done it is not done, so it is not part of the Increment.

Words to know:
- **Definition of Done (DoD)**: the quality standard every Increment must meet.
- **Definition of Ready (DoR)**: an optional team agreement about when items can be pulled in.
- **Increment**: work that meets the DoD.
- **Gate**: a strict rule that blocks progress; a too-strict DoR can become one.

## Done

The DoD is a formal description of the Increment's state when it meets the required quality. It creates transparency: everyone knows what Done means. A real example:

```text
Code reviewed, unit and integration tests pass in CI,
security scan clean, feature behind a flag, deployed to staging,
monitoring and alert added, user docs updated.
```

Mature teams expand it towards "deployed to production and watched".

## Ready

A Definition of Ready is a team working agreement: what an item needs before Planning, such as clear criteria and sized small. **It is not in the Scrum Guide.** The Guide only says items "deemed ready for selection" can be done within a Sprint. Danger: DoR becomes a gate, and the team reverts to handoffs ("not ready, send it back"). Use it as a checklist for conversation.

```js run
const undoneWork = ["perf test", "pen test"];
const dod = ["review", "tests", "deploy staging"];
console.log(`DoD items: ${dod.length}; undone work that hides risk: ${undoneWork.length}`);
```

## Exercise: DoD gaps

Print the DoD items missing from a story's completed list, comma separated.

```js exercise id=gap
const dod = ["review", "tests", "scan", "deploy"];
const done = ["tests", "review"];
console.log("");
```

```text expect id=gap
scan,deploy
```

```js solution id=gap
const dod = ["review", "tests", "scan", "deploy"];
const done = ["tests", "review"];
console.log(dod.filter(d => !done.includes(d)).join(","));
```

## Interview check

**Q: Who creates the DoD?**
> If the organisation has a standard, the team uses it as a minimum. Otherwise the Scrum Team creates one.

**Q: Is Definition of Ready in Scrum?**
> No. It is an optional complementary practice. The Guide only says items that can be Done within one Sprint are deemed ready for selection. Use a DoR as a conversation aid, not as a gate that creates handoffs.

**Q: What if the DoD cannot be met in a Sprint?**
> It exposes an impediment such as a slow environment. Fix or automate it; do not weaken the definition.

**Q: Can DoD change?**
> Yes, usually getting stricter. The Retrospective is a natural place, and existing work may need revisiting.

**Q: What is "undone work"?**
> Work needed for release but outside the DoD. It piles up risk, so a stronger DoD removes it.
