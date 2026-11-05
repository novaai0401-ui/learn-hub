---
title: Conflict and negotiation
description: The five resolution modes, when each applies, and negotiation basics.
minutes: 10
objectives:
  - Use the five conflict modes
  - Sequence conflict handling
  - Apply BATNA
---

## Explain it like I'm 10

Conflict is disagreement between people. Handled well, it improves ideas. There are five common ways to handle it, and the best one depends on the situation. Negotiation is reaching agreement between parties with different needs.

Think of two friends wanting different films. They could find one both love (collaborate), each give a bit (compromise), let one choose (accommodate), insist (force), or skip films (withdraw).

Tiny example: two experts disagree on a key design that affects the whole project. Collaborating, problem-solving together, is usually best. For a small timing clash, compromising is quicker.

Words to know:
- **Collaborate / problem solve**: find a win-win solution.
- **Compromise / reconcile**: each side gives something up.
- **Smooth / accommodate**: emphasise agreement, give ground.
- **Force / direct**: one side wins, often under urgency.
- **Withdraw / avoid**: postpone or step away.
- **BATNA**: best alternative to a negotiated agreement.

## Modes

| Mode | Result | When |
|---|---|---|
| Collaborate / problem-solve | Win-win | Time available, important |
| Compromise | Both give | Equal power, temporary |
| Accommodate / smooth | Yield | Preserve harmony, low stakes |
| Force / direct | Win-lose | Safety, emergency |
| Withdraw / avoid | Postpone | Cooling off, trivial |

Conflict is normal and can be healthy. Sources: schedules, priorities, resources, more than personality. Handle privately and directly, team first; escalate only after trying. **Negotiation:** interests rather than positions, **BATNA**, and aim for a lasting agreement.

```js run
const pick = s => s.safety ? "force" : s.important && s.time ? "collaborate" : s.time ? "compromise" : "withdraw";
console.log(pick({ important: true, time: true }));
```

## Exercise: choose the mode

```js exercise id=mode
function mode(s) {
  // safety -> "force"; trivial -> "withdraw"; preserveRelation -> "accommodate"
  // important && time -> "collaborate"; else "compromise"
  return "";
}
[{ safety: true }, { trivial: true }, { important: true, time: true }, { preserveRelation: true }, { important: true }].forEach(s => console.log(mode(s)));
```
```text expect id=mode
force
withdraw
collaborate
accommodate
compromise
```
```js solution id=mode
function mode(s) {
  if (s.safety) return "force";
  if (s.trivial) return "withdraw";
  if (s.preserveRelation) return "accommodate";
  if (s.important && s.time) return "collaborate";
  return "compromise";
}
[{ safety: true }, { trivial: true }, { important: true, time: true }, { preserveRelation: true }, { important: true }].forEach(s => console.log(mode(s)));
```

## Going deeper: conflict process

Identify the source (priorities, schedule, resources, technical opinion, personality). Analyse the context: stakes, time, relationship, power. Agree a strategy and put it in writing where it matters. Share how the team handles conflict in the charter, before you need it. **Stakeholder conflict** works like this too, with facts about objectives. In negotiation: separate people from the problem, focus on interests, generate options, use objective criteria. Know your BATNA and try to read theirs, and look for trades of low-cost items. Negotiating with a functional manager is often a resource question: make the impact concrete.

## Interview check

**Q: Two engineers argue about architecture. First?**
> Let them try to resolve it, then facilitate with data and goals.

**Q: Is compromise win-win?**
> No, it is lose-lose in part: both give something up.

**Q: Best mode usually?**
> Collaborate, when time and stakes allow.

**Q: When is forcing right?**
> Safety, legal or urgent situations.

**Q: What is a BATNA?**
> The best alternative if talks fail. It sets your walk-away point.
