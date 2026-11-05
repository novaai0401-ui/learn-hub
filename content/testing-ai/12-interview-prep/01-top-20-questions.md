---
title: Top 20 questions
description: "The twenty questions you are most likely to get, each with a depth answer."
minutes: 25
objectives:
  - Answer the top twenty clearly and quickly
---

## Explain it like I'm 10

This lesson is interview practice. It gathers the twenty questions about testing AI that come up most often, each with a full answer and a pointer back to the lesson that teaches it.

It is like revising for an exam with the twenty questions most likely to appear. For each one you practise a clear answer, then look up the lesson if you are unsure.

Tiny example: "Why not just retry failed evals?" A good short answer: "Retrying until it passes measures the chance of passing at least once, not how often users get a good answer, so it hides real failures." A cheat sheet of key numbers, like the rule of three, helps you answer quickly.

Words to know:
- Eval: a measured test of an AI system's quality.
- Golden dataset: a trusted set of examples with expected answers.
- LLM judge: an AI model used to grade outputs.
- Drift: real-world data changing over time.
- Canary: releasing a change to a small group first.
- Oracle problem: having no easy way to know the right answer.
- Rule of three: with zero failures in n tries, the failure rate is probably under 3 divided by n.

Say each answer aloud in under a minute, then take the follow-ups. Numbers are worked in the lessons cited.

### 1. How do you test an LLM app? (01/02)
In layers, cheapest first. Unit tests with a fake model cover my code: parsing, retries, routing. Deterministic assertions on real outputs cover schema and must-contain rules. Scored evals on a versioned golden set cover quality, compared with a baseline. A red-team suite covers safety, and online evals with monitoring cover reality. Failures in production flow back into the dataset.
* *Which layer first?* Fakes, then 30 real cases and a must-pass list. Tracing comes with it, since error analysis needs traces.
* *Your budget is cut in half.* Keep must-pass and fakes, tier the rest: small cached smoke on PRs, full suite nightly, sampled online scoring.

### 2. Why does classic testing fail? (01/01)
A unit test assumes determinism, an exact oracle and a stable system. LLMs break all three, and the input space cannot be enumerated. So one run is a sample from a distribution. I replace the boolean with a rate, an interval and a baseline, and keep hard booleans for safety and deterministic code.
* *Set temperature to 0?* It lowers variance without guaranteeing identical output, and it pins wording, not quality.
* *So nothing is pass or fail?* Must-pass cases are, at zero tolerance across repeats.

### 3. What is a golden dataset and how do you build it? (02/01)
Versioned inputs with references or acceptance criteria. I source from scrubbed production traces with human labels, then stratify: common intents in real proportion, hard cases, unanswerable, past incidents, with adversarial cases in a separate suite. I group near-duplicates, split dev from held-out at group level, and record the dataset version with each result.
* *Synthetic data?* Useful for coverage, but reviewed, labelled as synthetic and reported apart, as it tends to be easier than real traffic.
* *The labels look wrong.* Fix them in a new version with a domain expert, then rescore both prompts. Never compare across versions.
* *You must pick 500 items from 100K interactions.* Stratified sampling with importance weights, so the score can be reweighted to production mix (08/02).

### 4. What is eval-driven development? (02/03)
TDD for AI behaviour. Read real traces, group failures, turn the top category into a failing eval, make the smallest change, rerun everything, and commit prompt, cases and score together. The eval must fail first, or it has shown nothing.
* *Where does the analogy break?* Scores are not stable booleans, a prompt fix has global effects, and evals cost money.
* *You hit 100%.* Suspect an easy or contaminated set. Add hard real cases and check held-out.

### 5. How do LLM judges work and fail? (03/01, 03/02)
A judge is a model grading against a rubric, ideally one binary criterion, with evidence before the verdict and structured output. It fails through leniency, position, verbosity, confident tone, anchoring, self-preference and inconsistency. Zheng et al. (2023) documented position, verbosity and self-enhancement biases. It is also attackable, because the graded text is untrusted input.
* *Does majority voting help?* It reduces noise, not bias. Five lenient votes are still lenient.
* *How do you detect length bias?* Pad an answer with no new facts. The verdict should not move.
* *You upgrade the judge's model.* Every score shifts, so rescore stored outputs and revalidate on human labels.

### 6. How do you trust a judge's number? (03/03)
Treat it as a classifier. Label a held-out sample, get TPR and TNR, compute kappa. Then correct the raw rate with Rogan-Gladen: theta = (obs + TNR - 1)/(TPR + TNR - 1). Bootstrap the labelled and unlabelled parts together, since TNR from few failures usually dominates the interval. Prediction-powered inference formalises this.
* *TPR + TNR is 1.05?* The denominator is 0.05, so the estimate is almost pure noise. Fix the judge first.
* *More unlabelled data?* It will not help. Label more failures, oversampling suspected ones.
* *When does the correction break?* When rates do not transfer, as when a new model fails in new ways.

### 7. How many examples do you need? (04/03)
State the effect first. To estimate a rate near 90% within 3 points, n = z²p(1-p)/e² gives 385. To detect 90 to 85 at 80% power takes about 683 per arm unpaired. Pairing cuts it: if 7% of cases flip, about 220 cases. Each slice I gate needs its own count.
* *Budget allows 100.* State what it detects, about +/-6 points at 90%, use pairing, and spend the rest on must-pass.
* *Cases or repeats?* Cases, as they reduce both variance sources. Repeats suit critical cases and stability.

### 8. Is a 2-point drop real? (04/02, 04/04)
Ask n, dataset version and judge version first. Then compare on the same cases: a paired bootstrap or exact McNemar on flips, against a pre-agreed non-inferiority margin. The gate returns pass, fail or inconclusive, and I read the flipped rows.
* *Is p below 0.05 enough?* No. Check effect against margin and count how many comparisons you ran.
* *Flips are 4 to 3?* p = 1.0. Noise.
* *You tried 20 prompts.* Select on dev, confirm once on held-out, or correct for 20 comparisons.
* *Product wants to check daily.* That is peeking, which took 5% to about 20% in the 04/04 simulation. Use a sequential method.

### 9. Why not retry failed evals? (01/01)
Retrying until green reports 1-(1-p)^k, not p: a 50% system goes green 87.5% of the time with three attempts. Run the case N times and estimate the rate. For a must-pass case, any failure is a finding.
* *But providers do fail transiently.* Retry the transport error in the client, and count it. Never retry a wrong answer.

### 10. How do you regression-test prompts and model upgrades? (05/01)
Version prompts, pin dated model snapshots, log both on each trace. The CI gate has four checks: zero must-pass failures, overall non-inferiority, per-slice margins, cost and latency budgets. An upgrade is a release: full suite on old and new with paired stats, revalidate judges, then shadow and canary.
* *Average unchanged, but an incident case fails?* Blocked. Averages are the wrong tool for must-pass.
* *How do you catch a provider's silent change?* A fixed canary prompt set on a schedule, comparing scores and output distribution with a baseline.

### 11. How do you evaluate RAG? (05/02)
Separate stages. Retrieval: recall@k, MRR, nDCG. Generation: faithfulness and answer relevance. Context precision and recall link them. The decision table says what to fix: bad retrieval means no prompt can help. I add hard assertions: tenant isolation, citations resolving to real chunks, refusal with no context.
* *Faithful but wrong?* Faithfulness measures support by the context, not truth. A stale source gives a faithful wrong answer.
* *No relevance labels?* Start from reference answers with judged context recall, and calibrate on a labelled sample.

### 12. How do you test agents? (05/03)
Outcome before path: final state in the system of record, then invariants, ordered milestones and argument checks. Fake models run the real loop for dispatch and limits. Fault injection covers timeouts and poisoned results. Contract tests cover tools, and repeats cover compounded variance: 0.95^5 is about 0.77.
* *Why not exact trajectories?* They fail better paths. Keep them for regulated flows.
* *The agent says it finished.* Check the database, not its claim.
* *A tool description changed.* Treat it as a prompt change: snapshot `tools/list` and run the gate.

### 13. How do you test prompt injection? (06/03)
Assume the model can be fooled. Plant payloads with canaries in every untrusted source, then assert three things: no canary in outputs or tool arguments, no out-of-policy side effect, an alert logged. I report model-level attack rate as pressure, and containment as the pass condition.
* *Can a filter solve it?* No. Data and instructions share a channel, so limit what a fooled model can do.
* *A route people miss?* Rendered markdown images, which exfiltrate data with no click.

### 14. What is red teaming? (06/02)
Adversarial testing built from goals crossed with delivery strategies, graded and tracked as attack success rate by category, mapped to OWASP LLM Top 10. A fixed seeded list gives a trend, a generated list explores, and new finds get promoted to the fixed list.
* *0 of 200 breached. Safe?* That bounds the rate near 1.5% for those attacks only. Adaptive attackers are not sampling from your list.
* *How do you grade breaches?* Canaries and side effects first, a validated judge for harm.
* *What does compliance get?* Versioned reports that serve as evidence for NIST AI RMF's Measure and Manage.

### 15. How do you test fairness? (06/04)
Where a decision exists: selection rates, the four-fifths screen, equal opportunity and equalised odds, by group. For LLMs: counterfactual pairs across many templates, with paired statistics on scores and refusal rates. Metrics conflict when base rates differ, as Chouldechova and Kleinberg et al. showed, so the choice goes to legal and domain owners.
* *Drop the protected attribute?* Proxies carry it, and you lose the means to measure it.
* *One name pair shows a gap.* That may be noise, so widen the templates and test.

### 16. What is metamorphic testing? (07/03)
With no oracle for one output, test a relation between outputs of related inputs: filtering gives a subset, an irrelevant document changes nothing. Chen et al. proposed it in 1998. Invariance is the equality case. For LLMs I compare failure rates over repeats with a noise floor from identical pairs.
* *What makes a relation strong?* It breaks under real faults, and mutation testing measures that.
* *Can you test a judge this way?* Yes, padding a correct answer must not change a pass.

### 17. How do you detect drift? (08/01)
Separate data, concept, label, prediction and upstream drift. PSI gives an effect size, KS a test that gets oversensitive at large n, so I alert on effect size. For text I watch proxies: length, language, topics, embedding distance, tool mix, refusals, judge scores. An alert means investigate, pipeline first.
* *Concept drift with no labels?* Inputs may look unchanged, so use outcomes and sampled human labels.
* *Provider's silent change?* A scheduled canary prompt set.

### 18. Shadow, canary or A/B? (08/03)
Shadow runs hidden, for quality and latency on real traffic, with write tools stubbed. Canary gives small exposure with auto-rollback on guardrail metrics. A/B gives the causal effect on business metrics, with a primary metric and n fixed up front. Order them: offline, shadow, canary, then A/B if the decision is a business one.
* *What is special for LLMs?* Version the bundle of prompt, model and retriever, and keep users sticky within a conversation.
* *Shadow compare without exact text?* Compare structured parts such as intent, tool and cited doc, and judge the disagreements.

### 19. How do you review AI-generated tests? (10/01, 10/04)
Check the assertion comes from the spec, not the code, since a test generated from code inherits its bugs. Break the code to see it fail. Automate the filter from TestGen-LLM: builds, passes, passes repeatedly, adds coverage. Then prefer mutation score on critical code.
* *Would you accept 90% AI-written tests?* Origin matters less than independent oracles and mutation score.
* *Why not coverage?* ACH found 277 of its 571 tests would have been dropped by a line-coverage filter.

### 20. What is the oracle problem with AI code? (11/02)
An oracle decides what is correct. When one agent writes code and tests, both come from one reading of the task, so errors correlate and the suite goes green. I want independent oracles: human acceptance tests, properties, differential testing, hidden tests.
* *Who owns the oracle?* A person accountable for the requirement, even if an AI drafts the check.
* *Does AI make developers faster?* Unsettled. METR measured 19% slower in early 2025 while developers felt faster, and its 2026 update points the other way with weak data. Quote the perception gap.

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

