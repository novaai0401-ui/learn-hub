---
title: PSM and CSM
description: Exam formats, how to prepare, and differences.
minutes: 8
objectives:
  - Compare the exams
  - Plan preparation
---

## Explain it like I'm 10

PSM and CSM are the two best-known Scrum Master certificates. PSM I, from Scrum.org, is a hard online exam with no course required. CSM, from Scrum Alliance, needs a two-day course and an easier test, and it must be renewed.

Think of two driving tests. One lets you just sit a tough exam whenever you are ready. The other makes you take lessons first, then a simpler test, and you renew the licence every couple of years.

Tiny example: PSM I has 80 questions and needs 85% to pass. 85% of 80 is 68, so you can get at most 12 wrong.

Words to know:
- **PSM I**: Professional Scrum Master level one, from Scrum.org.
- **CSM**: Certified ScrumMaster, from Scrum Alliance.
- **Pass mark**: the minimum score to pass.
- **Renewal**: paying or earning credits to keep a certificate active.
- **Scrum Guide**: the official short document both exams are based on.

## Compare

| | PSM I (Scrum.org) | CSM (Scrum Alliance) |
|---|---|---|
| Format | 80 questions, 60 minutes | 50 questions, 60 minutes |
| Pass mark | 85% | 74% (37 of 50) |
| Course | Optional | Required, about two days with a trainer |
| Renewal | No renewal | Every two years, with fee and SEUs |

Fees and retake rules change; check the official sites before paying. CSM renewal is commonly quoted as 20 SEUs plus a fee.

**PSM I** rests heavily on the exact Guide; the Scrum Open assessment on Scrum.org is the best free practice. Pace is 45 seconds per question, so flag and move on. **CSM** tests course material and is less demanding on exact wording.

## How to prepare in two weeks

1. Read the Guide three times, noting who is accountable for what.
2. Do Scrum Open until you score 100% several times in a row.
3. Note why each wrong answer was wrong; the reason usually sits in one Guide sentence.
4. Answer from the Guide, not from your company's practice. The exam is about what Scrum says.

In interviews, a certificate gets you past a filter; evidence of changed teams gets you the job.

```js run
console.log(`PSM pass: ${Math.ceil(80 * 0.85)} of 80; ${(60 * 60 / 80)}s each`);
console.log(`CSM pass: ${Math.ceil(50 * 0.74)} of 50`);
```

## Exercise: mistakes allowed

Print how many wrong answers each exam allows.

```js exercise id=wrong
console.log(0, 0);
```

```text expect id=wrong
12 13
```

```js solution id=wrong
console.log(80 - Math.ceil(80 * 0.85), 50 - Math.ceil(50 * 0.74));
```

## Interview check

**Q: PSM or CSM?**
> PSM tests Guide knowledge rigorously, needs no course and has no renewal. CSM includes a trainer-led course and community, but needs renewal. For rigour I would choose PSM; for structured learning, CSM. Check which one target employers ask for.

**Q: Does a certificate make a Scrum Master?**
> No. It shows you know the rules. The job is coaching and system change, which are proven by stories of teams that improved and by what you learned from failures.

**Q: How do you study?**
> Read the Guide several times, use Scrum Open until I consistently score near 100%, and for each wrong answer find the Guide sentence. Practice volume matters less than understanding the reason.

**Q: What trips people up?**
> Treating common practices as Scrum rules: stories, points, velocity, three questions, Sprint Zero. Also confusing who is accountable, such as the Developers rather than the Scrum Master for the Daily Scrum.

**Q: Next step after PSM I?**
> PSM II for facilitation and coaching depth, or PAL or PSPO for adjacent areas. More useful still is real experience, such as coaching a second team.
