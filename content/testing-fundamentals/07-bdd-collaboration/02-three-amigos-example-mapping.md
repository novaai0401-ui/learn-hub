---
title: Three Amigos and example mapping
description: Who attends, what cards mean, reading the map and running the session.
minutes: 11
objectives:
  - Run a Three Amigos session
  - Facilitate example mapping
  - Read the signals of a map
---

## Explain it like I'm 10

Three Amigos is a short meeting of three viewpoints, usually business, development and testing, to talk through a feature before building it. Example mapping is a way to run that meeting with coloured cards for the story, its rules, examples of each rule, and open questions.

It is like three friends planning a trip: one knows what everyone wants, one knows how to get there, one is good at spotting what could go wrong. They write ideas on coloured sticky notes so they can see what is clear and what is still unknown.

Tiny example: yellow card, the story "apply a coupon". Blue cards, two rules: "one coupon per order" and "expired coupons fail". Green cards, examples under each rule. One red card: "what about coupons on sale items?" Lots of red cards means not ready yet.

Words to know:
- Three Amigos: business, development and testing viewpoints meeting together.
- Example mapping: a card method for exploring a story.
- Story: a small piece of work described from the user's view, on a yellow card.
- Rule: a business rule, on a blue card.
- Example: a concrete case for a rule, on a green card.
- Question: something nobody can answer yet, on a red card.

## Three Amigos

George Dinwiddie's name for a short pre-development conversation among **business** (what problem), **development** (how, and what is feasible) and **testing** (what could go wrong). It is three *perspectives*, not exactly three people. Hold it per story, just before it enters a sprint.

## Example mapping

Matt Wynne's technique uses four card colours:

| Card | Meaning |
|---|---|
| Yellow | The story |
| Blue | A rule (acceptance criterion) |
| Green | An example of a rule |
| Red | A question nobody present can answer |

A well-understood story should take about 25 minutes, ending in a thumb vote on readiness.

Reading the table:

- Many red: still much to learn.
- Many blue: story is big; slice it.
- A blue with many greens: rule too complex; split it.
- Not done in 25 minutes: too big, too uncertain, or the team is new to it.

Example: "Withdraw cash". Rule: cannot exceed balance. Green: balance 100, withdraw 150, rejected. Red: what of overdraft accounts? Examples at this stage are terse, in the "Friends episode" style ("The one where the card expired"), not Gherkin.

```typescript run
type Rule = { rule: string; examples: string[] };
const map = { story: "Withdraw cash", rules: [
  { rule: "Cannot exceed balance", examples: ["overdrawn", "exact", "under"] },
  { rule: "Daily limit", examples: ["a", "b", "c", "d", "e", "f"] },
] as Rule[], questions: ["Overdraft accounts?"] };
if (map.questions.length) console.log(`${map.questions.length} open question(s): not ready`);
for (const r of map.rules) if (r.examples.length > 4) console.log(`Split rule: ${r.rule}`);
console.log(`${map.rules.length} rules, keep story`);
```

## Exercise: readiness verdict

Print `not ready` if any red; `slice` if more than 4 rules; `split rule` if any rule has more than 5 examples; else `ready`.

```typescript exercise id=ready
type M = { red: number; rules: number[] };
function verdict(m: M): string {
  return "ready"; // TODO
}
for (const m of [{ red: 2, rules: [1] }, { red: 0, rules: [1, 1, 1, 1, 1] }, { red: 0, rules: [7] }, { red: 0, rules: [2, 3] }])
  console.log(verdict(m));
```

```text expect id=ready
not ready
slice
split rule
ready
```

```typescript solution id=ready
type M = { red: number; rules: number[] };
function verdict(m: M): string {
  if (m.red > 0) return "not ready";
  if (m.rules.length > 4) return "slice";
  if (m.rules.some((n) => n > 5)) return "split rule";
  return "ready";
}
for (const m of [{ red: 2, rules: [1] }, { red: 0, rules: [1, 1, 1, 1, 1] }, { red: 0, rules: [7] }, { red: 0, rules: [2, 3] }])
  console.log(verdict(m));
```

## Interview check

**Q: Who are the Three Amigos?**
> Business, development and testing perspectives discussing a story before work begins.

**Q: What are the four cards?**
> Yellow story, blue rules, green examples, red questions.

**Q: Many reds mean what?**
> Not ready. Someone must find answers first, so the session saved wasted work.

**Q: Why not write Gherkin in the session?**
> It slows the discussion to syntax. Capture rough examples, formulate afterwards.

**Q: How long should it take?**
> About 25 minutes for a well-understood story. An overrun is itself a signal.
