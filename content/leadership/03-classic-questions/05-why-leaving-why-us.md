---
title: Why are you leaving, why this company, and tell me about yourself
description: The motivation questions that open and close most loops, answered as "toward" stories with a clear arc and evidence you researched the company.
minutes: 11
objectives:
  - Answer "why leaving" as moving toward something, never trashing a past employer
  - Build a specific "why us" by matching your goals to researched company facts
  - Deliver a 90-second "tell me about yourself" with a clear arc
---

## Explain it like I'm 10

Most interviews begin with "tell me about yourself" and include "why are you leaving?" and "why us?". These check your story, your motivation, and whether you have done your homework.

**Picture it:** moving to a new school. If you say "my old school was awful", people worry you will complain about this one too. If you say "I want a school with a strong science club, and yours won the regional prize", they see you are moving towards something and chose them on purpose.

**Tiny example:** "tell me about yourself" in about 90 seconds: who you are now, two highlights, what you want next, and why this role fits that.

**Words to know:**
- **Toward story**: explaining a move by what you want next.
- **Away story**: explaining a move by what you dislike; best avoided.
- **Arc**: the thread that connects your past roles to this one.
- **Elevator pitch**: a short, rehearsed summary of you.
- **Research evidence**: specific facts about the company that show genuine interest, like a product, a blog post or a recent launch.

## Tell me about yourself

A 60–90 second **arc**, not a CV recital:

1. **Now:** current role and scope in one sentence ("Lead front-end engineer for checkout at X, four engineers, three micro-frontends on Next.js").
2. **Throughline:** the theme of your career ("I've moved from building UIs to building the platforms other teams build UIs on").
3. **Two proof points:** your strongest, quantified outcomes.
4. **Why here:** a bridge to this role.

## Why are you leaving?

Frame it as **toward**, not **away**. Interviewers listen for whether you will bring baggage or leave them after a year for the same reason.

| Away (avoid) | Toward (use) |
|---|---|
| "My manager is terrible." | "I want to work closer to platform architecture than my current role allows." |
| "No promotions there." | "I've grown into a lead role informally and I'm looking for one with that scope explicitly." |
| "The codebase is legacy junk." | "I've led the modernisation as far as it goes there; I want to build on a modern stack at larger scale." |
| "They're laying people off." | Honest and short: "My team was affected by a restructuring; it's given me the chance to choose what's next deliberately." |

If you were let go, say so briefly and neutrally, then move to what you learned and what you want. Never lie: references and background checks exist.

## Why this company?

Generic praise ("great culture, innovative") scores nothing. Specific **matches** between what you want and verifiable facts about them score well:

> "You're moving from a monolith to micro-frontends on OpenShift with Tekton pipelines; I led exactly that move at X and want to do it at your scale. Your engineering blog post on incremental static regeneration for the catalog was the reason I applied."

## A "why us" builder

```js run
const me = { wants: ["micro-frontends", "platform scope", "mentoring", "ssr"] };
const company = {
  name: "Acme",
  facts: [
    { topic: "micro-frontends", fact: "migrating 20 apps to Module Federation" },
    { topic: "ssr", fact: "blog post on Next.js ISR for the catalog" },
    { topic: "ml", fact: "new recommendations team" },
  ],
};
const matches = me.wants.map(w => company.facts.find(f => f.topic === w)).filter(Boolean);
console.log(`${matches.length} specific reasons for ${company.name}:`);
for (const m of matches) console.log(`- ${m.fact} (${m.topic})`);
```

If you find fewer than two matches, you have not researched enough, or the role is not a fit.

## Exercise: toward or away

Write `classify(answer)` that returns `"away"` if the answer contains any of `terrible`, `hate`, `toxic`, `junk`, `incompetent`, `bad manager` (case-insensitive), otherwise `"toward"` if it contains `want`, `looking for`, `grow` or `excited` (case-insensitive), otherwise `"vague"`.

```js exercise id=toward-away
function classify(answer) {
  // TODO
  return "vague";
}
console.log(classify("I want a role with explicit platform scope."));
console.log(classify("Honestly the codebase is junk and I want out."));
console.log(classify("It's time for a change."));
console.log(classify("I'm looking for a team where I can grow other leads."));
```

```text expect id=toward-away
toward
away
vague
toward
```

```js solution id=toward-away
function classify(answer) {
  if (/terrible|hate|toxic|junk|incompetent|bad manager/i.test(answer)) return "away";
  if (/want|looking for|grow|excited/i.test(answer)) return "toward";
  return "vague";
}
console.log(classify("I want a role with explicit platform scope."));
console.log(classify("Honestly the codebase is junk and I want out."));
console.log(classify("It's time for a change."));
console.log(classify("I'm looking for a team where I can grow other leads."));
```

## Interview check

**Q: Why is "why are you leaving" risky?**
> Negative answers suggest you will bring conflict or leave again for the same reason. Answer with what you are moving toward, keeping any negative fact brief and neutral.

**Q: How do you answer if you were laid off?**
> Briefly and factually ("my role was part of a restructuring affecting N people"), without bitterness, then pivot to what you want next. Layoffs are common and not a red flag; evasiveness is.

**Q: What makes a "why us" answer strong?**
> Specific, verifiable reasons that connect your experience and goals to the company's real situation: their tech stack, a migration, a blog post, a product problem. It should be impossible to say the same sentence to another company.

**Q: How long should "tell me about yourself" take?**
> About 60–90 seconds: current role, career throughline, two quantified proof points, and why this role is the logical next step.

**Q: The interviewer asks "where do you see yourself in five years?" How do you answer as a lead?**
> Describe the scope and kind of impact you want (for example a staff or principal track, or engineering management), tie it to growth the company can offer, and show you are committed to doing the current role well first.
