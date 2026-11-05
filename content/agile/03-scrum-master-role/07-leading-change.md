---
title: Leading change, coaching and your first 90 days
description: Kotter, ADKAR, Scrum Master versus agile coach, OKRs and the Product Goal, and AI on the team.
minutes: 13
objectives:
  - Choose a change model and explain resistance
  - Plan a first 90 days
  - Connect OKRs to the Product Goal
---

## Explain it like I'm 10

Bringing agile into a company is a change for people, not just processes. People need to understand why, want it, learn how, practise, and get support to keep it up. This lesson also covers a coach's first 90 days, setting goals with OKRs, and working with AI tools on a team.

Think of moving to a new school. Being handed a timetable is not enough. You need to know why you moved, feel okay about it, learn where rooms are, and have a friend help you the first weeks.

Tiny example: a team knows Scrum (knowledge) but keeps slipping back to old habits. Their barrier is "reinforcement", so the fix is regular check-ins, not more training.

Words to know:
- **ADKAR**: awareness, desire, knowledge, ability, reinforcement, the steps of personal change.
- **Agile coach**: someone helping several teams or the organisation, wider than one Scrum Master.
- **First 90 days**: observe, build trust, then start changes.
- **OKR**: an "objective and key results", a goal plus measurable signs of reaching it.
- **AI on the team**: tools that help work, while people still own decisions and quality.

## Change is about people

Most failed adoptions fail on behaviour, not knowledge. Two models come up in interviews.

- **Kotter's eight steps** (organisational): urgency, guiding coalition, vision, communicate it, empower action, short-term wins, build on gains, anchor in culture.
- **ADKAR** (individual, from Prosci): Awareness, Desire, Knowledge, Ability, Reinforcement. Find the first missing element; training (Knowledge) is wasted on someone who has no Desire.

Resistance is information. Middle managers who lose task assignment resist because the change takes something from them, so give them a new role early. Prefer invitation and pilots over mandates.

## Scrum Master versus agile coach

A Scrum Master is accountable within one or a few Scrum Teams and for the wider adoption of Scrum. An **agile coach** is a job title rather than a Scrum accountability, usually working across teams and with leaders, and not tied to Scrum. In many companies the titles overlap, so ask what the job actually owns.

## First 90 days

| Days | Focus | Output |
|---|---|---|
| 1 to 30 | Listen: every event, one-to-ones, data | Hypotheses, nothing imposed |
| 31 to 60 | Agree one or two experiments with the team | Working agreement, baselined metrics |
| 61 to 90 | Widen: PO coaching, organisational impediments | Evidence of change, next goals |

## OKRs and the Product Goal

An **OKR** is an Objective with measurable Key Results that describe outcomes. A Product Goal can be derived from company objectives: the key result "repeat purchases up 10%" suggests a goal for a checkout product, and Sprint Goals step towards it. The danger is treating OKRs as a task list, or setting so many that focus disappears.

## AI on the team

Assistants can speed up drafting, summarising and coding, but the same rules hold. AI output must still meet the Definition of Done, a person stays accountable, and more code can simply mean a bigger review queue, so watch flow and quality metrics. Do not paste confidential data into unapproved tools. Claims about productivity vary widely, so run a measured experiment.

```js run
const person = { awareness: true, desire: true, knowledge: false, ability: false, reinforcement: false };
const firstGap = Object.keys(person).find(k => !person[k]);
console.log(`ADKAR barrier point: ${firstGap}`);
const kotter = ["urgency", "coalition", "vision", "communicate", "empower", "wins", "build", "anchor"];
console.log(`Kotter steps: ${kotter.length}`);
```

## Exercise: ADKAR barrier

Print the first missing element for each person, joined with a space, or `none` if nothing is missing.

```js exercise id=adkar
const order = ["awareness", "desire", "knowledge", "ability", "reinforcement"];
const people = [["awareness"], ["awareness", "desire", "knowledge"], order];
console.log("");
```

```text expect id=adkar
desire ability none
```

```js solution id=adkar
const order = ["awareness", "desire", "knowledge", "ability", "reinforcement"];
const people = [["awareness"], ["awareness", "desire", "knowledge"], order];
console.log(people.map(p => order.find(e => !p.includes(e)) ?? "none").join(" "));
```

## Interview check

**Q: Leadership has mandated agile and the teams are resisting. What do you do?**
> Find out what each group fears losing, then make the reason for change concrete. A voluntary pilot with a visible win usually moves more people than a mandate, and leaders must change their own behaviour first.

**Q: What is ADKAR and how do you use it?**
> Awareness, Desire, Knowledge, Ability, Reinforcement. I find the first missing element per person, because effort spent later in the sequence is wasted. An engineer with no desire needs the why, not a course.

**Q: What do you do in your first 30 days?**
> I observe every event, meet each person and stakeholder, read the data and backlog, and form hypotheses. I change little, because early credibility comes from understanding, and I play back what I saw before proposing experiments.

**Q: How do OKRs relate to Scrum?**
> They are a separate practice. A company objective can inform the Product Goal, and Sprint Goals step towards it. Key results should measure outcomes; a list of outputs turns OKRs into a project plan.

**Q: The team adopted an AI coding assistant. What would you watch as a Scrum Master?**
> Whether the Definition of Done still holds, whether review becomes the new bottleneck, and change fail rate alongside throughput. I would treat it as an experiment with a baseline, and keep human accountability clear.
