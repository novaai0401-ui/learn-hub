---
title: Communicating up and presenting to executives
description: Bottom line up front, the pyramid principle, one-page updates, and handling executive questions you cannot answer.
minutes: 13
objectives:
  - Structure a message with the bottom line first (BLUF / pyramid principle)
  - Write a one-page decision memo or status update for leadership
  - Handle hard executive questions and requests for commitment
---

## Explain it like I'm 10

Executives are busy and read the start of a message most carefully. So you put the conclusion first, then the reasons, then details only if they want them.

**Picture it:** telling your parent about a school trip. Starting with "the bus was yellow and we left at nine" loses them. Starting with "I need you to sign this by Friday, and it costs ten pounds" gets action. Then you can explain the museum.

**Tiny example:** "Bottom line: we will launch two weeks late, on 14 March, unless we drop offline mode. I recommend dropping it. Details below." If asked something you do not know, say "I do not know; I will find out by Thursday" rather than guessing.

**Words to know:**
- **BLUF**: Bottom Line Up Front; lead with the conclusion or request.
- **Pyramid principle**: start with the main point, then supporting points, then details.
- **One-page update**: a short written summary of status, risks and asks.
- **Ask**: the specific decision or help you need.
- **Executive**: a senior leader responsible for a large area.

## Executives read the first sentence

Executives switch context every 30 minutes and decide with partial attention. Two related techniques:

- **BLUF (Bottom Line Up Front):** originally military writing guidance: state the conclusion or request first.
- **The Pyramid Principle** (Barbara Minto, McKinsey): lead with the answer, then the few key arguments that support it, then the data under each argument.

```text
                     [ Recommendation / ask ]
               /                |                 \
     [ Reason 1 ]          [ Reason 2 ]          [ Reason 3 ]
      data, data            data, data            data, data
```

**Engineer's instinct (bottom-up):** "We looked at our build times, then we investigated caching, then we tried three approaches, and so... we would like two engineers for a quarter."
**Executive version (top-down):** "I'm asking for two engineers for one quarter to cut build times from 25 to 8 minutes, which gives back roughly 1,500 engineer-hours a quarter. Three reasons..."

## The one-page update

```text
Subject: [Decision needed by Fri] Fund build-performance work, Q3

Ask:        2 engineers for Q3.
Why:        CI p50 25 min -> target 8 min; ~1,500 engineer-hours/quarter recovered.
Options:    A) fund (recommended)  B) half-fund, 15 min target  C) do nothing (+20% time as repo grows)
Risks:      remote cache vendor contract; mitigated by OSS fallback.
If no:      we will slip mobile checkout by ~3 weeks in Q4 due to slower iteration.
```

## Handling questions

- **"I don't know"** is acceptable if followed by "I'll find out by Thursday" and you do.
- **Answer the question asked** in one sentence first, then context if wanted.
- **Do not commit to a date in the room** if you have not estimated: "I can give you a range now and a confident date after next week's spike."
- **Bring numbers in their language:** money, customers, risk, time to market. Not "p95 TTI".
- **No surprises:** pre-brief your manager and key stakeholders before the meeting.

## BLUF checker

```js run
const ASK = /\b(recommend|propose|ask|request|need|decide|approve)\b/i;
function bluf(message) {
  const sentences = message.split(/(?<=[.!?])\s+/);
  const firstAsk = sentences.findIndex(s => ASK.test(s));
  const hasNumber = /\d/.test(sentences[0] ?? "");
  return {
    askInFirstSentence: firstAsk === 0,
    firstAskAt: firstAsk === -1 ? null : firstAsk + 1,
    numberInFirstSentence: hasNumber,
  };
}
console.log(bluf("We looked at builds. Then we tried caching. Then remote execution. We need two engineers."));
console.log(bluf("I recommend funding 2 engineers in Q3 to cut CI time from 25 to 8 minutes. Three reasons follow."));
```

## Exercise: rewrite top-down

Write `topDown(parts)` where `parts = { context, findings: [...], ask, impact }`. Return a string with the ask and impact first, then findings as numbered points, then context last:

```text
<ask> (<impact>)
1. <finding 1>
2. <finding 2>
Context: <context>
```

```js exercise id=top-down
function topDown(parts) {
  // TODO
  return "";
}
console.log(topDown({
  context: "CI takes 25 minutes at p50 and grows 20% a year.",
  findings: ["Remote caching cuts 60% in a pilot", "Two teams already blocked on slow CI"],
  ask: "Fund 2 engineers for Q3",
  impact: "~1,500 engineer-hours/quarter",
}));
```

```text expect id=top-down
Fund 2 engineers for Q3 (~1,500 engineer-hours/quarter)
1. Remote caching cuts 60% in a pilot
2. Two teams already blocked on slow CI
Context: CI takes 25 minutes at p50 and grows 20% a year.
```

```js solution id=top-down
function topDown(parts) {
  return [
    `${parts.ask} (${parts.impact})`,
    ...parts.findings.map((f, i) => `${i + 1}. ${f}`),
    `Context: ${parts.context}`,
  ].join("\n");
}
console.log(topDown({
  context: "CI takes 25 minutes at p50 and grows 20% a year.",
  findings: ["Remote caching cuts 60% in a pilot", "Two teams already blocked on slow CI"],
  ask: "Fund 2 engineers for Q3",
  impact: "~1,500 engineer-hours/quarter",
}));
```

## Interview check

**Q: How do you present a technical proposal to executives?**
> Lead with the recommendation and what you need, give the business impact in their terms, two or three supporting reasons, the options considered including do-nothing, and the main risk. Details go in an appendix.

**Q: What is the pyramid principle?**
> Barbara Minto's structure: start with the governing answer, support it with a small number of grouped key arguments, and support each argument with data. It is top-down, the reverse of how engineers usually narrate.

**Q: An executive asks for a date you cannot give yet. What do you say?**
> Give an honest range with its assumptions, explain what you need to narrow it and by when, and commit to that follow-up. Do not invent a precise date under pressure.

**Q: How do you translate engineering metrics for leadership?**
> Convert them into time to market, cost, revenue or customer impact, and risk. "Build time" becomes "engineer-hours recovered" or "features shipped sooner".

**Q: Why pre-brief before a big meeting?**
> So no key stakeholder is surprised, objections are heard and addressed in advance, and the meeting can confirm a decision rather than relitigate it.
