---
title: Top 20 questions
description: "The twenty questions you are most likely to get, each with a depth answer."
minutes: 25
objectives:
  - Answer the top twenty clearly and quickly
---

**1. How do you test an LLM app?** Layers: unit tests with a fake model for code; deterministic asserts on outputs; scored evals on a golden set; red team; production monitoring. Cheap first. (01/02)

**2. Why does classic testing fail?** Nondeterminism, no exact oracle, moving system, unbounded input. Replace booleans with rates, baselines and intervals, and keep hard booleans for safety. (01/01)

**3. What is a golden dataset and how do you build it?** Versioned inputs with references or criteria, from scrubbed production data, stratified with hard, unanswerable and incident cases, split dev and held-out. (02/01)

**4. What is eval-driven development?** Error analysis, a failing eval, a smallest change, full rerun, commit together. Watch for overfitting. (02/03)

**5. How do LLM judges work and fail?** A model grades on a rubric. Biases: leniency, position, length, self-preference, inconsistency. Binary rubrics, evidence first, validate against humans. (03/01, 03/02)

**6. How do you trust a judge's number?** Measure TPR and TNR, compute kappa, correct by theta = (obs + TNR - 1)/(TPR + TNR - 1), bootstrap all parts. (03/03)

**7. How many examples do you need?** Say the effect. n = z²p(1-p)/e²: 385 for +/-3 points at 90%. About 683 per arm for 90 to 85 unpaired at 80% power. Paired needs fewer. (04/03)

**8. Is a 2-point drop real?** Paired bootstrap or McNemar on the same cases, against a non-inferiority margin; pass, fail or inconclusive. (04/02, 04/04)

**9. Why not retry failed evals?** It inflates pass rates to 1-(1-p)^k. Estimate the rate instead. (01/01)

**10. How do you regression-test prompts and model upgrades?** Version everything, must-pass list, slices, paired compare, then shadow and canary. (05/01)

**11. How do you evaluate RAG?** Retrieval and generation apart: recall@k, faithfulness, relevance, context metrics, then a decision table. (05/02)

**12. How do you test agents?** Final state, invariants, ordered milestones, argument checks, fault injection, repeats. (05/03)

**13. How do you test prompt injection?** Payloads in each untrusted source, canaries, assert no side effects. Assume the model can be fooled, and test containment. (06/03)

**14. What is red teaming?** Goals crossed with strategies, graded, tracked as ASR, mapped to OWASP. A clean run gives a bound, not safety. (06/02)

**15. How do you test fairness?** Group metrics where a decision exists, counterfactual swaps for LLMs, choose metrics with stakeholders because they conflict. (06/04)

**16. What is metamorphic testing?** Relations between outputs when no oracle exists. Invariance is the equality case. (07/03)

**17. How do you detect drift?** PSI (effect size), KS (test), proxies for text, then investigate. (08/01)

**18. Shadow, canary, A/B?** Hidden, small exposure, causal comparison. Stub side effects in shadow. (08/03)

**19. How do you review AI-generated tests?** From spec, not code; break the code to see them fail; filters such as build, pass, repeat, add coverage; prefer mutation. (10/01, 10/04)

**20. What is the test oracle problem with AI code?** Code and tests share one reading of the task. Use independent oracles: human acceptance tests, properties, differential, hidden tests. (11/02)

## Follow-ups interviewers add

* **Q1:** "Which layer would you build first?" Unit tests with a fake, then 30 real cases and a must-pass list. Tracing comes with it, since you need traces for error analysis.
* **Q3:** "Synthetic data?" Useful to expand coverage, but reviewed, labelled as synthetic, and reported apart from real-traffic cases, as it tends to be easier.
* **Q6:** "TPR + TNR is 1.05?" The denominator is 0.05, so the estimate is almost pure noise. Fix the judge before correcting.
* **Q7:** "Budget allows 100 cases." Then state what it can detect (about +/-6 points at 90%), use pairing, and keep the rest for must-pass.
* **Q8:** "Is p below 0.05 enough?" No. Check the effect against the margin, and count how many comparisons you ran.
* **Q11:** "Faithful but wrong?" Faithfulness measures support by the context, not truth. A stale source gives a faithful wrong answer.
* **Q12:** "Why not exact trajectories?" They fail better paths. Keep them for regulated flows.
* **Q13:** "Can a filter solve injection?" No. Data and instructions share a channel, so limit what a fooled model can do.
* **Q17:** "How do you drift-test a provider's silent change?" A small fixed canary prompt set run on a schedule, comparing score and output distribution with a baseline.
* **Q19:** "Would you accept 90% AI-written tests?" The origin matters less than independent oracles and mutation score on critical code.
* **Q20:** "Who owns the oracle?" A person accountable for the requirement, even if an AI drafts the check.

## A self-score

```python run
ANSWERS = {"wilson": True, "rogan-gladen": True, "mcnemar": True, "psi": False, "metamorphic": True}
done = sum(ANSWERS.values())
print(f"{done}/{len(ANSWERS)} topics ready")
print("review:", [k for k, v in ANSWERS.items() if not v])
```

## Exercise: the numbers cheat sheet

```python exercise id=nums
# Print, each rounded to 4: retries green for p=.5,k=3; corrected for obs=.8,tpr=.9,tnr=.7;
# PSI for [0.5,0.5] -> [0.4,0.6]; rule-of-three upper bound for n=300.
import math
print(0)  # TODO
```
```python solution id=nums
import math
print(round(1 - 0.5 ** 3, 4))
print(round((0.8 + 0.7 - 1) / (0.9 + 0.7 - 1), 4))
print(round((0.4 - 0.5) * math.log(0.4 / 0.5) + (0.6 - 0.5) * math.log(0.6 / 0.5), 4))
print(round(3 / 300, 4))
```
```text expect id=nums
0.875
0.8333
0.0405
0.01
```

## Interview check

**Q: Give your one-minute summary of AI testing.**
> Test code with fakes, test behaviour with measured rates on a versioned dataset, calibrate judges, gate with statistics, treat safety as hard rules, watch production, feed failures back.

**Q: What metric do you start with?**
> One from error analysis, usually a binary criterion on the top failure category.

**Q: What is the most common mistake teams make?**
> Generic dashboards without reading outputs, or no human labels behind the judge.

**Q: What should never be averaged?**
> Must-pass safety rules and incidents.

**Q: What do you say when asked for 100% reliability?**
> State the measured rate and bound, then design containment and fallbacks for the rest.

