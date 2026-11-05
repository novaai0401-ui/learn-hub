---
title: Retrospective formats
description: Start-Stop-Continue, 4Ls, Sailboat, Mad-Sad-Glad, Timeline, and how to choose.
minutes: 9
objectives:
  - Pick a format for a situation
  - Combat retro fatigue
---

## Explain it like I'm 10

A retrospective format is a structured activity that helps a team share thoughts. Changing formats keeps retrospectives fresh and helps uncover different kinds of problems.

Think of a class discussion. Sometimes everyone writes on sticky notes; sometimes you draw a sailboat with the wind pushing you forward and anchors holding you back. Different games bring out different ideas.

Tiny example: 12 sticky notes go up. The team groups them into 3 themes, "testing", "meetings" and "tools", and votes on which theme to tackle.

Words to know:
- **Start, stop, continue**: what to begin, quit and keep doing.
- **Sailboat**: drawing wind (helps), anchors (slows), rocks (risks).
- **4Ls**: liked, learned, lacked, longed for.
- **Affinity grouping**: clustering similar notes into themes.
- **Timeline**: plotting events and feelings over the Sprint.

## Formats

| Format | Use for |
|---|---|
| Start, Stop, Continue | Fast, new teams |
| Mad, Sad, Glad | Emotional tension |
| 4Ls: Liked, Learned, Lacked, Longed for | Project end |
| Sailboat: wind, anchors, rocks, island | Looking at goals and risks |
| Timeline | Long or eventful Sprint |
| Five whys | One recurring problem |
| Lean Coffee | Self-set agenda |
| Futurespectives | Vision and pre-mortem |
| Data-led retro | Bring cycle time charts |

Vary to fight fatigue, and keep the same check on past actions. For silence, use silent writing and anonymous tools.

```js run
const need = { tension: "Mad Sad Glad", newTeam: "Start Stop Continue", goals: "Sailboat" };
for (const k in need) console.log(`${k}: ${need[k]}`);
```

## Exercise: group by theme

Count the sticky notes per theme and print sorted theme=count.

```js exercise id=stick
const n = ["ci", "meetings", "ci", "ci", "meetings", "pr"];
console.log("");
```

```text expect id=stick
ci=3 meetings=2 pr=1
```

```js solution id=stick
const n = ["ci", "meetings", "ci", "ci", "meetings", "pr"];
const c = {};
for (const x of n) c[x] = (c[x] || 0) + 1;
console.log(Object.keys(c).sort().map(k => `${k}=${c[k]}`).join(" "));
```

## Interview check

**Q: Pick a format for a demoralised team.**
> Mad Sad Glad with anonymous notes, then focus on what they control. I would acknowledge the mood first and not force positivity, and finish with one small change they can complete soon, to rebuild a sense of control.

**Q: How do you stop repetition?**
> Rotate formats and facilitators, and start with last retro's action. Repeated complaints usually mean no change happened, so ask what is blocking the action, and escalate items the team cannot solve.

**Q: What is a Sailboat retro?**
> A metaphor: wind helps, anchors slow, rocks are risks, the island is the goal.

**Q: How do you run a retro remotely?**
> Shared board, silent writing, cameras on if agreed, and timeboxed breakouts.

**Q: Should the SM always facilitate?**
> No. Rotate, and let the SM participate as a team member. Rotating builds skill in the team and avoids the SM being neutral on a topic they have a stake in. The SM still helps the team keep the event useful.
