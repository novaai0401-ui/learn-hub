---
title: Feedback with SBI and handling under-performers
description: The Situation-Behavior-Impact model, timely and specific feedback, and a fair, documented path for an engineer who is under-performing.
minutes: 14
objectives:
  - Give feedback using Situation, Behavior, Impact (and Intent)
  - Diagnose under-performance before acting on it
  - Describe a fair performance-improvement path and your role as a lead
---

## Explain it like I'm 10

Feedback is telling someone how their actions affected things, so they can keep doing what works and change what does not. Sometimes a person keeps falling short, and a lead needs a fair, clear plan.

**Picture it:** "you are messy" is not helpful. "In art class today (situation), you left the paints open (behaviour), and they dried out so the next group could not paint (impact)" is clear and fair, and is about the action, not the person.

**Tiny example:** "In Tuesday's demo, you skipped the testing slide, and the client asked twice whether it was tested." Then you ask what happened and agree a next step. For an under-performer: name the gap early, agree clear goals with dates, check in weekly, write things down, and offer real help.

**Words to know:**
- **SBI**: Situation, Behaviour, Impact, a model for feedback.
- **Timely feedback**: given soon after the event.
- **Specific feedback**: about a concrete action, not a personality.
- **Under-performer**: someone consistently not meeting expectations.
- **Performance improvement plan**: a documented, time-boxed set of goals and support.
- **Documentation**: written notes that keep the process fair and clear.

## SBI

The Center for Creative Leadership's **Situation-Behavior-Impact** model keeps feedback specific and non-judgmental:

- **Situation:** when and where. "In Tuesday's design review..."
- **Behavior:** observable actions, not traits. "...you interrupted Mei three times while she presented the caching option..."
- **Impact:** the effect on you, the team or the work. "...she stopped presenting, and we lost the only analysis of the cache invalidation risk."

CCL's extended **SBII** adds **Intent**: ask about their intent ("what were you aiming for?"), because impact and intent often differ, and the conversation is about closing that gap.

**Not SBI:** "You're aggressive in meetings." (trait, no situation, no impact; invites defensiveness.)

Other rules: give it **soon** (days, not at review time), **privately** for critical feedback, and give **positive** feedback with the same specificity, so people know what to keep doing.

```js run
const TRAITS = /\b(lazy|aggressive|sloppy|careless|rude|always|never)\b/i;
function sbiCheck(fb) {
  const issues = [];
  if (!fb.situation) issues.push("no situation (when/where?)");
  if (!fb.behavior) issues.push("no behavior");
  else if (TRAITS.test(fb.behavior)) issues.push(`behavior uses a trait/absolute: "${fb.behavior.match(TRAITS)[0]}"`);
  if (!fb.impact) issues.push("no impact");
  return issues.length ? issues : ["good SBI"];
}
console.log(sbiCheck({ behavior: "you are always sloppy with PRs" }));
console.log(sbiCheck({ situation: "In yesterday's release", behavior: "you merged without the e2e run", impact: "checkout broke for 10 minutes" }));
```

## Under-performers

**Diagnose first.** Under-performance has causes:

| Cause | Looks like | Response |
|---|---|---|
| Unclear expectations | does work, but the wrong work | make expectations explicit, in writing |
| Skill gap | struggles with specific tasks | pairing, training, scoped tasks |
| Wrong fit | thrives in some work, not this | change of role or team |
| Personal circumstances | sudden drop | support, flexibility, HR resources |
| Motivation / engagement | disengaged, missed commitments | honest conversation about what they want |

**Then act, fairly and fast.**

1. Private conversation with specific SBI examples and the expected standard.
2. A written plan with clear, measurable expectations and a timeframe (often 30–60 days), with support you will provide.
3. Regular check-ins, documented.
4. Outcome: improvement (say so clearly) or escalation with the manager and HR to a formal process.

If you are an **IC lead** without reports, your role is to give direct feedback, document specific examples, and partner with the engineering manager, who owns the formal process. Say that in the interview: knowing the boundary of your role is a signal.

**The team is watching.** Tolerating sustained under-performance hurts the people who carry the load. Addressing it is part of being fair to them.

## Exercise: rewrite as SBI

Write `toSBI(fb)` that returns the sentence `"In <situation>, you <behavior>, which <impact>."`, or the string `"incomplete: <missing parts>"` (comma-separated in S, B, I order using the names `situation,behavior,impact`) if any part is missing or empty.

```js exercise id=to-sbi
function toSBI(fb) {
  // TODO
  return "";
}
console.log(toSBI({ situation: "Tuesday's design review", behavior: "interrupted Mei three times", impact: "meant we missed her cache analysis" }));
console.log(toSBI({ situation: "", behavior: "skipped tests", impact: "" }));
console.log(toSBI({}));
```

```text expect id=to-sbi
In Tuesday's design review, you interrupted Mei three times, which meant we missed her cache analysis.
incomplete: situation,impact
incomplete: situation,behavior,impact
```

```js solution id=to-sbi
function toSBI(fb) {
  const missing = ["situation", "behavior", "impact"].filter(k => !fb[k]);
  if (missing.length) return `incomplete: ${missing.join(",")}`;
  return `In ${fb.situation}, you ${fb.behavior}, which ${fb.impact}.`;
}
console.log(toSBI({ situation: "Tuesday's design review", behavior: "interrupted Mei three times", impact: "meant we missed her cache analysis" }));
console.log(toSBI({ situation: "", behavior: "skipped tests", impact: "" }));
console.log(toSBI({}));
```

## Interview check

**Q: How do you give difficult feedback?**
> Privately, soon after the event, using Situation-Behavior-Impact with observable behavior rather than traits, then asking about their intent and agreeing what to do differently. Follow up and acknowledge improvement.

**Q: Tell me about an under-performer you dealt with. What must the answer show?**
> That you diagnosed the cause, set clear written expectations, offered real support, documented progress, acted within the timeframe, and handled the outcome (improvement or exit) humanely while protecting the team.

**Q: As an IC lead, can you put someone on a performance plan?**
> Usually not; the people manager owns formal processes. The lead gives direct feedback, provides specific examples, supports improvement, and partners with the manager.

**Q: Why not wait for the performance review to raise issues?**
> Feedback loses impact with delay, the person loses time to improve, and surprises in a review destroy trust. Nothing in a review should be news.

**Q: How do you give positive feedback well?**
> With the same specificity as critical feedback: what exactly they did and its impact, so they know what to repeat. "Your RFC's non-goals section cut the review to one round" beats "great job".
