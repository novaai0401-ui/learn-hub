---
title: Grill-me mock round
description: A mock interview with chained follow-ups and a design scenario.
minutes: 15
objectives:
  - Hold a line under successive follow-ups
  - Design an agile adoption
---

## Explain it like I'm 10

This is a mock interview with deep follow-up chains on topics like the Definition of Done and self-management, plus a big design question: how to bring agile to a 200-person bank. It trains you to stay calm and clear as questions get harder.

Think of a sports coach throwing harder balls each round. Practice under pressure makes the real match feel easier.

Tiny example: "How would you start agile at a bank?" A good start: "Find a sponsor, pilot with 2 or 3 value-stream teams, build compliance into the Definition of Done through automation, measure flow and outcomes, then expand."

Words to know:
- **Follow-up chain**: question after question digging deeper.
- **Self-management**: the team deciding how to do its work.
- **Pilot**: a small first trial before rolling out widely.
- **Compliance**: rules a regulated company, like a bank, must follow.
- **Readiness**: how prepared an organisation is for change.

## The chain

Answer aloud, then read.

1. *What is a Sprint?* A container up to a month.
2. *Why one month?* It limits risk and forces inspection.
3. *What if we need six weeks for one feature?* Slice it; the Sprint must still yield a usable Increment.
4. *It truly cannot be sliced.* Then deliver learning slices: a mock path, a flagged integration. If truly impossible, question Scrum's fit.
5. *Would you drop Scrum?* Yes, if the problem is not complex or flow fits better. Scrum is a means.

## Chain two: the Definition of Done

1. *What is the DoD?* The formal quality description of the Increment.
2. *What if it is Sprint end and the feature is not Done?* It is not presented or released, and it returns to the Product Backlog.
3. *The VP needs it released today.* Say what is missing and the risk. The PO can decide about releasing only Done work, so either finish it or raise the true cost openly.
4. *He overrules you.* I do not hide it: I record the risk, make the state transparent, and take the DoD gap to the Retrospective and to him later.
5. *Would you resign over it?* No. One decision is data about the system; a repeating pattern is what I would escalate.

## Chain three: self-management

1. *What is self-management?* The team decides who does what, when and how.
2. *A team decides not to test. Is that allowed?* Not if the DoD requires it. Self-management works inside Scrum's boundaries.
3. *Who fires a bad performer?* Not the SM. The team raises it, the line manager handles the employment side.
4. *Then who holds the team accountable?* Developers hold each other accountable, and the whole Scrum Team is accountable for a valuable Increment.

## Design: adopt agile at a 200-person bank

Interviewers want a structure: goal, constraints, sequence, risks, measures. Start with why, a sponsor and a pilot of 2 or 3 value-stream teams. Clarify constraints (audit, change boards). Train leaders. Move compliance into the DoD through automation. Measure flow and outcomes. Scale only on evidence, addressing dependencies first, perhaps Nexus or a light SAFe. Risks: middle-management fear, so redefine their role early.

```js run
const plan = ["sponsor", "pilot", "train leaders", "automate compliance", "measure", "scale"];
plan.forEach((p, i) => console.log(`${i + 1}. ${p}`));
```

## Exercise: readiness

Print "go" if every readiness item is true, else the first false key.

```js exercise id=ready
const r = { sponsor: true, po: false, ci: true };
console.log("");
```

```text expect id=ready
po
```

```js solution id=ready
const r = { sponsor: true, po: false, ci: true };
console.log(Object.keys(r).find(k => !r[k]) ?? "go");
```

## Interview check

**Q: When is Scrum the wrong choice?**
> On simple repetitive work, or highly interrupt-driven work where Kanban fits better. Scrum is built for complex product work, and forcing Sprints on a support queue just produces cancelled goals.

**Q: How would you change a culture that blames?**
> Run blameless incident reviews, get leaders to model admitting error, and publicly thank people who raise risks. Culture follows repeated behaviour, so I would target what leaders do first.

**Q: Why do agile transformations fail?**
> They roll out rituals without leadership change, while funding, architecture and incentives stay the same. Teams then run Sprints inside a yearly plan, and the benefits never arrive.

**Q: What do you do on day one in a failing programme?**
> Listen and read the data, then find one visible win and the one constraint that matters most. I resist reorganising until I understand why it is failing.

**Q: What is the hardest part of the job?**
> Influencing without authority while leaving ownership with the team. It is often quicker to solve the problem yourself, and that is the habit you must resist.
