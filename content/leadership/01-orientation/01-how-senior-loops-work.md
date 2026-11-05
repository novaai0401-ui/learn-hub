---
title: How senior and lead interview loops work
description: The rounds in a senior, staff or lead loop, what each one scores, and why behavioral rounds decide the level.
minutes: 12
objectives:
  - Name the typical rounds in a senior/lead loop and the signal each one collects
  - Explain why behavioral rounds usually decide leveling, not just hire/no-hire
  - Map your own stories and skills onto the signals a loop needs
---

## Explain it like I'm 10

A senior job interview is not one chat. It is a set of separate meetings, called a loop, each checking a different skill. Afterwards the interviewers meet and decide together, and the "how do you work with people" meetings often decide how senior the offer is.

**Picture it:** trying out for a school sports team. One coach watches you sprint, another watches you pass, another asks how you would help a teammate who is struggling. At the end the coaches compare notes. You might be fast, but whether you become captain depends on that last chat.

**Tiny example:** a loop of five rounds: two coding, one system design, one behavioural, one with the hiring manager. Strong coding but a weak behavioural round can mean "hire, but one level lower".

**Words to know:**
- **Loop**: the full set of interview rounds for one candidate.
- **Round**: one interview with one focus.
- **Signal**: evidence an interviewer writes down about a skill.
- **Debrief**: the meeting where interviewers compare signals and decide.
- **Behavioural round**: questions about what you actually did in past situations.
- **Level**: the seniority band, such as senior, staff or lead.

## Why this track exists

At 13+ years, nobody doubts you can write a React component. The loop is trying to answer two different questions:

1. **Hire or no hire?** Can this person do the job?
2. **At what level?** Senior, staff, lead, principal?

The coding round answers the first question for most candidates. The **behavioral, leadership and system design rounds answer the second.** A strong coder with thin leadership stories is often offered one level below what they applied for. This is the most common "down-level" story you hear from senior candidates.

## A typical loop

| Round | Length | Who | What it scores |
|---|---|---|---|
| Recruiter screen | 30 min | recruiter | motivation, level fit, compensation band, logistics |
| Technical screen | 45–60 min | engineer | baseline coding, communication |
| Coding (1–2) | 45–60 min | engineers | problem solving, code quality, testing, thinking aloud |
| System / front-end design | 60 min | senior/staff engineer | scoping, trade-offs, depth, driving the conversation |
| Behavioral / leadership | 45–60 min | manager or senior IC | ownership, conflict, influence, mentoring, delivery |
| Hiring manager | 45–60 min | your future manager | scope fit, team needs, how you lead, motivation |
| Bar raiser / cross-functional | 45–60 min | outsider to the team (Amazon calls this the Bar Raiser) | whether you raise the average of the team, against company principles |

Companies vary. Amazon runs every round partly against its 16 Leadership Principles. Google scores "Googleyness and leadership" in a separate interview. Many companies add a **product or design partner** round for lead roles, and some replace live coding with a code-review exercise for senior candidates.

```text
           +-------------+     +-----------+     +---------------+
 screen -> | coding x1-2 | --> | design x1 | --> | behavioral x1-2| --> debrief / hiring committee
           +-------------+     +-----------+     +---------------+
                 |                   |                   |
             "can they build"   "can they scope"   "what level do they operate at"
```

## The debrief

After the loop each interviewer writes feedback **before** reading the others (to avoid anchoring), with a score per signal and evidence quotes. A debrief or hiring committee then decides. Two facts follow from this:

- **Evidence beats impressions.** An interviewer who writes "strong leadership" without a quote from you gets challenged. Give them quotable specifics: numbers, names of decisions, what *you* did.
- **Each round collects specific signals.** If your behavioral interviewer needs a "mentoring" data point and you never give one, that box stays empty, and empty boxes become "not enough signal for staff".

## Mapping signals to rounds

The cell below models a loop as rounds that collect signals, then reports which required signals have no round covering them. Interview coordinators do this when they build a loop; you can do it to see where your prep must land.

```js run
const loop = [
  { round: "coding", signals: ["problem-solving", "code-quality", "communication"] },
  { round: "system-design", signals: ["scoping", "trade-offs", "communication"] },
  { round: "behavioral", signals: ["ownership", "conflict", "delivery"] },
  { round: "hiring-manager", signals: ["motivation", "scope-fit"] },
];
const required = ["problem-solving", "trade-offs", "ownership", "mentoring", "influence", "motivation"];

const covered = new Map();
for (const r of loop) for (const s of r.signals) {
  if (!covered.has(s)) covered.set(s, []);
  covered.get(s).push(r.round);
}
for (const s of required) console.log(`${s.padEnd(16)} ${covered.get(s)?.join(", ") ?? "NOT COVERED"}`);
```

`mentoring` and `influence` are not covered by any round here. In a real loop the behavioral interviewer would be asked to probe them, so you should expect those questions even if the job ad never mentions them.

## Exercise: find your prep gaps

You have a list of signals each of your prepared stories demonstrates. Write `gaps(required, stories)` that returns the required signals no story covers, in the order of `required`, followed by the signal covered by the most stories (break ties by the order in `required`).

```js exercise id=loop-gaps
function gaps(required, stories) {
  // TODO: return { missing: [...], strongest: "..." }
  return { missing: [], strongest: "" };
}
const stories = [
  { name: "checkout rewrite", signals: ["ownership", "delivery", "trade-offs"] },
  { name: "flaky CI", signals: ["ownership", "influence"] },
  { name: "junior onboarding", signals: ["mentoring"] },
];
console.log(gaps(["ownership", "conflict", "mentoring", "influence", "failure"], stories));
```

```text expect id=loop-gaps
{
  "missing": [
    "conflict",
    "failure"
  ],
  "strongest": "ownership"
}
```

```js solution id=loop-gaps
function gaps(required, stories) {
  const count = s => stories.filter(st => st.signals.includes(s)).length;
  const missing = required.filter(s => count(s) === 0);
  let strongest = required[0];
  for (const s of required) if (count(s) > count(strongest)) strongest = s;
  return { missing, strongest };
}
const stories = [
  { name: "checkout rewrite", signals: ["ownership", "delivery", "trade-offs"] },
  { name: "flaky CI", signals: ["ownership", "influence"] },
  { name: "junior onboarding", signals: ["mentoring"] },
];
console.log(gaps(["ownership", "conflict", "mentoring", "influence", "failure"], stories));
```

## How the track is organised

| Modules | Theme |
|---|---|
| 01 | Orientation: loops, leveling signals, rubrics |
| 02–03 | The story bank and the classic questions with answer outlines |
| 04–05 | Technical leadership and planning/delivery |
| 06–08 | People, stakeholders, incidents |
| 09 | Running the technical rounds well |
| 10 | Offers and your first 90 days |
| 11 | Interview prep: rapid fire, scenarios, mock bank with rubrics |

Every lesson has small JavaScript tools that encode a framework (a STAR checker, PERT estimator, RICE/WSJF scorer, severity classifier, and so on). The point is not that you will run code in a behavioral round. Encoding a framework forces you to know its exact parts, which is what an interviewer probes.

**Prerequisites:** real experience. Nothing here replaces having done the work. This track helps you surface, structure and defend what you have done.

## Interview check

**Q: Which rounds decide your level in a senior loop?**
> Mostly the system design and behavioral/leadership rounds. Coding is usually a pass/fail bar at senior+. Design shows scope and trade-off depth, behavioral shows the scale of influence and ownership. A candidate who passes coding but gives team-scoped stories tends to be leveled senior, not staff.

**Q: Why do interviewers write feedback before the debrief discussion?**
> To avoid anchoring and groupthink. Independent written evidence per signal makes the decision about what the candidate said, not about the loudest interviewer.

**Q: What is a bar raiser?**
> Amazon's term for an interviewer from outside the hiring team, trained to judge whether the candidate is better than half the people currently in that role, and holding a veto. Other companies have similar cross-team or hiring-committee roles.

**Q: How should that change your answers?**
> Make every answer quotable: concrete actions, numbers and outcomes attributed to you. Vague answers leave the interviewer without evidence to write down, which reads as "no signal".

**Q: The job ad says nothing about mentoring. Do you still prepare a mentoring story?**
> Yes. Senior and lead rubrics nearly always include growing others and influence. A loop is built to cover a level's rubric, not the job ad, so any uncovered signal is likely to be probed in the behavioral or hiring-manager round.
