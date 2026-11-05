---
title: Stakeholder engagement
description: Identifying stakeholders, power-interest analysis, the engagement matrix, and aligning expectations.
minutes: 12
objectives:
  - Build a stakeholder register
  - Classify with a power-interest grid
  - Find engagement gaps
---

## Explain it like I'm 10

A stakeholder is anyone who affects or is affected by the project. Stakeholder management means finding them early, understanding their interest and influence, and working to engage them well throughout.

Think of planning a school disco. Students, teachers, parents, the caretaker and the neighbours all care in different ways. Forgetting the caretaker means the hall is locked.

Tiny example: a stakeholder is "resistant" today but needs to be "supportive". That gap tells you to meet with them, understand their worries, and involve them.

Words to know:
- **Stakeholder**: anyone involved or affected.
- **Stakeholder register**: a list of stakeholders and details about them.
- **Power-interest grid**: plots stakeholders by influence and interest.
- **Engagement assessment matrix**: compares current and desired engagement.
- **Engagement levels**: unaware, resistant, neutral, supportive, leading.

## Identify early, and keep identifying

A **stakeholder** is anyone who affects, is affected by, or thinks they are affected by the project. Missing one late is a classic source of rework. The **stakeholder register** holds identity, role, interests, influence, expectations and classification. It may be sensitive, so limit access.

**Power-interest grid:**

| Power | Interest | Approach |
|---|---|---|
| High | High | Manage closely |
| High | Low | Keep satisfied |
| Low | High | Keep informed |
| Low | Low | Monitor |

Other models add urgency and legitimacy (salience), or direction: upward, downward, outward, sideways.

## The engagement matrix

Levels: **unaware, resistant, neutral, supportive, leading**. Mark current (C) and desired (D) for each person. The gap is your plan. Desired is not always "leading": a neutral regulator is usually fine.

## Moves that build trust

Listen to learn the interest behind a position. Make the unwritten explicit: success to whom? Use workshops to align competing needs, measure satisfaction, close loops, and represent the team to the outside. For resistance: find its cause, involve the person, use a respected peer, and make the benefit personal. Customers, internal or external, get expectations mapped and rechecked. Under agile, the sprint review is a repeating engagement event, and a product owner balances these voices into one ordered backlog.

```js run
const q = (p, i) => p && i ? "manage closely" : p ? "keep satisfied" : i ? "keep informed" : "monitor";
console.log(q(true, false));
```

## Exercise: classify

```js exercise id=grid
const s = [["CFO", 9, 3], ["Support lead", 3, 8], ["Regulator", 9, 8], ["Vendor clerk", 2, 2]];
// power or interest >= 5 counts as high. Print "name: approach"
```
```text expect id=grid
CFO: keep satisfied
Support lead: keep informed
Regulator: manage closely
Vendor clerk: monitor
```
```js solution id=grid
const s = [["CFO", 9, 3], ["Support lead", 3, 8], ["Regulator", 9, 8], ["Vendor clerk", 2, 2]];
const q = (p, i) => p && i ? "manage closely" : p ? "keep satisfied" : i ? "keep informed" : "monitor";
for (const [n, p, i] of s) console.log(`${n}: ${q(p >= 5, i >= 5)}`);
```

## Exercise: engagement gaps

```js exercise id=gap
const lv = ["unaware", "resistant", "neutral", "supportive", "leading"];
const m = [["Sales VP", "resistant", "supportive"], ["CISO", "neutral", "neutral"], ["Ops head", "unaware", "supportive"]];
// TODO print the widest gap first: "Ops head 3", skipping zero gaps
```
```text expect id=gap
Ops head 3
Sales VP 2
```
```js solution id=gap
const lv = ["unaware", "resistant", "neutral", "supportive", "leading"];
const m = [["Sales VP", "resistant", "supportive"], ["CISO", "neutral", "neutral"], ["Ops head", "unaware", "supportive"]];
m.map(([n, c, d]) => [n, lv.indexOf(d) - lv.indexOf(c)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).forEach(([n, g]) => console.log(`${n} ${g}`));
```

## Interview check

**Q: A senior stakeholder appears late with new demands. What do you do?**
> Add them to the register, understand the interest, assess the impact, and use change control. Then ask why analysis missed them.

**Q: Must everyone reach "leading"?**
> No. Effort should match need. Pushing everyone wastes attention.

**Q: Two executives want opposite outcomes. How do you proceed?**
> Bring them together on objectives and trade-off data. If they cannot agree, the sponsor or steering group decides. I would not choose quietly.

**Q: Why might the register be confidential?**
> It holds candid notes on influence and attitude. Share a sanitized version.

**Q: How do you measure engagement?**
> Attendance and response time, decision speed, sentiment surveys and movement on the matrix.
