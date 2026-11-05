---
title: SUS and task metrics
description: Score the System Usability Scale, and measure task success and time.
minutes: 12
objectives:
  - Score SUS by hand
  - Interpret 68 as a benchmark
  - Report task success with a confidence interval
---

## Explain it like I'm 10

The System Usability Scale, SUS, is a quick ten-question survey people fill in after using a product. It gives a score from 0 to 100. This lesson also covers measuring whether people complete tasks and how long they take.

It is like a ten-question feedback card after a school trip, with answers from "strongly disagree" to "strongly agree". You turn the answers into one score so you can compare trips.

Tiny example: each answer is 1 to 5. For odd questions, the positive ones, score the answer minus 1. For even questions, the negative ones, score 5 minus the answer. Add the ten, then multiply by 2.5. A total of 28 becomes 70. Around 68 is often quoted as average. Also, 8 of 10 users finished the task, an 80 percent success rate.

Words to know:
- SUS: System Usability Scale, a ten-item usability survey.
- Likert scale: answers from strongly disagree to strongly agree.
- Task success: whether a user completes a task.
- Time on task: how long a task takes.
- Benchmark: a reference score to compare against.
- Positive and negative items: questions worded so agreeing is good or bad.

## SUS

John Brooke's 10-item scale (1996), alternating positive and negative statements, each 1 to 5. Odd items score `r - 1`, even items `5 - r`. Sum and multiply by 2.5, giving 0 to 100. **It is not a percentage.** Sauro's benchmark mean is about 68.

Task metrics: **success rate**, **time on task** (use geometric mean, since times are skewed), **errors**, SEQ, NPS (contested), CES. Small sample proportions need an interval; the adjusted Wald works well.

```js run
const adjWald = (x, n) => {
  const z = 1.96, nA = n + z * z, p = (x + z * z / 2) / nA, e = z * Math.sqrt(p * (1 - p) / nA);
  return [Math.max(0, p - e), Math.min(1, p + e)].map(v => v.toFixed(2));
};
console.log(adjWald(4, 5).join(" to "));
```

So 4 of 5 means the true rate could be around 36% to 98%. Do not report "80%" from five people.

## Exercises

```js exercise id=sus
function sus(responses) {
  return 0;
}
console.log(sus([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]));
console.log(sus([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]));
console.log(sus([4, 2, 4, 2, 4, 3, 5, 2, 4, 2]));
```

```text expect id=sus
100
50
75
```

```js solution id=sus
function sus(responses) {
  return responses.reduce((t, r, i) => t + (i % 2 === 0 ? r - 1 : 5 - r), 0) * 2.5;
}
console.log(sus([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]));
console.log(sus([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]));
console.log(sus([4, 2, 4, 2, 4, 3, 5, 2, 4, 2]));
```

```js exercise id=geo
// Geometric mean of task times, 1 decimal.
function gm(xs) {
  return 0;
}
console.log(gm([10, 20, 40]).toFixed(1));
```

```text expect id=geo
20.0
```

```js solution id=geo
function gm(xs) {
  return Math.exp(xs.reduce((s, x) => s + Math.log(x), 0) / xs.length);
}
console.log(gm([10, 20, 40]).toFixed(1));
```

## Interview check

**Q: How is SUS scored?**

> Odd r-1, even 5-r, sum, times 2.5.

**Q: SUS of 70 means 70% usable?**

> No. It is a score; 68 is about the average, so 70 is about average.

**Q: Why geometric mean for time?**

> Time is right-skewed, so the arithmetic mean is pulled by outliers.

**Q: What does SUS not tell you?**

> Why. It is diagnostic of nothing specific.

**Q: Is NPS a UX metric?**

> Weak. It measures loyalty intent and is noisy. Use it as one signal.

