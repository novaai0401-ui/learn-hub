---
title: Failure, mistakes and production incident ownership
description: Choosing a real failure, telling it with accountability, and owning a production incident without blame or humblebrag.
minutes: 14
objectives:
  - Pick a failure story with real stakes that you genuinely caused or could have prevented
  - Structure it as cause, impact, response, systemic fix and personal learning
  - Avoid humblebrags and blame language
---

## Explain it like I'm 10

"Tell me about a failure" is not a trap. The interviewer wants to see that you can admit a real mistake, take responsibility, fix it, and change things so it does not happen again.

**Picture it:** you knock over a paint pot in art class. A weak answer is "someone left it on the edge". A fake answer is "my only flaw is I paint too well". A strong answer is "I knocked it, I cleaned it up, I told the teacher, and now we keep pots in a tray".

**Tiny example:** you shipped a change that broke checkout for 20 minutes. You say what you did wrong, how you rolled it back, what it cost, and the test you added so the same change would now be caught.

**Words to know:**
- **Ownership**: treating the outcome as yours to fix, not someone else's.
- **Accountability**: openly accepting your part in what happened.
- **Blame**: pinning a failure on a person rather than fixing the cause.
- **Humblebrag**: a fake weakness that is really a boast.
- **Production incident**: a problem affecting real users.
- **Prevention**: a change that stops the same failure happening again.

## What "tell me about a failure" scores

Self-awareness, accountability and learning. The interviewer wants evidence that you can say "I got this wrong" without collapsing or deflecting, and that the learning changed your behavior. It maps to Amazon's *Ownership* and *Earn Trust* ("are vocally self-critical").

**Bad choices:**

- The humblebrag: "I work too hard", "I cared too much about quality".
- The someone-else failure: the vendor, the PM, the junior.
- The trivial failure: a typo caught in review.
- The catastrophic and unresolved one: a story where you show no learning.

**Good choices:** a real decision or action of yours, with real cost (an outage, a missed launch, a wrong architecture bet, a hire that did not work out), and a clear change afterwards.

## Structure

1. **What I did / decided** (own it in the first sentence).
2. **Impact**, quantified.
3. **Immediate response**: what you did to limit damage.
4. **Systemic fix**: what you changed so it could not recur, for anyone.
5. **Personal learning**: what you do differently now, with a later example of applying it.

### Outline: production incident you caused

> I approved and merged a change to our Next.js middleware that rewrote locale paths; I did not test the path with a trailing slash. On deploy, 18% of checkout requests in two EU markets returned 404 for 25 minutes. I was on call, recognised the correlation with my deploy in the dashboard, rolled back via Harness within 6 minutes of the page, and wrote the incident update. In the blameless postmortem I pushed for two systemic fixes rather than "be more careful": a canary stage with automated 404-rate analysis in the pipeline, and a routing test matrix generated from our real sitemap. Personally I now ask "what URL shapes exist in production?" for any routing change; last quarter that caught a similar bug in review.

Notice the order: **I** first, then the system. Blameless postmortems are about the system, but in an interview **you** volunteer your part.

## Red-flag scanner

```js run
const RED = [
  { re: /\b(their|his|her) fault\b/i, why: "blame" },
  { re: /\b(too much of a perfectionist|work too hard|care too much)\b/i, why: "humblebrag" },
  { re: /\bthe (pm|vendor|junior|other team) (didn't|did not|failed)\b/i, why: "deflection" },
  { re: /\bnothing (i would|to) change\b/i, why: "no learning" },
];
function scan(answer) {
  const hits = RED.filter(r => r.re.test(answer)).map(r => r.why);
  return hits.length ? hits : ["clean"];
}
console.log(scan("Honestly my biggest failure is that I care too much about quality."));
console.log(scan("The vendor failed us and it was their fault, so there is nothing I would change."));
console.log(scan("I approved a change without testing trailing slashes; checkout 404s for 25 minutes."));
```

## Exercise: ownership score

Write `ownershipScore(sentences)` for an answer split into sentences. Score:

- `+2` if the **first** sentence contains the word `I` (whole word, case-sensitive)
- `+1` for each sentence that contains a number (digit)
- `+2` if any sentence mentions `postmortem`, `canary`, `test`, or `alert` (case-insensitive; a systemic fix)
- `-3` for each sentence containing `fault` or `blame` (case-insensitive)

Print the score for each answer.

```js exercise id=ownership-score
function ownershipScore(sentences) {
  // TODO
  return 0;
}
console.log(ownershipScore([
  "I merged a middleware change without a trailing-slash test.",
  "18% of EU checkout requests failed for 25 minutes.",
  "We added a canary stage.",
]));
console.log(ownershipScore([
  "The release went badly.",
  "It was the platform team's fault.",
]));
console.log(ownershipScore(["I missed a deadline by 2 weeks.", "I learned to scope earlier."]));
```

```text expect id=ownership-score
5
-3
3
```

```js solution id=ownership-score
function ownershipScore(sentences) {
  let score = 0;
  if (/\bI\b/.test(sentences[0] ?? "")) score += 2;
  for (const s of sentences) {
    if (/\d/.test(s)) score += 1;
    if (/fault|blame/i.test(s)) score -= 3;
  }
  if (sentences.some(s => /postmortem|canary|test|alert/i.test(s))) score += 2;
  return score;
}
console.log(ownershipScore([
  "I merged a middleware change without a trailing-slash test.",
  "18% of EU checkout requests failed for 25 minutes.",
  "We added a canary stage.",
]));
console.log(ownershipScore([
  "The release went badly.",
  "It was the platform team's fault.",
]));
console.log(ownershipScore(["I missed a deadline by 2 weeks.", "I learned to scope earlier."]));
```

## Interview check

**Q: What makes a good failure story?**
> A real failure you caused or could have prevented, with real impact, your immediate response, a systemic fix, and a specific behavior change you can show you have applied since.

**Q: How does a blameless postmortem fit with "owning" a failure?**
> Blameless means the organization looks for systemic contributing causes instead of punishing individuals. Owning means you volunteer your part. Both are true at once: "I missed it, and the system let me miss it, so we fixed the system."

**Q: Why is "I'm a perfectionist" a weak answer?**
> It avoids the question, shows no real self-awareness, and interviewers have heard it thousands of times. It reads as evasive.

**Q: What if your biggest failure was a people failure, not technical?**
> That is often a stronger story at lead level: a hire that did not work, feedback given too late, a team burned out by a deadline you accepted. Same structure: own it, impact, response, systemic fix, learning.

**Q: How do you describe an outage you owned without sounding negligent?**
> State the mistake plainly, show fast detection and mitigation, and focus most of the time on the systemic fixes and what changed in your own practice. Composure and learning outweigh the mistake itself.
