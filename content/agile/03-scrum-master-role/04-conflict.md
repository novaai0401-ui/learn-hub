---
title: Conflict
description: Task versus relationship conflict, Lencioni, Thomas-Kilmann, and Leas's levels.
minutes: 12
objectives:
  - Distinguish healthy from toxic conflict
  - Pick a conflict mode
  - Mediate with a repeatable script
---

## Explain it like I'm 10

Conflict is disagreement between people. In a team it is normal and can be healthy, because it shows people care and see things differently. The Scrum Master helps keep conflict about ideas, not people, and picks the right way to handle each one.

Think of two friends arguing about which game to play. That is fine and can lead to a better game. It becomes a problem when it turns into name-calling.

Tiny example: two developers disagree on a design. Collaborating, finding an answer both like, suits a big choice. For a tiny choice, one simply giving way (accommodating) is quicker.

Words to know:
- **Conflict mode**: a style of handling conflict, from the Thomas-Kilmann model.
- **Collaborating**: working for a solution everyone is happy with.
- **Compromising**: each side gives up a bit.
- **Avoiding, accommodating, competing**: stepping away, giving in, or pushing your way.
- **Levels of conflict**: Speed Leas' scale from a simple problem to solve up to open hostility.

## Conflict is data

Task conflict is healthy when safe; relationship conflict is corrosive. Lencioni's five dysfunctions: absence of trust, fear of conflict, lack of commitment, avoidance of accountability, inattention to results. Silence is usually fear, not harmony. Edmondson's **psychological safety** is the belief that speaking up will not be punished; Google's Project Aristotle found it the top factor in team effectiveness.

**Leas's levels**: 1 problem to solve, 2 disagreement, 3 contest, 4 crusade, 5 world war. Coach at 1 to 2, facilitate at 3, bring in HR or a manager at 4 to 5.

**Thomas-Kilmann modes**: competing, collaborating, compromising, avoiding, accommodating. They sit on two axes, assertiveness and cooperativeness; compromising is the middle. None is always right. The exercise below simplifies the axes to issue importance and relationship importance.

**Mediation**: talk privately first. Jointly, each states facts and impact without interruption, restates the other, names shared interests, agrees one behavioural change, and checks back later. Nonviolent communication: observation, feeling, need, request.

```js run
function respond(level) {
  if (level <= 2) return "coach them to resolve it";
  if (level === 3) return "facilitate structured session";
  return "escalate to manager or HR";
}
for (const l of [1, 3, 5]) console.log(l, respond(l));
```

## Exercise: mode picker

`mode(importance, relationship)`: high+high collaborating; high+low competing; low+high accommodating; low+low avoiding.

```js exercise id=mode
function mode(i, r) { return "?"; }
console.log(mode("high","high"), mode("high","low"), mode("low","high"), mode("low","low"));
```

```text expect id=mode
collaborating competing accommodating avoiding
```

```js solution id=mode
function mode(i, r) {
  if (i === "high") return r === "high" ? "collaborating" : "competing";
  return r === "high" ? "accommodating" : "avoiding";
}
console.log(mode("high","high"), mode("high","low"), mode("low","high"), mode("low","low"));
```

## Interview check

**Q: Two senior developers fight in every refinement. What do you do?**
> Meet each alone, then facilitate with facts and shared goals and agree working rules. If it becomes personal, involve their manager.

**Q: Is all conflict bad?**
> No. Task conflict improves decisions. Avoiding it creates false harmony and weak commitment, as Lencioni describes. Personal conflict is what damages teams, so I keep the argument on the problem.

**Q: What is psychological safety?**
> A shared belief it is safe to take interpersonal risks, which enables transparency.

**Q: How do you build it?**
> Model fallibility, thank bad-news bearers, run blameless reviews. Also separate learning from performance reviews, and react well the first time someone brings bad news; the team is watching that moment.

**Q: A chronic underperformer: is that the SM's job?**
> The team first holds itself accountable. I coach and involve the line manager; I do not do performance reviews.
