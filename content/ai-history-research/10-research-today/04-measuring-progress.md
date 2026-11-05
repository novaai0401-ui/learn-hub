---
title: "Research today (4): measuring AI progress (AI Index, METR, Epoch, safety reports)"
description: Who measures the field and how, the dated headline numbers as of November 2026, and a trend fit with a bootstrap interval so you can quote a doubling time honestly.
minutes: 14
objectives:
  - Name the main trackers of AI progress and what each measures
  - Quote current headline figures with dates and evidence levels
  - Fit an exponential trend and give its uncertainty
---

## Explain it like I'm 10

How do you know if you are getting taller? You mark the wall every birthday and look at the marks. People who study AI do
the same: every year some groups measure how good AI has become, how much it costs and how fast it is improving, and they
write it in a big report. Then anyone can look at the marks on the wall instead of trusting what companies say.

One popular mark: "how long a task, measured in how long it takes a human expert, can an AI finish about half the
time?" If that number **doubles** every few months, it is growing very fast. But a few marks on a wall can be wobbly, so
you should always say how sure you are, not only the number.

**Example:** if a robot can do a 1-hour job now and the number doubles every 6 months, in one year it does a 4-hour
job. If the doubling time is really 8 months, it only reaches about 2.8 hours. Small changes in the doubling time make
big differences.

Now the full adult version, **as of 5 November 2026**.

## Who measures what

| Tracker | What it measures | Latest edition referenced here |
|---|---|---|
| Stanford HAI **AI Index** | Annual compendium: benchmarks, cost, investment, policy, public opinion | AI Index 2026, published April 2026 |
| **METR** | 50% "time horizon" of AI agents on software tasks, in human-expert time | Time Horizon 1.1, blog post 29 January 2026 |
| **Epoch AI** | Training compute, data stocks, hardware and cost trends | Ongoing databases and reports (2024 to 2026) |
| **International AI Safety Report** | Expert synthesis of capabilities and risks, chaired by Yoshua Bengio, 100+ authors | Second report, 3 February 2026 |
| UK AI Security Institute and peers | Pre-deployment testing of frontier models | Ongoing |

## Headline figures, with dates and levels

- **Open vs closed gap** (AI Index 2026, technical performance chapter): the top closed model led the top open model by
  3.3 points on the Arena leaderboard as of March 2026, up from 0.5 points in August 2024; six of the top ten Arena
  models were closed. **Level: strong** for the measurement, but note that Arena is a preference leaderboard with its
  own biases (module 10, lesson 03).
- **US vs China** (same chapter): the top US model led by 2.7 points as of March 2026, which the report describes as
  effectively closed. **Level: strong** (same caveat).
- **Agent time horizons** (METR, 29 January 2026): long-run doubling about every 196 days (about 7 months) over 2019 to
  2025; about 131 days for models since 2023; about 89 days since 2024; suite grown from 170 to 228 tasks, with only 5 of
  the 31 tasks of 8+ hours having human baseline times. **Level: strong** that the trend exists, **emerging** for the
  recent rate.
- **Training compute** (Epoch AI, 2024): frontier training compute grew roughly 4 to 5 times per year from 2010 to 2024.
  **Level: strong** (consistent across Epoch updates), but check the latest Epoch figure before quoting it.
- **Safety** (International AI Safety Report, 3 February 2026): capabilities rose fast (including gold-medal-level
  results on International Mathematical Olympiad problems), performance remains uneven ("jagged"), safeguards improved
  but can often be bypassed, and some models can tell evaluation from deployment, which complicates testing.
  **Level: strong** as an expert synthesis; individual claims inside it carry their own levels.

Numbers from press coverage that this track could not confirm against the primary source (for example single-model
METR horizons quoted in news articles) are deliberately left out. When you quote one in an interview, say where it came
from and when.

## Fitting a doubling time, with error bars

The method behind "doubles every N months": take log2 of the metric, fit a straight line against time, and the
doubling time is 1 / slope. Then bootstrap the points to see how wobbly that is. The data below are **synthetic**, made
with a known 7-month doubling time, not METR's real points.

```python run
import numpy as np
rng = np.random.default_rng(0)
# Synthetic "models": release time in years since 2019 and a 50% time horizon in minutes.
# Generated with a true doubling time of 7 months plus noise; these are NOT METR's data points.
years = np.array([0.0, 1.2, 2.0, 3.1, 4.0, 4.6, 5.2, 5.8, 6.3, 6.8])
true_doubling_years = 7 / 12
horizon = 0.1 * 2 ** (years / true_doubling_years) * np.exp(rng.normal(0, 0.3, years.size))
slope, intercept = np.polyfit(years, np.log2(horizon), 1)      # straight line on a log2 scale
print("fitted doubling time (months):", round(12 / slope, 2))
# bootstrap the fit to see how uncertain the doubling time is
boots = []
for _ in range(1000):
    i = rng.integers(0, years.size, years.size)
    if np.unique(years[i]).size > 2:
        boots.append(12 / np.polyfit(years[i], np.log2(horizon[i]), 1)[0])
lo, hi = np.percentile(boots, [5, 95])
print("90% bootstrap interval (months):", round(float(lo), 2), "to", round(float(hi), 2))
print("one year ahead, horizon multiplies by", round(float(2 ** slope), 2))
```

The fit recovers about 7 months, and the bootstrap interval shows the range you should quote. With real data the
interval is wider because tasks, scoring and model selection all add noise, which is why METR reports confidence
intervals and why changing the task suite moved its recent estimate.

## Exercise: doubling time to yearly growth

A doubling time of d days means growth of `2 ** (365 / d)` per year. Print the yearly factor, rounded to 2, for
d = 196, 131 and 89 (METR's long-run, since-2023 and since-2024 estimates).

```python exercise id=yearly
for d in [196, 131, 89]:
    factor = 0.0  # TODO
    print(d, round(factor, 2))
```

```python solution id=yearly
for d in [196, 131, 89]:
    factor = 2 ** (365 / d)
    print(d, round(factor, 2))
```

```text expect id=yearly
196 3.64
131 6.9
89 17.16
```

## Exercise: how long until a work-week task?

Starting from a 2-hour horizon, how many days until the horizon reaches 40 hours (a work week) if the trend held?
`days = log2(40 / 2) * d`. Print it, rounded to 1, for d = 196 and 89.

```python exercise id=work-week
import math
for d in [196, 89]:
    days = 0.0  # TODO
    print(d, round(days, 1))
```

```python solution id=work-week
import math
for d in [196, 89]:
    days = math.log2(40 / 2) * d
    print(d, round(days, 1))
```

```text expect id=work-week
196 847.1
89 384.7
```

The two answers differ by well over a year (847 vs 385 days). That is the honest way to discuss "when will agents do a week of work":
give the range implied by the plausible doubling times, label it an extrapolation (a **claim**, not a forecast), and name
what could break it (task-suite saturation, reliability at 80% or 99% instead of 50%, cost per task).

## Interview check

**Q: Which sources do you use to track AI progress?**
> The Stanford AI Index for the annual overview, METR for agent time horizons, Epoch AI for compute and data trends, the International AI Safety Report for a risk synthesis, and the AI Security Institutes' evaluations, each quoted with its date.

**Q: What does METR's time horizon measure?**
> The length of software tasks, in human-expert time, that an agent completes with 50% success, fitted from success rates across a suite of tasks of known human duration. It is a 50% figure, so reliability at higher thresholds is much lower.

**Q: How fast is it growing?**
> About 7 months per doubling over 2019 to 2025, and faster recently (about 131 days since 2023 and 89 days since 2024 in Time Horizon 1.1, January 2026), with wide intervals and few human baselines for the longest tasks.

**Q: How do you quote a trend honestly?**
> Give the number, the date, the source and the interval, say how it was fitted (log-linear on which points), and label extrapolations as claims.

**Q: What is the state of the open vs closed race per the 2026 AI Index?**
> Closed models led by about 3.3 points on Arena as of March 2026 after the gap nearly closed in 2024; US and Chinese top models were within about 2.7 points.
