---
title: Synthetic data, contamination and licensing
description: Generating training data with stronger models (self-instruct, distillation, rejection sampling), detecting benchmark contamination with n-gram overlap, and the licence and privacy questions you must answer.
minutes: 15
objectives:
  - Describe self-instruct, distillation-style generation and rejection sampling
  - Implement an n-gram contamination check against an eval set
  - List the licensing and privacy checks for training data
---

## Explain it like I'm 10

Much training data today is written by other AI models, called synthetic data. It is fast and cheap, but it brings three worries: the copy might pick up the teacher's mistakes, test questions might sneak into training, and you might not be allowed to use the data at all.

Think of a student preparing for an exam with practice sheets written by an older student. Helpful, but if the older student had seen the real exam paper and copied questions onto the sheets, a great score would only prove memory, not skill. And if the sheets came from a book that says "not for classroom use", you cannot hand them out.

Tiny example: a test question is "What colour is a ripe banana usually?" If a training row contains the same run of six words, we flag it and drop it.

Words to know:
- **Synthetic data**: training examples written or judged by a model.
- **Teacher model**: the stronger model whose answers are used to train a smaller one.
- **Rejection sampling**: generate several answers and keep only the ones a checker approves.
- **Model collapse**: losing variety when models train again and again on model-made data.
- **Contamination**: test or benchmark questions present in training data.
- **Licence**: the legal terms saying how data or a model may be used.
- **PII**: personal information such as names, emails or phone numbers.

## Synthetic data

Most modern SFT and preference data is at least partly **synthetic**: written or judged by a model.

| Method | How |
|---|---|
| **Self-instruct** (Wang et al., 2022) | seed tasks → model writes new instructions → model answers → filter by heuristics and similarity |
| **Distillation from a stronger model** | send real or synthetic prompts to a large "teacher" model and train the small model on its answers |
| **Evol-Instruct** (WizardLM) | ask a model to rewrite instructions to be harder, more constrained or more specific |
| **Rejection sampling / best-of-n** | sample n answers, keep those that pass a verifier (unit tests, a reward model, a judge) |
| **Persona-driven generation** | condition prompts on many personas to increase diversity |
| **Preference synthesis** | sample two answers, have a judge pick the better one (RLAIF, module 9) |

Risks: **model collapse** when models train recursively on their own outputs (diversity shrinks, tails vanish),
inherited errors and biases of the teacher, low diversity (many near-duplicates; dedup again), and licence
terms of the teacher model.

```python run
# Rejection sampling with a verifier: keep only answers that pass. Deterministic fake "model".
import random
random.seed(0)

def fake_model(a, b):
    # a weak arithmetic model: right about 60% of the time
    return a * b if random.random() < 0.6 else a * b + random.choice([-10, -1, 1, 10])

kept, tried = [], 0
for a, b in [(12, 7), (23, 4), (9, 9), (15, 15), (31, 3)]:
    for attempt in range(4):                  # best-of-4
        tried += 1
        ans = fake_model(a, b)
        if ans == a * b:                      # verifiable check
            kept.append({"prompt": f"{a}*{b}=", "completion": str(ans)})
            break
print(f"kept {len(kept)} of 5 prompts after {tried} samples")
print(kept[:2])
```

## Contamination

**Contamination** means eval or benchmark items (or close paraphrases) are in the training data, so scores
measure memorisation. It happens easily with web-scraped or synthetic data, because benchmarks are on the web
and teacher models may have memorised them. A standard check (used in the GPT-3 and Llama reports) is **n-gram
overlap**: flag a training row if it shares any long n-gram (8 to 13 words) with an eval item.

```python run
def ngrams(text, n):
    w = text.lower().split()
    return {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}

eval_set = ["natalia sold clips to 48 of her friends in april and then she sold half as many clips in may",
            "a robe takes 2 bolts of blue fiber and half that much white fiber"]
train = ["write a poem about clips and friends",
         "natalia sold clips to 48 of her friends in april and then she sold half as many in may how many",
         "a robe takes two bolts of blue fiber",
         "the robe takes 2 bolts of blue fiber and half that much white fiber how many bolts in total"]
N = 8
eval_grams = set().union(*(ngrams(e, N) for e in eval_set))
for i, t in enumerate(train):
    hits = len(ngrams(t, N) & eval_grams)
    print(i, "CONTAMINATED" if hits else "clean", hits)
```

Mitigations: decontaminate training data against every eval you report; keep a private, never-published eval
set; use dynamic or post-cutoff benchmarks (for example LiveBench, LiveCodeBench); report contamination checks.

## Licensing and privacy

Before training, answer for **every** data source:

* **Licence of the data**: CC-BY (attribution), CC-BY-SA (share-alike), CC-BY-NC (non-commercial: blocks most
  product use), proprietary customer data (contract terms, consent).
* **Terms of the teacher model**: many API and model licences restrict using outputs to train competing
  models; check the provider's terms and the open model's licence (for example the Llama licences have their own
  acceptable-use and naming terms).
* **Licence of the base model**: Apache-2.0 and MIT are permissive; others restrict use, user counts or naming of derivatives.
* **PII and secrets**: scrub names, emails, phone numbers, keys; fine-tuned models can regurgitate training data verbatim.
* **Right to deletion**: if a user asks to be forgotten, can you retrain? Keep data lineage so you know which models saw which rows.

## Exercise: decontaminate

Return the training rows that share **no** 6-gram with any eval item.

```python exercise id=decon
def ngrams(text, n):
    w = text.lower().split()
    return {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}

eval_set = ["what is the capital city of the country of france", "list three prime numbers greater than ten"]
train = ["what is the capital city of the country of spain",
         "name the capital city of the country of france please",
         "list three prime numbers greater than ten and less than twenty",
         "list two even numbers"]
clean = []
# TODO
print(clean)
```

```text expect id=decon
['list two even numbers']
```

```python solution id=decon
def ngrams(text, n):
    w = text.lower().split()
    return {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}

eval_set = ["what is the capital city of the country of france", "list three prime numbers greater than ten"]
train = ["what is the capital city of the country of spain",
         "name the capital city of the country of france please",
         "list three prime numbers greater than ten and less than twenty",
         "list two even numbers"]
grams = set().union(*(ngrams(e, 6) for e in eval_set))
clean = [t for t in train if not (ngrams(t, 6) & grams)]
print(clean)
```

## Interview check

**Q: Your fine-tuned model scores 92% on a public benchmark but disappoints users. What do you suspect?**
> Contamination (benchmark items or paraphrases in the training data, often via synthetic data from a teacher that memorised them) or a benchmark that does not match the product task. Run an n-gram/embedding overlap check, evaluate on a private held-out set built from real traffic.

**Q: What is model collapse?**
> Degradation when models are trained repeatedly on model-generated data: rare patterns disappear, outputs become more homogeneous and errors compound. Mitigate by keeping real human data in the mix, filtering and deduplicating synthetic data, and increasing diversity (personas, seeds, temperature).

**Q: Why is rejection sampling a good way to make synthetic data?**
> It keeps only outputs that pass a verifier, so correctness is checked rather than assumed. It is the basis of rejection-sampling fine-tuning (RFT / STaR) for maths and code, and it produces chosen/rejected pairs for free.

**Q: What licensing checks do you do before fine-tuning?**
> Base model licence (commercial use, naming), data licences (NC, SA), teacher model terms for synthetic data, customer contracts and consent for proprietary data, and PII scrubbing. Record lineage so you can answer audits and deletion requests.

**Q: How long should the n-gram be in a contamination check?**
> Long enough to avoid false positives from common phrases: 8 to 13 words is typical (GPT-3 used 13-grams). Shorter n-grams over-flag; embedding similarity catches paraphrases that n-grams miss.
