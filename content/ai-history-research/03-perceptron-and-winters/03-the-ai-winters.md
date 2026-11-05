---
title: The two AI winters
description: ALPAC, Lighthill and the DARPA cuts; the Lisp-machine crash; and a small model of the hype cycle you can use to reason about today.
minutes: 12
objectives:
  - Give dates and causes for both winters
  - Explain the expectation gap with a simple model
  - Compare past winters with the current funding situation
---

## Explain it like I'm 10

An **AI winter** is a time when people stop believing in AI and stop paying for it. It happens when people
are promised a flying car and get a skateboard. The skateboard is fine, but they feel cheated, so they stop giving money.
It has happened twice: around 1974 to 1980 and around 1987 to 1993.

**Example:** in the 1960s experts said computers would translate Russian into English in a few years. A 1966 report
(**ALPAC**) found they were worse and more expensive than human translators, and the money stopped.

The **expectation gap** is the distance between what was promised and what was delivered. The bigger the gap, the colder
the winter.

Now the full adult version.

## Winter one: about 1974 to 1980

| Event | Year | Effect |
|---|---|---|
| ALPAC report (US) | 1966 | Found machine translation slower, less accurate and costlier than human translation; US MT funding was cut |
| *Perceptrons* | 1969 | Neural-net research lost momentum |
| Lighthill report (UK) | 1973 | Criticised the failure to meet "grandiose objectives" and the combinatorial explosion; UK AI funding was cut back to a few universities |
| Mansfield Amendment and DARPA changes (US) | 1969 to 1974 | Funding shifted to mission-oriented, short-term projects; open-ended AI research was cut |

## Winter two: about 1987 to 1993

| Event | Year | Effect |
|---|---|---|
| Lisp-machine market collapse | 1987 | Cheaper workstations from Sun and others, and PCs, overtook specialised hardware |
| Expert-system upkeep | late 1980s | Brittle and costly to maintain; many deployments were abandoned |
| Strategic Computing Initiative cuts | late 1980s | DARPA scaled back AI funding |
| Fifth Generation project ends | 1992 | Japan's 10-year effort did not meet its goals |

Researchers responded by renaming their work: "machine learning", "informatics", "knowledge-based systems". The term "AI"
was something to avoid on grant applications well into the 1990s.

## A model of the expectation gap

A winter happens when promises run far ahead of delivered capability. A toy model: expectation grows quickly, capability
grows slowly, and funding falls once the gap gets too large.

```python run
expect, capability = 1.0, 1.0
funding = 100
for year in range(1956, 1978, 2):
    gap = expect - capability
    status = "WINTER" if gap > 3 else "boom"
    if status == "WINTER":
        funding = int(funding * 0.5)
    print(year, f"expectation={expect:.1f} capability={capability:.1f} gap={gap:.1f} funding={funding} {status}")
    expect *= 1.3
    capability *= 1.08
```

It is a cartoon, but it shows the point: a winter is driven by the **gap**, not by a lack of progress. Capability kept
rising through both winters.

## Is this time different?

Arguments heard in 2026 that it is: AI products earn real revenue (chat assistants, coding agents, enterprise APIs), the
tools are useful to millions of daily users, and progress comes from scaling that has kept working for years.
Arguments for caution: capital spending on data centres far exceeds current AI revenue, benchmark progress does not always
carry over into reliable products, and several companies' valuations assume growth that has not been shown yet.

**Level: claim** on both sides. Nobody knows. In an interview, give both sides, name the signal you would watch (for example,
revenue against capital spending, or real adoption figures), and do not predict a date.

## Exercise: find the winter

Using the same toy model, write `first_winter(growth_expect, growth_cap, threshold)` that returns the first year (stepping
by 2 from 1956) in which the gap is greater than `threshold`, or `None` if it never happens before 2000.

```python exercise id=winter-year
def first_winter(growth_expect, growth_cap, threshold):
    expect, capability = 1.0, 1.0
    for year in range(1956, 2000, 2):
        # TODO: return year if the gap exceeds threshold, then grow both
        pass
    return None

print(first_winter(1.3, 1.08, 3))
print(first_winter(1.2, 1.08, 3))
print(first_winter(1.1, 1.1, 3))
```

```python solution id=winter-year
def first_winter(growth_expect, growth_cap, threshold):
    expect, capability = 1.0, 1.0
    for year in range(1956, 2000, 2):
        if expect - capability > threshold:
            return year
        expect *= growth_expect
        capability *= growth_cap
    return None

print(first_winter(1.3, 1.08, 3))
print(first_winter(1.2, 1.08, 3))
print(first_winter(1.1, 1.1, 3))
```

```text expect id=winter-year
1968
1974
None
```

When expectation and capability grow at the same rate, the gap stays zero and there is no winter. Honest communication
is the cheapest form of winter insurance.

## Interview check

**Q: What was the Lighthill report?**
> A 1973 review for the UK Science Research Council by James Lighthill. It concluded AI had failed its grand objectives, cited the combinatorial explosion, and led to deep cuts in UK AI funding.

**Q: What was the ALPAC report?**
> A 1966 US report on machine translation that found it worse and costlier than human translation, which ended most US MT funding for years.

**Q: What caused the second winter?**
> The collapse of the Lisp-machine market in 1987, the cost and brittleness of expert systems, DARPA's Strategic Computing cuts, and the end of Japan's Fifth Generation project.

**Q: What actually drives an AI winter?**
> The gap between promised and delivered capability, which triggers funding cuts. Progress often continues; expectations collapse.

**Q: Could there be a third winter?**
> Possible but uncertain. Today's systems have real revenue, unlike before, but capital spending far exceeds that revenue. I would watch revenue against spending and real adoption rather than predict.
