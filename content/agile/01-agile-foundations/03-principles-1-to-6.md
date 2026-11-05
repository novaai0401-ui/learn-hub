---
title: Principles 1 to 6
description: Customer value, changing requirements, frequent delivery, daily collaboration, motivated people, and conversation.
minutes: 12
objectives:
  - Explain principles 1 to 6 in your own words
  - Attach a concrete example to each
---

## Explain it like I'm 10

Behind the four values sit twelve principles that explain how to act on them. The first six are about delivering early and often, welcoming changing needs, frequent releases, business and developers working together daily, motivated people, and talking face to face.

Think of a lemonade stand. You sell a cup today, notice people want it colder, add ice tomorrow, and you and your helper chat all day instead of sending notes.

Tiny example: a big batch of 10 features shipped once means the first feature waits for the other 9. Shipping each when ready cuts the average wait a lot.

Words to know:
- **Principle**: a guiding rule behind a value.
- **Batch size**: how much work goes out together; smaller batches mean faster feedback.
- **Frequent delivery**: releasing working software every few weeks or more often.
- **Face-to-face conversation**: the richest way to share understanding, video counting today.
- **Motivated individuals**: people given trust and support to do the job.

## The twelve principles, in my words

The Manifesto has twelve supporting principles. These are paraphrases; learn the ideas, not the wording.

1. **Customer satisfaction through early and continuous delivery of value.** Example: an internal billing tool ships its most painful report in week two rather than everything in month nine.
2. **Welcome changing requirements, even late.** Change is a competitive advantage, because you learned something. Example: a regulation changes in month five; the team swaps it in without a change control board. This does not mean chaos inside a Sprint.
3. **Deliver working software frequently**, weeks rather than months, the shorter the better. Example: quarterly releases become fortnightly, then continuous.
4. **Business people and developers work together daily.** Example: a product manager in the team channel answers within the hour, instead of a monthly sign-off.
5. **Build projects around motivated individuals**; give them support and trust. Example: a manager asks "what do you need?" rather than requiring approval to change a library.
6. **Face-to-face conversation is the most effective channel.** Written in 2001. Read it today as rich, synchronous conversation: a video call with a shared screen beats a long comment thread.

## Why batch size is the hidden theme

Principles 1 and 3 reduce batch size, and smaller batches shorten feedback.

```js run
// A release is cut every N days; a finished feature waits about N/2 days on average.
for (const n of [90, 14, 1]) {
  console.log(`release every ${n}d -> average wait ${n / 2}d`);
}
```

## Exercise: average wait

Features finish on days 1, 2 and 9. Releases happen on days 5 and 10, and a feature ships in the first release on or after finishing. Print the mean wait to 2 decimals (waits 4, 3 and 1; mean 8/3).

```js exercise id=wait
const done = [1, 2, 9], releases = [5, 10];
let total = 0;
// TODO: add each feature's wait to total
console.log((total / done.length).toFixed(2));
```

```text expect id=wait
2.67
```

```js solution id=wait
const done = [1, 2, 9], releases = [5, 10];
let total = 0;
for (const d of done) total += releases.find(r => r >= d) - d;
console.log((total / done.length).toFixed(2));
```

## Interview check

**Q: What does "welcome change" mean in Scrum, given a Sprint is protected?**
> Change is welcomed in the Product Backlog at any time. The Sprint Goal is protected for a short period, so the next chance to pivot is at most one Sprint away.

**Q: Which principle covers distributed teams?**
> Principle 6. The intent is high-bandwidth conversation, so favour video and shared working sessions over long written threads.

**Q: Give an example of principle 5 being violated.**
> Developers need three approvals to change a dependency, or a manager assigns tasks daily.

**Q: Why deliver frequently if customers cannot absorb releases?**
> Deploy and release are separable. Feature flags keep delivery frequent, so risk stays small and stakeholders can still give feedback.

**Q: What does daily collaboration look like with a busy stakeholder?**
> A delegated, empowered product person and decisions within hours. If nobody can decide, that is an organisational impediment.
