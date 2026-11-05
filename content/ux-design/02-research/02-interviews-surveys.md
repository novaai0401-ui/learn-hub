---
title: Interviews and surveys
description: How to ask without leading, and how a survey quietly goes wrong.
minutes: 13
objectives:
  - Write non-leading interview questions
  - Recruit and synthesise with affinity mapping
  - Avoid common survey biases and compute a margin of error
---

## Explain it like I'm 10

Interviews are conversations with users to learn their needs and stories. Surveys ask many people the same written questions. Both go wrong easily if questions hint at the answer you want or are confusing.

It is like asking a friend about a film. "Wasn't that film amazing?" pushes them to say yes. "What did you think of the film?" lets them answer honestly. On a survey, "How happy and relaxed were you?" asks two things at once.

Tiny example: bad, "Would you use a feature that saves you time?" Almost everyone says yes. Better, "Tell me about the last time you booked an appointment." A survey sent only to happy customers gives a falsely rosy result. Always ask permission before recording someone.

Words to know:
- Interview: a guided conversation with a user.
- Survey: a set of written questions sent to many people.
- Leading question: a question that pushes toward a certain answer.
- Double-barrelled question: two questions in one.
- Sampling bias: asking a group that does not represent everyone.
- Consent: permission to take part and be recorded.
- Research ops: the processes that support research, like recruiting and storing data.

## Interviews

Run 5 to 15 semi-structured conversations, recruited by behaviour rather than demographics. Exclude
colleagues. Pattern: warm up, ask about the last real occasion, follow with "tell me more", and stay silent.

| Bad | Why | Better |
|---|---|---|
| Would you use a dark mode? | Hypothetical | Tell me about the last time you used this at night |
| Don't you find this confusing? | Leading | What did you expect would happen? |
| Do you like it? | Opinion, politeness bias | Walk me through what you did last time |

**Synthesis** uses affinity mapping: one observation per note, cluster bottom-up, name themes, and count how
many participants support each. Beware confirmation bias and quoting the loudest participant.

## Surveys

A survey measures how many, not why. Biases: **sampling** (who is reachable), **non-response** (who answers),
**acquiescence** (people agree), **order** effects, **social desirability**. Avoid double-barrelled
questions ("fast and reliable?"), and keep to a few minutes. Pilot it on five people.

Precision is computed. For a proportion, the 95% margin of error is `1.96 * sqrt(p(1-p)/n)`.

```js run
const moe = (p, n) => 1.96 * Math.sqrt(p * (1 - p) / n);
for (const n of [50, 100, 400, 1000]) console.log(n, (moe(0.5, n) * 100).toFixed(1) + "%");
// Quadrupling n only halves the margin.
```

## Research ops and consent

Treat participants well, and treat their data as personal data. Get informed consent for recording, say how it is stored and for how long, and let them stop. Under India's DPDP Act and GDPR, keep the least you need. Redact session replays, since they can capture passwords and health or payment details. Keep findings in a searchable **repository**, tagged by theme and product area, so research compounds in place of being repeated. **ResearchOps** covers recruiting panels, incentives, templates and this governance.

## Exercises

```js exercise id=moe
// Sample size for a target margin m at p=0.5: n = (1.96^2 * p(1-p)) / m^2, rounded up.
function sampleSize(m) {
  return 0;
}
console.log(sampleSize(0.05));
console.log(sampleSize(0.03));
```

```text expect id=moe
385
1068
```

```js solution id=moe
function sampleSize(m) {
  return Math.ceil((1.96 ** 2 * 0.25) / m ** 2);
}
console.log(sampleSize(0.05));
console.log(sampleSize(0.03));
```

```js exercise id=leading
// Flag questions that are hypothetical ("would you") or leading ("don't you").
const qs = ["Would you pay for this?", "What did you do last time?", "Don't you love it?"];
const bad = q => false; // TODO
console.log(qs.filter(bad).length);
```

```text expect id=leading
2
```

```js solution id=leading
const qs = ["Would you pay for this?", "What did you do last time?", "Don't you love it?"];
const bad = q => /^(would you|don't you)/i.test(q);
console.log(qs.filter(bad).length);
```

## Interview check

**Q: How many interviews?**

> Until themes saturate, usually 5 to 15 per distinct segment.

**Q: What makes a question leading?**

> It implies the answer or a value judgement. Use open questions about specific past behaviour.

**Q: A survey says 80% want feature X. Build it?**

> Not on that alone. Check who responded, how it was worded, and whether behaviour supports it. Stated demand is cheap.

**Q: What is the margin of error at n=100, p=0.5?**

> About 9.8 percent points. It covers only random sampling error, not bias.

**Q: What is affinity mapping?**

> Bottom-up clustering of individual observations into themes.

