---
title: Perceived performance
description: Why speed is a feeling, the psychology of waiting, honest techniques, and budgets that survive contact with a team.
minutes: 17
objectives:
  - Separate measured and perceived time, and name the research behind waiting
  - Pick the right technique for each phase of a wait
  - Time a spinner so it never flashes
  - Set a performance budget from a target device and network, and enforce it
---

## Explain it like I'm 10

Speed is partly a feeling. Two pages that take the same time can feel very different. Showing progress, filling the wait, and avoiding flashes make waiting feel shorter, as long as you stay honest. Budgets help a team keep the speed they have won.

It is like waiting for a bus. With a screen saying "2 minutes", the wait feels shorter than standing with no idea. But a sign that lies, "2 minutes" for 20, makes people angry.

Tiny example: a list loads in 1.5 seconds. Showing a skeleton at once feels faster than a blank screen. But if data arrives in 100 milliseconds, flashing a spinner for that moment feels worse, so wait a short delay before showing it. Differences of under about 20 percent are often not noticed.

Words to know:
- Perceived performance: how fast something feels.
- Measured time: how fast it is by the clock.
- Skeleton: placeholder shapes shown while loading.
- Progress indicator: something showing how much is done.
- Flash: a loading state shown so briefly it just flickers.
- Performance budget: an agreed limit on size or speed.
- Just noticeable difference: the smallest change people can notice.

## Measured time and felt time

Metrics say how long something took. Users judge how long it **seemed**, and whether they were left wondering. Maister's 1985
essay on waiting lines gives the classic rules: occupied time feels shorter than unoccupied time, uncertain and unexplained waits
feel longer. Research on progress bars (Harrison and colleagues, 2007) found that the behaviour of the bar changes perceived duration,
even when actual time is the same. So perceived work is real UX work, not a trick. It does not excuse slow software, and it cannot
fix INP on a low-end phone.

Two ideas structure the rest:

- **Active and passive phases.** While a person acts, time passes quickly. Waiting without action feels slower. Move work into moments where they are busy: upload a photo while they type the caption.
- **Response before result.** Acknowledge input within a frame or two, even if the result takes seconds. Silence reads as failure and causes double submits.

## How much difference is noticed

The **Weber-Fechner** law says the smallest noticeable change grows with the size of the stimulus. Applied to time, Steven Seow's
*Designing and Engineering Time* gives a working rule: people need a change of about **20%** before it is noticed reliably. It is a
planning heuristic, not a constant of nature. It explains why a 5% gain can help a metric at scale yet nobody feels it, and why a
regression under 20% can slip past human testers, so automated checks must catch it.

```js run
const noticeable = (oldMs, newMs) => (oldMs - newMs) / oldMs >= 0.2;
console.log(noticeable(1000, 900), noticeable(1000, 750));
```

## Technique by phase

| Phase | Technique | Watch out for |
|---|---|---|
| Before the click | Prefetch on hover or intent, Speculation Rules (Chromium) | Wasted data; skip when `Save-Data` is set; avoid prerendering pages with side effects |
| At input | Pressed state within 100 ms, optimistic update | Rollback must be honest |
| First paint | Streaming SSR with Suspense, inline critical CSS | Loading fallbacks that shift layout hurt CLS |
| Content arriving | Skeletons, image placeholders, `content-visibility` | Skeleton that mismatches layout; `contain-intrinsic-size` needed to avoid scroll jumps |
| Long tasks | Determinate progress, cancel, background it | Fake progress erodes trust |
| Back and forward | Back/forward cache | `unload` handlers and `no-store` can block it |
| Transitions | View Transitions | Respect reduced motion |

The evidence for skeletons over spinners is mixed: some studies favour them and some find no difference. Claim only what holds:
they set a layout expectation and reduce shift when they match the result.

The rails to remember come from Nielsen (0.1, 1, 10 s) and Google's RAIL model, which asks for a visible response to input inside
100 ms, so handlers get roughly 50 ms once other work is allowed for.

## Do not flash

A spinner that appears for 80 ms is worse than none: it turns a fast response into a visible glitch. Two timers fix it: wait a short
delay before showing, and once shown, keep it long enough to be seen.

```js run
// Timeline for a response arriving at t ms. Delay 300, minimum visible time 500.
const plan = t => (t <= 300 ? "no spinner" : `show at 300, hide at ${Math.max(t, 800)}`);
for (const t of [120, 450, 2000]) console.log(t, plan(t));
```

## Trust and business impact

Speed affects trust and conversion, though vendor case-study figures vary, are often uncontrolled before-and-after results, and
should be cited with care. Your strongest evidence is your own: slice conversion by field LCP or INP bucket, and treat the correlation
with caution, because slow devices also correlate with income and region. An experiment that adds a delay deliberately is the clean test.

## Performance budgets

A budget is a limit agreed **before** design. Three kinds:

| Kind | Example | Good for |
|---|---|---|
| Quantity | 170 KB compressed JS for a route | Easy to enforce in CI |
| Milestone | LCP under 2.5 s at p75 | The outcome users feel |
| Rule | Lighthouse performance score of 90 or more | Quick smoke test |

The often-quoted 170 KB comes from Alex Russell's 2017 work for a mid-range phone on a slow connection. He revises the figures, and
device reality varies by market, so derive your own. Start from the audience: for Indian mass-market Android, use CrUX and your RUM
to choose a target device and network, then work backward.

```text
target: LCP 2.5 s at p75, on a target device and 1.6 Mbps, 150 ms RTT
spend:  connection setup and server, about 0.6 s
        critical resources, whatever remains
        JavaScript counts double: it must download, then parse and execute
```

Enforce it with `size-limit` or a bundler budget in CI on each PR, Lighthouse CI for lab checks, and RUM alerts for the field.
Give an override path with an owner, or people will delete the check. Budgets also give designers a constraint they can use, since a
web font family, a video hero or a carousel are decisions with a cost.

## Exercises

```js exercise id=budget
// Over budget? Sum asset sizes and return the amount over, or 0.
function over(assets, budget) {
  return 0;
}
console.log(over({ js: 200, css: 40, font: 60 }, 250), over({ js: 100 }, 250));
```

```text expect id=budget
50 0
```

```js solution id=budget
function over(assets, budget) {
  return Math.max(0, Object.values(assets).reduce((a, b) => a + b, 0) - budget);
}
console.log(over({ js: 200, css: 40, font: 60 }, 250), over({ js: 100 }, 250));
```

```js exercise id=wait
// Seconds to fetch a resource: 3 round trips of setup + transfer time.
// kb is kilobytes (1000 bytes), mbps is megabits per second, rttMs is round-trip time in ms.
function wait(kb, mbps, rttMs) {
  return 0;
}
console.log(wait(170, 1.6, 150).toFixed(2), wait(500, 1.6, 150).toFixed(2));
```

```text expect id=wait
1.30 2.95
```

```js solution id=wait
function wait(kb, mbps, rttMs) {
  return (3 * rttMs) / 1000 + (kb * 8) / (mbps * 1000);
}
console.log(wait(170, 1.6, 150).toFixed(2), wait(500, 1.6, 150).toFixed(2));
```

This ignores TCP slow start and parsing cost, so real numbers are worse. It is still enough to show a designer why a 500 KB hero misses the target.

```js exercise id=spinner
// Return when a spinner disappears for a response at t ms, or 0 if it never appears.
// It appears only after delay ms and, once shown, stays at least min ms.
function hideAt(t, delay = 300, min = 500) {
  return 0;
}
console.log(hideAt(200), hideAt(400), hideAt(2000));
```

```text expect id=spinner
0 800 2000
```

```js solution id=spinner
function hideAt(t, delay = 300, min = 500) {
  return t <= delay ? 0 : Math.max(t, delay + min);
}
console.log(hideAt(200), hideAt(400), hideAt(2000));
```

## Interview check

**Q: A page takes 3 s and you cannot speed the backend. What now?**

> Send the shell at once with streaming, so response is immediate. Show a skeleton that matches the result, keep the page interactive while data arrives, prefetch on intent, and cache to make repeat visits instant. I would also say plainly that this reshapes the wait and does not remove it.

**Q: Does a skeleton make things faster?**

> Measured no. Perceived sometimes: evidence is mixed. Its firm benefit is that it reduces layout shift and sets expectation, provided it matches the final layout. For a sub-second load it can be worse than nothing.

**Q: How do you set a performance budget?**

> Choose a target device, network and milestone from field data, work backward to bytes per route, enforce in CI with an owner and an override path, and alert on RUM. Agree it before design, because fonts and video are design decisions.

**Q: Your optimisation saved 8%. Will users notice?**

> Probably not: about 20% is the common rule of thumb for noticing, from Seow. It can still pay at scale, and small regressions accumulate, so keep automated gates.

**Q: Risk of prefetching?**

> Wasted data and battery, extra server load, and side effects on URLs that are not safe to fetch. Honour `Save-Data`, limit to high-confidence intent, and never prerender pages that mutate state or count as an analytics view.
