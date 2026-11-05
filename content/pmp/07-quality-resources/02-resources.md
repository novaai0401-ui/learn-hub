---
title: Resources and team development
description: Roles, the RACI matrix, Tuckman, motivation theories, team charters and distributed, diverse teams.
minutes: 14
objectives:
  - Build a valid RACI row
  - Apply Tuckman and motivation theories
  - Detect over-allocation
---

## Explain it like I'm 10

Resource management covers people and physical things like equipment. It includes planning who does what, building a strong team, motivating people, and handling team growth over time.

Think of a school sports team. Decide positions, practise together, encourage players, and notice that the team will be awkward at first and work better later.

Tiny example: in a RACI chart, each task should have exactly 1 person accountable. If "Test login" has 2 people marked accountable, that is a problem to fix.

Words to know:
- **RACI**: responsible, accountable, consulted, informed.
- **Resource calendar**: when people or equipment are available.
- **Tuckman's model**: forming, storming, norming, performing, adjourning.
- **Maslow and Herzberg**: motivation theories about needs and job factors.
- **Team charter**: the team's agreed rules and values.

Where the picture stops working: teams do not always move through Tuckman's stages in order; a change can send them back to storming.

## Planning people and physical resources

The **resource management plan** covers how you acquire, develop and release resources. The **RAM** maps work to people; **RACI** is the common form: Responsible does it, Accountable answers for it, Consulted gives input, Informed is told. One **A** per activity, always at least one R. A **resource histogram** shows load over time. Physical resources need care too: lead times, storage, and just-in-time deliveries.

**Team charter:** values, ground rules, decision rules, and working agreements. It is written by the team, and that gives it force. Ground-rule breaches are first handled by the team, then privately by the leader. The outline names managing and rectifying violations.

## Development

**Tuckman:** forming (polite), storming (conflict), norming (agreement), performing (autonomy), adjourning (closure). A new member or a big change sends a team back to an earlier stage. The leader's style moves accordingly: direct, coach, support, delegate.

## Motivation

| Theory | Core idea | Use it to |
|---|---|---|
| Maslow | Needs ladder | See what is unmet |
| Herzberg | Hygiene factors prevent dissatisfaction; motivators (achievement, growth) drive effort | Fix pay and conditions first, but do not expect them to inspire |
| McGregor | Theory X assumes people avoid work, Theory Y assumes they seek responsibility | Check your assumptions |
| McClelland | Needs for achievement, power and affiliation | Match work to the person |
| Vroom expectancy | Effort leads to performance leads to a valued reward | Repair the broken link |

## Teams as they are

- **Colocated** teams get osmotic communication. **Virtual** teams need overlap hours, written decisions, and deliberate trust building.
- **Varied experience, skills and perspectives** are named in the outline: invite quieter voices, use accessible tools, and watch for bias in assignments.
- **Agile teams** are cross-functional and self-managing; T-shaped people widen flow. Protect stable teams, since velocity is a team property.
- **Psychological safety:** people can speak up without fear of punishment. Without it, no risk is raised early.
- **Recognition:** frequent, specific, and matched to culture. Some people dislike public praise.
- **Release planning:** releasing people well protects your reputation for the next project.

```js run
const load = [4, 6, 8, 3], cap = 5;
console.log(load.map((l, d) => l > cap ? `day ${d + 1} over by ${l - cap}` : null).filter(Boolean).join("; "));
```

## Exercise: RACI validator

```js exercise id=raci
const rows = { Design: "RAC", Build: "RRC", Test: "AAR", Deploy: "ACI" };
// TODO print problems for each row: "no A", "many A", "no R"; or "ok"
```
```text expect id=raci
Design ok
Build no A
Test many A
Deploy no R
```
```js solution id=raci
const rows = { Design: "RAC", Build: "RRC", Test: "AAR", Deploy: "ACI" };
for (const [k, v] of Object.entries(rows)) {
  const a = [...v].filter(c => c === "A").length, r = v.includes("R");
  console.log(`${k} ${a === 0 ? "no A" : a > 1 ? "many A" : r ? "ok" : "no R"}`);
}
```

## Exercise: Tuckman after a change

```js exercise id=tuck
function stage(s) {
  // new team -> forming; open conflict -> storming; agreed norms -> norming;
  // autonomous high results -> performing; project ending -> adjourning
  return "";
}
["new", "conflict", "norms", "autonomy", "ending"].forEach(k => console.log(stage(k)));
```
```text expect id=tuck
forming
storming
norming
performing
adjourning
```
```js solution id=tuck
function stage(s) {
  return { new: "forming", conflict: "storming", norms: "norming", autonomy: "performing", ending: "adjourning" }[s];
}
["new", "conflict", "norms", "autonomy", "ending"].forEach(k => console.log(stage(k)));
```

## Interview check

**Q: A pay rise did not lift morale. Why?**
> Pay is a hygiene factor. It reduces dissatisfaction but does not create lasting motivation. Look at autonomy and growth.

**Q: An engineer breaks a ground rule repeatedly. What do you do?**
> Refer to the agreed charter, give the team a chance, then talk privately. Understand before correcting. Formal steps come last.

**Q: Why exactly one A?**
> Shared accountability is no accountability. Many can do the work, but one person answers.

**Q: A high performer is toxic. Keep them?**
> Address it directly with specific behaviour. Team throughput and safety outweigh one person's output.

**Q: Two teams want one specialist. How do you decide?**
> Compare effects on objectives, use levelling or a shared calendar, and escalate to the functional manager with data only if needed.
