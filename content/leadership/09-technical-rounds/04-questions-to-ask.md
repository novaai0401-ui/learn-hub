---
title: Questions to ask the interviewer
description: Using the last five minutes to assess the role and leave a strong final impression, with questions tailored to each interviewer type.
minutes: 10
objectives:
  - Choose questions that reveal how the team really works
  - Tailor questions to the interviewer's role
  - Avoid questions that signal low preparation or the wrong priorities
---

## Explain it like I'm 10

At the end of most interviews you are asked, "Do you have any questions for me?" This is your chance to learn whether you want the job and to leave a thoughtful last impression.

**Picture it:** visiting a new school before choosing it. You would ask a teacher different things than a pupil: the teacher about lessons and support, the pupil about what lunchtimes are really like. Asking "what happened the last time a big project went badly?" tells you more than "is it a nice school?"

**Tiny example:** to a hiring manager: "What would success look like for this role after six months?" To an engineer: "When did the team last ship something late, and what happened?" To a skip-level leader: "What is the biggest bet for the front-end next year?"

**Words to know:**
- **Hiring manager**: the person you would report to.
- **Skip-level**: your manager's manager.
- **Peer interviewer**: an engineer you would work alongside.
- **Revealing question**: one that uncovers how things really work, not the brochure version.
- **Final impression**: what the interviewer remembers as you leave.

## Why it matters

The "any questions for me?" slot is scored more than candidates think. Good questions show you are evaluating them as seriously as they are evaluating you, which is what a senior hire does. They also give you the information to decide. Tech Interview Handbook keeps a long list of questions to ask; pick a few that matter to you.

## By interviewer role

| Interviewer | Good questions |
|---|---|
| Hiring manager | What would success look like for this role in 6 and 12 months? What is the biggest problem the team faces right now? How are lead engineers evaluated and promoted here? How are decisions made when product and engineering disagree? |
| Engineer / peer | What does a typical week look like? How long does it take a change to reach production? What happened in your last incident? What would you change about the codebase? |
| Senior leader / skip | What are the engineering org's priorities this year? How does the front-end platform fit the strategy? What do the best leads here do differently? |
| Product / design partner | How early is engineering involved in discovery? How do you prioritise platform work? |

**Avoid:** anything answered on the careers page; compensation and leave details with engineers (save for the recruiter); "did I pass?"; and no questions at all.

## Questions that reveal reality

- "Walk me through what happened the last time a deploy broke production." (reveals blame culture, rollback maturity)
- "When did the team last push back on a deadline, and what happened?" (reveals psychological safety and product partnership)
- "What tech debt does everyone complain about, and is anyone working on it?" (reveals whether debt is funded)
- "How many teams would this role influence, and how?" (reveals the real scope behind the title)

```js run
const questions = [
  { q: "What would success look like in 12 months?", for: ["manager", "leader"], reveals: "expectations" },
  { q: "What happened in your last incident?", for: ["engineer", "manager"], reveals: "culture" },
  { q: "How long from merge to production?", for: ["engineer"], reveals: "delivery" },
  { q: "How early is engineering in discovery?", for: ["product"], reveals: "partnership" },
  { q: "What are the org's priorities this year?", for: ["leader"], reveals: "strategy" },
  { q: "How are leads evaluated and promoted?", for: ["manager"], reveals: "growth" },
];
const forRole = r => questions.filter(x => x.for.includes(r)).map(x => x.q);
console.log(forRole("manager"));
```

## Exercise: plan a question set

Write `plan(loop, perRound)` where `loop` is an array of interviewer roles. For each round pick up to `perRound` questions for that role (in bank order) **not already used** in an earlier round, and print `role: q1 | q2`. If none remain print `role: (ask a follow-up from the conversation)`.

```js exercise id=question-plan
const questions = [
  { q: "Success in 12 months?", for: ["manager", "leader"] },
  { q: "Last incident?", for: ["engineer", "manager"] },
  { q: "Merge to production time?", for: ["engineer"] },
  { q: "Engineering in discovery?", for: ["product"] },
  { q: "Org priorities?", for: ["leader"] },
  { q: "How are leads promoted?", for: ["manager"] },
];
function plan(loop, perRound) {
  // TODO
}
plan(["engineer", "manager", "leader", "engineer"], 2);
```

```text expect id=question-plan
engineer: Last incident? | Merge to production time?
manager: Success in 12 months? | How are leads promoted?
leader: Org priorities?
engineer: (ask a follow-up from the conversation)
```

```js solution id=question-plan
const questions = [
  { q: "Success in 12 months?", for: ["manager", "leader"] },
  { q: "Last incident?", for: ["engineer", "manager"] },
  { q: "Merge to production time?", for: ["engineer"] },
  { q: "Engineering in discovery?", for: ["product"] },
  { q: "Org priorities?", for: ["leader"] },
  { q: "How are leads promoted?", for: ["manager"] },
];
function plan(loop, perRound) {
  const used = new Set();
  for (const role of loop) {
    const picks = questions.filter(x => x.for.includes(role) && !used.has(x.q)).slice(0, perRound).map(x => x.q);
    picks.forEach(q => used.add(q));
    console.log(`${role}: ${picks.length ? picks.join(" | ") : "(ask a follow-up from the conversation)"}`);
  }
}
plan(["engineer", "manager", "leader", "engineer"], 2);
```

Asking the same question to different interviewers is sometimes deliberate: comparing answers about the last incident from an engineer and a manager can be revealing. The exercise models the default of not repeating.

## Interview check

**Q: Why ask questions at the end of an interview?**
> To evaluate the role and team, and because thoughtful questions signal seniority and genuine interest. Having none suggests low engagement.

**Q: What is a strong question for a hiring manager?**
> "What would make this hire a clear success in six to twelve months?" It reveals expectations and lets you address them in later rounds or follow-up.

**Q: What should you not ask an engineer interviewer?**
> Compensation and benefits details (for the recruiter), things on the public careers page, or questions about your own performance in the interview.

**Q: How can you learn about blame culture through questions?**
> Ask what happened in the last production incident and how it was handled. Listen for postmortems, systemic fixes and "we", versus naming individuals and punishment.

**Q: How can you uncover the real scope of a "lead" title?**
> Ask how many teams the role influences, who it reports to, whether it has direct reports, how much hands-on coding is expected, and examples of decisions the current leads have made.
