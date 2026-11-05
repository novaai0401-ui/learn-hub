---
title: The evolving tester role
description: "A clear split of established, emerging and speculative practice, and the skills that hold value."
minutes: 11
objectives:
  - Separate established practice from emerging claims
  - Name skills that gain value
  - Answer "will AI replace testers?" honestly
---

## Explain it like I'm 10

AI is changing what testers do. Some changes are proven, some are just starting, and some are guesses about the future. This lesson sorts which is which, and lists the skills that stay valuable whatever happens.

It is like weather forecasts. "It is raining now" is established. "It will probably rain this afternoon" is emerging. "Next year will be the wettest ever" is speculative. A good tester labels each claim honestly.

Tiny example: "AI can draft unit tests that need review" is established. "AI agents run whole test suites unsupervised" is emerging. "Testers will no longer be needed" is speculative. Skills like deciding what to test, judging risk and designing oracles stay valuable either way.

Words to know:
- Established practice: widely used, with good evidence.
- Emerging practice: being tried, with early evidence.
- Speculative: predicted but not yet shown.
- Test strategy: the plan for what to test and how.
- Risk: how likely and how bad a failure would be.
- Oracle design: deciding how to tell whether a result is right.

## What is known and what is not

| Status | Practice |
|---|---|
| **Established** | Offline evals, golden sets, judges with calibration, CI gates, tracing, red teaming, shadow and canary, property and mutation testing, AI assistance with human review, deterministic tests run in CI |
| **Emerging** (real deployments, limited evidence) | Playwright agents, LLM-targeted mutation, agents repairing flaky tests, AI code review, user simulators, autonomous exploratory testing |
| **Speculative** | Fully autonomous QA with no human oracle, AI proving correctness of general software, self-maintaining suites at scale |

Check a claim by asking: who measured it, on what, compared with what? Vendor case studies are weak evidence.

## What shifts

Effort moves from writing test code towards deciding what should be true, designing oracles, and judging evidence.

* **Gains value:** risk analysis, domain knowledge, oracle design, statistics, exploratory thinking, data skills, security mindset, reviewing AI work.
* **Loses value:** hand-writing boilerplate scripts, maintaining selectors, mechanical test-case documents.
* **New work:** eval engineering, dataset curation, red teaming, agent guardrails.

## A scoring aid

```python run
CLAIMS = [
    ("Paper with control group, replicated", {"measured": 1, "control": 1, "independent": 1}),
    ("Single-company report with numbers", {"measured": 1, "control": 0, "independent": 0}),
    ("Vendor: 10x faster testing", {"measured": 0, "control": 0, "independent": 0}),
]

def status(e):
    s = sum(e.values())
    return "established" if s == 3 else "emerging" if s >= 1 else "unproven"

for c, e in CLAIMS:
    print(status(e), "-", c)
```

## Exercise: classify practice

```python exercise id=role
# Given a task's flags, return who does it:
# "human" if high_risk and not reversible; "ai+review" if needs_judgement or high_risk;
# else "ai".
def owner(high_risk, reversible, needs_judgement):
    return ""  # TODO

print(owner(True, False, False))
print(owner(True, True, False))
print(owner(False, True, True))
print(owner(False, True, False))
```
```python solution id=role
def owner(high_risk, reversible, needs_judgement):
    if high_risk and not reversible:
        return "human"
    return "ai+review" if needs_judgement or high_risk else "ai"

print(owner(True, False, False))
print(owner(True, True, False))
print(owner(False, True, True))
print(owner(False, True, False))
```
```text expect id=role
human
ai+review
ai+review
ai
```

## Interview check

**Q: Will AI replace testers?**
> It replaces parts of the work, like boilerplate scripts. Someone still has to decide what is correct and own risk. The role shifts toward oracles, risk and evaluation.

**Q: What is established today in AI-assisted testing?**
> Assisted test writing with review, and evals with CI gates. Fully autonomous QA is not.

**Q: What would you assess in a vendor's claim?**
> The baseline, sample, who measured, escaped defect rates, false greens and maintenance cost.

**Q: How do you measure AI testing's value?**
> Escaped defects, mutation score, time to feedback, flake rate, review load. Not test count.

**Q: What would you tell a QA engineer to learn?**
> Statistics for evals, Python, LLM failure modes, red teaming, and how to review agents' work.

