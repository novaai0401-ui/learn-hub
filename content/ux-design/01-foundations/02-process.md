---
title: The design process
description: Design thinking, the Double Diamond, lean UX, and where engineering should enter.
minutes: 12
objectives:
  - Describe the Double Diamond and its diverge and converge phases
  - Compare design thinking with Lean UX
  - Say when engineering must join and what it contributes
---

## Explain it like I'm 10

Good design follows a process: first understand the problem, then try solutions, then test and improve. The Double Diamond is a well-known picture of this: two rounds of opening up ideas and then narrowing down. Engineers should join early, not just at the end.

It is like planning a class party. First, ask everyone what they would enjoy, lots of ideas. Then agree on the real goal, like "everyone gets to play". Then brainstorm activities and pick the best. Then try a small version and adjust.

Tiny example: the first diamond discovers users forget appointments, and defines the problem "people miss bookings". The second develops three ideas, and delivers the one that tested best: a reminder text. Rough paper sketches come first, polished screens later.

Words to know:
- Design thinking: a human-centred way of solving problems.
- Double Diamond: discover, define, develop, deliver.
- Diverge: open up to many options.
- Converge: narrow down to the best one.
- Lean UX: quick cycles of building, measuring and learning.
- Fidelity: how detailed or polished a design is, from sketch to final.
- Prototype: an early model used for testing.

## Double Diamond

The UK Design Council's model has two rounds of diverge then converge:

1. **Discover** (diverge): research the problem widely.
2. **Define** (converge): commit to one problem statement.
3. **Develop** (diverge): generate many solutions.
4. **Deliver** (converge): test, refine, ship.

The first diamond asks "are we solving the right problem", the second "are we solving it right".
Stanford d.school's design thinking covers similar ground as empathise, define, ideate, prototype, test.
**Lean UX** (Gothelf and Seiden) shortens the loop: write the assumption as a hypothesis, build the smallest
test, measure, repeat, with less deliverable documentation. None of these is linear in real work.

A useful problem framing is the **how-might-we** statement, and a useful hypothesis template is:

```text
We believe [change] for [users] will produce [outcome].
We will know we are right when [metric] moves by [amount] within [time].
```

## Fidelity

| Fidelity | Tool | Answers | Cost of change |
|---|---|---|---|
| Sketch | Paper | Is this the right idea | Minutes |
| Wireframe | Figma greyscale | Is the structure right | Hours |
| Prototype | Figma or code | Does the flow work | Days |
| Code behind a flag | Real product | Does it work with real data and latency | Weeks |

For a front-end lead the interesting row is the last. Figma cannot show real latency, real data length or
screen-reader behaviour, so a thin coded prototype answers what a mock cannot.

## Where engineering joins

Join in Define, not in handoff. Early engineers surface feasibility, existing components, data constraints
and cheap alternatives. **Design debt** builds up the same way as tech debt, and is paid through the same backlog.

```js run
// The cost of finding a problem rises with each stage. Illustrative hours, not a published figure.
const stages = [["sketch", 0.5], ["wireframe", 3], ["prototype", 16], ["built", 80], ["shipped", 240]];
for (const [stage, hours] of stages) console.log(stage.padEnd(10), "#".repeat(Math.ceil(Math.log2(hours + 1) * 3)), hours + "h");
```

## Exercise

```js exercise id=phase
// Label each activity with its Double Diamond phase and whether it diverges or converges.
const phases = [["Discover", "diverge"], ["Define", "converge"], ["Develop", "diverge"], ["Deliver", "converge"]];
function mode(phaseName) {
  // TODO return "diverge" or "converge"
  return "";
}
console.log(mode("Discover"), mode("Define"), mode("Deliver"));
```

```text expect id=phase
diverge converge converge
```

```js solution id=phase
const phases = [["Discover", "diverge"], ["Define", "converge"], ["Develop", "diverge"], ["Deliver", "converge"]];
function mode(phaseName) {
  return phases.find(([p]) => p === phaseName)[1];
}
console.log(mode("Discover"), mode("Define"), mode("Deliver"));
```

## Interview check

**Q: Explain the Double Diamond.**

> Two diverge-converge rounds: discover and define the right problem, then develop and deliver the right solution.

**Q: Lean UX versus classic UX?**

> Lean UX replaces heavy deliverables with hypotheses and short build-measure-learn loops, and shares understanding across the team rather than handing over documents.

**Q: When should engineers first see a design?**

> During problem definition. By handoff, feasibility surprises are expensive, and cheap alternatives have been lost.

**Q: When would you prototype in code rather than Figma?**

> When the risk is in latency, real data, complex interaction, or assistive technology, none of which a mock reveals.

**Q: What is design debt?**

> Accumulated inconsistency and unvalidated decisions: five button styles, patched flows. Track it in the backlog, and pay it down with the design system.

