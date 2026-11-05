---
title: Expert systems and the knowledge bottleneck
description: DENDRAL, MYCIN and XCON, a forward-chaining rule engine with certainty factors built from scratch, and why the boom ended.
minutes: 14
objectives:
  - Build a forward-chaining inference engine
  - Combine MYCIN-style certainty factors
  - Explain the knowledge-acquisition bottleneck and brittleness
---

## Explain it like I'm 10

Imagine writing down everything a doctor knows as little rules: "IF fever AND stiff neck THEN maybe
meningitis." Put hundreds of these rules in a computer and let it chain them together. That is an **expert system**.

**Example:** facts: fever, stiff neck. Rule 1 says "maybe meningitis". Rule 2 says "meningitis plus this germ test means
use medicine X". The computer follows the chain like dominoes and can show you each domino it knocked over.

The trouble: experts are busy, rules are hard to write down, and when something happens that no rule covers, the system
is lost. **Brittle** means it breaks easily outside what it was built for.

Now the full adult version.

## From general search to specialised knowledge

By the 1970s the lesson was that general reasoning is weak and **knowledge** is power (Edward Feigenbaum). Expert systems
encode a specialist's know-how as **if-then rules**, plus an inference engine that applies them.

| System | Years | Domain |
|---|---|---|
| DENDRAL | from 1965, Stanford | Inferring molecular structure from mass spectra |
| MYCIN | 1970s, Stanford | Diagnosing blood infections and recommending antibiotics, about 600 rules |
| XCON (R1) | from 1980, CMU and DEC | Configuring VAX computer orders; widely reported to save DEC tens of millions a year |

XCON's commercial success started the 1980s boom. Japan's Fifth Generation Computer project (1982 to 1992) and the US
Strategic Computing Initiative poured money in. Specialised Lisp machines sold to run these systems.

## Forward chaining

Start with facts, fire any rule whose conditions all hold, add its conclusion, repeat until nothing new appears.

```python run
rules = [
    ({"fever", "stiff_neck"}, "suspect_meningitis"),
    ({"suspect_meningitis", "gram_negative"}, "suspect_e_coli"),
    ({"suspect_e_coli"}, "recommend_antibiotic_x"),
    ({"cough"}, "suspect_cold"),
]

def forward_chain(facts):
    facts = set(facts)
    fired = True
    while fired:
        fired = False
        for cond, concl in rules:
            if cond <= facts and concl not in facts:
                print("fire:", sorted(cond), "->", concl)
                facts.add(concl)
                fired = True
    return facts

result = forward_chain({"fever", "stiff_neck", "gram_negative"})
print(sorted(result))
```

The trace is the selling point: an expert system can **explain** itself by printing the chain of rules. That is still
what regulators ask modern systems for.

## Certainty factors

MYCIN attached a certainty factor (CF) in [-1, 1] to rules. Two pieces of positive evidence for the same conclusion
combine as `cf = a + b * (1 - a)`, so confidence grows but never exceeds 1. It was a hack, not probability theory, and
it was later criticised for that. Bayesian networks (Judea Pearl, 1988) gave the principled version.

## Exercise: combine certainty factors

Write `combine(cfs)` that folds a list of positive CFs with `a + b * (1 - a)`, starting from 0, and print it rounded to 4.

```python exercise id=cf
def combine(cfs):
    total = 0.0
    # TODO
    return total

print(round(combine([0.6]), 4))
print(round(combine([0.6, 0.5]), 4))
print(round(combine([0.6, 0.5, 0.4]), 4))
```

```python solution id=cf
def combine(cfs):
    total = 0.0
    for b in cfs:
        total = total + b * (1 - total)
    return total

print(round(combine([0.6]), 4))
print(round(combine([0.6, 0.5]), 4))
print(round(combine([0.6, 0.5, 0.4]), 4))
```

```text expect id=cf
0.6
0.8
0.88
```

Check by hand: 0.6 then 0.6 + 0.5 x 0.4 = 0.8, then 0.8 + 0.4 x 0.2 = 0.88.

## Why the boom ended

1. **Knowledge-acquisition bottleneck**: rules had to be extracted from experts interview by interview. Slow and costly.
2. **Brittleness**: outside the rules, the system failed badly, with no graceful degradation and no common sense.
3. **Maintenance**: XCON grew to thousands of rules that interacted in ways nobody could track.
4. **Hardware**: in 1987 the Lisp-machine market collapsed as cheaper Sun workstations and PCs caught up.

The second AI winter followed. The lasting lesson, which the statistical era acted on: **learn the rules from data
instead of writing them by hand**. Rule engines did not die. They live on as business-rule engines and as guardrails around
LLMs ([guardrails](/learn/agents/10-safety/03-guardrails-and-output-validation)).

## Interview check

**Q: What is an expert system?**
> A knowledge base of if-then rules from a domain expert plus an inference engine (forward or backward chaining) that applies them, usually with an explanation facility.

**Q: Forward vs backward chaining?**
> Forward starts from facts and fires rules until nothing new is derived; good for monitoring and configuration (XCON). Backward starts from a goal and works back to the facts needed; good for diagnosis (MYCIN asked questions this way).

**Q: Why did expert systems fail commercially?**
> The knowledge-acquisition bottleneck, brittleness outside the rules, maintenance cost as rule sets grew, and the 1987 collapse of the Lisp-machine hardware market.

**Q: What were certainty factors and what replaced them?**
> MYCIN's ad hoc confidence numbers combined with a + b(1 - a). Bayesian networks replaced them with proper probability.

**Q: What survives from expert systems today?**
> Rule engines in business software, explainable decision traces, knowledge graphs, and deterministic guardrails around LLMs. Hybrid "neuro-symbolic" systems are an active research area.
