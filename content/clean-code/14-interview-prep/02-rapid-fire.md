---
title: Rapid-fire drill
description: Thirty short prompts. Say the answer aloud in one breath.
minutes: 10
objectives:
  - Recall definitions quickly
---

## Explain it like I'm 10

Rapid fire is a drill of many short questions answered in a sentence or two. It trains you to recall key ideas quickly and crisply, because real interviews often move fast across many topics.

Think of times-tables practice. You do not work out 7 times 8 every time; you just know it's 56. Rapid fire makes core definitions that quick.

Tiny example: "What is a seam?" Answer: "A place to change behaviour without editing there." Done in five seconds, the target for each card, then the next one.

Words to know:
- **Recall**: pulling an answer from memory without looking.
- **Crisp answer**: short, correct, and to the point.
- **Scorer**: the exercise tool that counts answers matching the key, ignoring capital letters and extra spaces.
- **Spaced practice**: repeating drills over days so they stick.

Cover the answers. Target five seconds each.

| Prompt | Answer |
|---|---|
| Essential complexity | from the problem |
| CQS | query or command, not both |
| LBYL | check first |
| EAFP | try, then handle |
| Seam | change behaviour without editing there |
| Sprout | new function called from old code |
| Golden master | recorded output compared on later runs |
| Equivalent mutant | mutant that behaves the same |
| Fake | light working implementation |
| Hyrum's law | observable behaviour gets depended on |
| Rule of three | abstract on the third |
| Parse, don't validate | return a stronger type |
| Expression problem | types versus operations trade-off |
| Shotgun surgery | one change, many files |
| Divergent change | one file, many reasons |
| Feature envy | loves another's data |
| Refused bequest | subclass rejects parent |
| Split phase | stages with data between |
| Parallel change | expand, migrate, contract |
| Strangler fig | replace gradually behind a router |
| Deep module | small interface, lots hidden |
| Goodhart | target ruins measure |
| Composition root | where wiring happens |
| Dependency rule | point inward |
| `never` | exhaustiveness |
| Shallow freeze | nested stays mutable |
| Floating promise | nobody awaits it |
| Structured concurrency | children scoped to parent |
| Clean as You Code | gate new code |
| Characterization | pin what it does |

```typescript run
const deck = ["CQS", "Seam", "Goodhart", "Sprout"];
// Deterministic shuffle by a fixed rotation; change k to vary the drill
const k = 2;
console.log(deck.map((_, i) => deck[(i + k) % deck.length]).join(" -> "));
```

## Exercise: scorer

Count how many answers match, ignoring case and outer whitespace.

```typescript exercise id=score
const key = ["pin", "seam"], given = [" PIN ", "sprout"];
function score(a: string[], b: string[]): number { return 0; } // TODO
console.log(score(key, given));
```

```text expect id=score
1
```

```typescript solution id=score
const key = ["pin", "seam"], given = [" PIN ", "sprout"];
function score(a: string[], b: string[]): number {
  return a.filter((answer, i) => answer.toLowerCase() === b[i].trim().toLowerCase()).length;
}
console.log(score(key, given));
```

## Interview check

**Q: Define Hyrum's law.**
> Enough users means every observable behaviour is relied upon.

**Q: Golden master?**
> Recorded outputs for many inputs, diffed after change.

**Q: Fake versus mock?**
> A fake works; a mock verifies calls.

**Q: `Object.freeze` depth?**
> Shallow.

**Q: Deep module?**
> Much hidden behind a small interface.
