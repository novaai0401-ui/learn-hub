---
title: Why LLMs hallucinate
description: The mechanical causes of hallucination (the objective, rare facts, exposure bias, decoding, evaluation incentives), calibration measured with ECE, and the mitigations that work.
minutes: 15
objectives:
  - Explain hallucination as a consequence of next-token training and decoding
  - Measure calibration with expected calibration error
  - Pick mitigations for a given product and explain their limits
---

## Explain it like I'm 10

A hallucination is a model confidently saying something false or made up, like inventing a book that does not exist. It is not a random glitch; it follows from how models are trained and graded.

- The model learns what text **looks like**, not what is true. A made-up reference with a believable author and year looks like a real one.
- Facts seen only once in training are hard to remember.
- Tests usually give zero for "I don't know" but a chance of points for a guess, so models learn to always guess.
- Once a wrong token is picked, the model keeps building on it.

Analogy: a multiple-choice exam with no penalty for wrong answers. Guessing is always smart, even with no idea.

Tiny example: a model knows 60 out of 100 answers. If it guesses the other 40 and a quarter of the guesses are lucky, it scores 70 by guessing versus 60 by abstaining. If each wrong answer costs a point, guessing scores 40 and abstaining 60.

Fixes include looking things up in real documents, using tools like calculators, and rewarding honest "I don't know".

Words to know:
- **Hallucination**: fluent, confident output that is false or unsupported.
- **Calibration**: confidence matching reality; at 80 percent confidence, being right 80 percent of the time.
- **ECE (expected calibration error)**: the average gap between confidence and accuracy.
- **Abstain**: decline to answer.
- **RAG (retrieval-augmented generation)**: fetching relevant documents and answering from them.
- **Sycophancy**: telling people what they seem to want to hear.

## What it is

A hallucination is fluent, confident output that is unsupported or false: an invented citation, API, number or
event. Taxonomy: **intrinsic** (contradicts the provided source, e.g. a summary) and **extrinsic** (cannot be
verified from the source; for open questions, factually wrong).

## Causes, mechanically

1. **The objective rewards plausibility, not truth.** Next-token prediction learns what text *looks like*. A
   fabricated reference with a plausible author, title and year is high-likelihood text.
2. **Rare facts are poorly learned.** A fact seen once in pretraining (a person's birthday) is hard to store;
   Kalai et al. (OpenAI, 2025) argue that for facts appearing exactly once, the error rate is lower-bounded by that
   "singleton rate", so some hallucination is statistically inevitable for a calibrated base model.
3. **Evaluations reward guessing.** Benchmarks graded on accuracy give 0 for "I don't know" and some credit
   chance for guessing, so training and model selection push models to always answer.
4. **Knowledge cutoff and staleness.** The model cannot know post-cutoff events but has no built-in signal that a
   question is about them.
5. **Decoding**: sampling can pick a low-probability wrong token, after which the model conditions on its own
   error and continues confidently (exposure bias, "snowballing").
6. **Post-training effects**: SFT on answers the model does not actually know teaches it to produce confident
   answers beyond its knowledge; RLHF can reward assertive, pleasing answers (sycophancy).
7. **Context failures**: retrieved documents that are wrong, ignored, or lost in the middle of a long context.

## Calibration

A model is **calibrated** if, among answers given with confidence 0.8, 80% are correct. Pretrained base models are
often fairly well calibrated on multiple-choice log-probabilities; post-training (RLHF) tends to make them
overconfident. Expected calibration error bins predictions by confidence and averages |accuracy - confidence|
weighted by bin size.

```python run
import numpy as np
rng = np.random.default_rng(0)
conf = rng.uniform(0.5, 1.0, 2000)
correct_calibrated = rng.random(2000) < conf                  # P(correct) equals confidence
correct_overconf = rng.random(2000) < (conf - 0.5) * 0.6 + 0.5  # true accuracy lower than stated
def ece(conf, correct, bins=10):
    edges = np.linspace(0.5, 1.0, bins + 1); total = 0.0
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf >= lo) & (conf < hi) if hi < 1.0 else (conf >= lo) & (conf <= hi)
        if m.any():
            total += m.mean() * abs(correct[m].mean() - conf[m].mean())
    return total
print("ECE calibrated   :", round(ece(conf, correct_calibrated), 3))
print("ECE overconfident:", round(ece(conf, correct_overconf), 3))
```

## Mitigations

| Mitigation | Helps with | Limits |
|---|---|---|
| Retrieval-augmented generation with citations | missing, rare and fresh facts | retrieval misses, model may ignore or misread sources |
| Tool use (search, calculators, code execution, DB queries) | arithmetic, live data | tool errors, wrong tool calls |
| Abstention training and rewarding "I don't know" | guessing incentive | over-refusal |
| Lower temperature, constrained decoding for structured output | sampling errors, invalid JSON/APIs | does not add knowledge |
| Self-consistency, verification passes, LLM-as-judge with sources | inconsistent reasoning | cost, correlated errors |
| Grounded evaluation (faithfulness metrics, human review) | measuring the problem | needs reference data |

The interview point: hallucination is not a bug to patch in the weights; it follows from training a probabilistic
text model and grading it on accuracy. Systems reduce it by grounding, verification and incentives.

## Exercise: ECE by hand

Five predictions with confidences and correctness, two bins [0.5, 0.75) and [0.75, 1.0]. Print each bin's
accuracy and mean confidence (3 dp) and the ECE (4 dp).

```python exercise id=ece
import numpy as np
conf = np.array([0.6, 0.7, 0.8, 0.9, 0.95]); correct = np.array([1, 0, 1, 1, 0], float)
# TODO
print(0.0, 0.0, 0.0, 0.0, 0.0)
```

```text expect id=ece
0.5 0.65 0.667 0.883 0.19
```

```python solution id=ece
import numpy as np
conf = np.array([0.6, 0.7, 0.8, 0.9, 0.95]); correct = np.array([1, 0, 1, 1, 0], float)
lo = conf < 0.75; hi = ~lo
acc_lo, conf_lo = correct[lo].mean(), conf[lo].mean()
acc_hi, conf_hi = correct[hi].mean(), conf[hi].mean()
ece = lo.mean() * abs(acc_lo - conf_lo) + hi.mean() * abs(acc_hi - conf_hi)
print(round(acc_lo, 3), round(conf_lo, 3), round(acc_hi, 3), round(conf_hi, 3), round(float(ece), 4))
```

By hand: low bin accuracy 0.5 vs confidence 0.65 (gap 0.15, weight 0.4); high bin 0.667 vs 0.883 (gap 0.217,
weight 0.6); ECE = 0.06 + 0.13 = 0.19.

## Exercise: the guessing incentive

A model knows the answer to 60% of questions. On the rest, a guess is right with probability 0.25. Under plain
accuracy, compare always guessing with abstaining. Then under a scoring rule that gives +1 correct, -1 wrong, 0
abstain. Print the four expected scores (3 dp).

```python exercise id=guess
know, p_guess = 0.6, 0.25
# TODO
print(0.0, 0.0, 0.0, 0.0)
```

```text expect id=guess
0.7 0.6 0.4 0.6
```

```python solution id=guess
know, p_guess = 0.6, 0.25
acc_guess = know + (1 - know) * p_guess
acc_abstain = know
pen_guess = know + (1 - know) * (p_guess - (1 - p_guess))
pen_abstain = know
print(round(acc_guess, 3), round(acc_abstain, 3), round(pen_guess, 3), round(pen_abstain, 3))
```

Accuracy rewards guessing (0.7 vs 0.6); a penalty for wrong answers rewards abstaining (0.4 vs 0.6).

## Interview check

**Q: Why do LLMs hallucinate?**
> They are trained to produce likely text, not true text; rare facts are weakly stored; post-training and accuracy-based evals reward confident answers over abstaining; sampling can pick wrong tokens that the model then builds on; and they lack facts after their cutoff or outside their data.

**Q: Is hallucination fixable by more training?**
> Reducible, not eliminable. Bigger models and better data store more facts, and abstention-aware training and scoring reduce guessing, but some error on rarely-seen facts is statistically unavoidable for a calibrated generative model. Grounding is the practical fix.

**Q: How would you reduce hallucinations in a customer-support bot?**
> Ground answers in retrieved, versioned documents with citations; instruct and train it to say it does not know; use tools for account data; constrain outputs; evaluate faithfulness against sources on a labelled set; route low-confidence answers to humans.

**Q: What is calibration and how is RLHF related?**
> Confidence matching accuracy. Base models' token probabilities are often reasonably calibrated; RLHF commonly makes models overconfident because reward models prefer assertive answers.

**Q: Intrinsic vs extrinsic hallucination?**
> Intrinsic contradicts the given source (a summary stating the opposite of the document). Extrinsic adds information that the source cannot verify, which may or may not be true in the world.
