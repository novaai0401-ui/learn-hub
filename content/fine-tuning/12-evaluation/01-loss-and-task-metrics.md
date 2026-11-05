---
title: Held-out loss and task metrics
description: What validation loss and perplexity can and cannot tell you, and the task metrics used for fine-tuned models, exact match, token F1, accuracy on structured outputs and the unbiased pass@k estimator, implemented.
minutes: 15
objectives:
  - Use held-out loss and perplexity correctly (same tokenizer, same masking)
  - Implement exact match, token F1, JSON validity and pass@k
  - Pick metrics that reflect the product goal
---

## Explain it like I'm 10

After fine-tuning, how do you know it worked? Loss is a quick general number for how surprised the model is by correct answers. But the real question is whether it does the job well, so we also use task scores: exact matches, word overlap, valid JSON, or code that passes tests.

Think of a driving lesson. "How nervous did the learner look?" is like loss: useful, quick, but not the test. The driving test itself (did they park, stop at the light, signal) is the task metric. You need both, and the test is what decides.

Tiny example: the gold answer is "Paris, France" and the model says "Paris". Exact match gives 0. Token F1 sees one of two words shared and gives partial credit. For code: if 3 of 20 tries pass the tests, pass@1 is 3 divided by 20, which is 0.15.

Words to know:
- **Held-out loss**: the loss on examples not used for training.
- **Perplexity**: the exponential of the loss; only comparable with the same tokenizer and masking.
- **Exact match**: score 1 only if the answer equals the gold answer after tidying.
- **Token F1**: a partial-credit score based on shared words.
- **Precision / recall**: how many predicted items were right, and how many right items were found.
- **pass@k**: the chance that at least one of k code attempts passes the tests.

## Loss and perplexity

Held-out loss (mean token NLL on a validation split) is the cheapest signal and the first thing to watch for
over-fitting. Perplexity is `exp(loss)`. Caveats:

* Only comparable with the **same tokenizer** (different vocabularies split text differently) and the **same masking**
  (completion-only vs full sequence).
* Lower perplexity on reference answers is not the same as better answers: a preference-tuned model can have higher
  perplexity on SFT references and be preferred by users.
* Loss on the *new* task alone says nothing about forgetting; also track loss (or metrics) on a general set.

## Task metrics

| Task | Metric |
|---|---|
| classification, routing, extraction of a field | accuracy, precision/recall/F1 per class, confusion matrix |
| short-answer QA | exact match (after normalisation), token-level F1 |
| structured output | JSON parse rate, schema-valid rate, field-level accuracy |
| code | pass@k on unit tests |
| summarisation, open generation | LLM-as-judge with a rubric (next lesson), human eval; ROUGE/BLEU only as weak signals |
| tool calling | correct tool, valid arguments, end-to-end task success |

```python run
import re, json, string
from collections import Counter

def normalize(s):
    s = s.lower()
    s = "".join(c for c in s if c not in string.punctuation)
    s = re.sub(r"\b(a|an|the)\b", " ", s)
    return " ".join(s.split())

def exact_match(pred, gold):
    return float(normalize(pred) == normalize(gold))

def token_f1(pred, gold):
    p, g = normalize(pred).split(), normalize(gold).split()
    common = sum((Counter(p) & Counter(g)).values())
    if common == 0:
        return 0.0
    prec, rec = common / len(p), common / len(g)
    return 2 * prec * rec / (prec + rec)

def json_valid(s, required=("intent", "priority")):
    try:
        obj = json.loads(s)
    except json.JSONDecodeError:
        return 0.0
    return float(isinstance(obj, dict) and all(k in obj for k in required))

print(exact_match("The Eiffel Tower.", "eiffel tower"), round(token_f1("the tall Eiffel Tower in Paris", "Eiffel Tower"), 4))
print([json_valid(s) for s in ['{"intent": "refund", "priority": "high"}', '{"intent": "refund"}', "intent: refund"]])
```

## pass@k

Sample `n ≥ k` programs per problem, count `c` that pass the tests. The naive `1 − (1 − c/n)^k` is biased; the
**unbiased estimator** (Chen et al., 2021, Codex paper) is the probability that a random subset of `k` of the `n`
samples contains at least one correct one:

```
pass@k = 1 − C(n − c, k) / C(n, k)
```

Average it over problems.

## Exercise: pass@k

Implement `pass_at_k(n, c, k)` (return 1.0 when `n − c < k`) and print, rounded to 4 decimals, pass@1, pass@5 and pass@10
for a problem with `n = 20` samples of which `c = 3` pass, then the mean pass@1 over problems with `c = [0, 3, 20]` (n = 20).

```python exercise id=passk
from math import comb

def pass_at_k(n, c, k):
    # TODO
    return 0.0

print([round(pass_at_k(20, 3, k), 4) for k in (1, 5, 10)])
print(round(sum(pass_at_k(20, c, 1) for c in [0, 3, 20]) / 3, 4))
```

```text expect id=passk
[0.15, 0.6009, 0.8947]
0.3833
```

```python solution id=passk
from math import comb

def pass_at_k(n, c, k):
    if n - c < k:
        return 1.0
    return 1 - comb(n - c, k) / comb(n, k)

print([round(pass_at_k(20, 3, k), 4) for k in (1, 5, 10)])
print(round(sum(pass_at_k(20, c, 1) for c in [0, 3, 20]) / 3, 4))
```

Check pass@1 by hand: `1 − C(17,1)/C(20,1) = 1 − 17/20 = 0.15`, which is just `c/n`.

## Exercise: token F1 over a set

Compute the mean exact match and mean token F1 (4 decimals) of the predictions against the golds, using `normalize`
and `token_f1` as defined above (copy them).

```python exercise id=f1
import re, string
from collections import Counter
preds = ["Paris", "the river Thames", "Albert Einstein was born in Ulm", "1969"]
golds = ["Paris, France", "Thames", "Ulm", "1969"]
# TODO
print(0.0, 0.0)
```

```text expect id=f1
0.25 0.6548
```

```python solution id=f1
import re, string
from collections import Counter
preds = ["Paris", "the river Thames", "Albert Einstein was born in Ulm", "1969"]
golds = ["Paris, France", "Thames", "Ulm", "1969"]

def normalize(s):
    s = s.lower()
    s = "".join(c for c in s if c not in string.punctuation)
    s = re.sub(r"\b(a|an|the)\b", " ", s)
    return " ".join(s.split())

def token_f1(pred, gold):
    p, g = normalize(pred).split(), normalize(gold).split()
    common = sum((Counter(p) & Counter(g)).values())
    if common == 0:
        return 0.0
    prec, rec = common / len(p), common / len(g)
    return 2 * prec * rec / (prec + rec)

em = sum(normalize(p) == normalize(g) for p, g in zip(preds, golds)) / len(preds)
f1 = sum(token_f1(p, g) for p, g in zip(preds, golds)) / len(preds)
print(round(em, 4), round(f1, 4))
```

## Interview check

**Q: Can you compare the perplexity of a Llama fine-tune with a Qwen fine-tune?**
> Not directly: different tokenizers produce different numbers of tokens for the same text, so per-token perplexity is not comparable. Compare per-byte or per-word metrics, or better, task metrics on the same eval set.

**Q: Why is exact match too strict and how does token F1 help?**
> Exact match gives zero for "Paris, France" vs "Paris". Token F1 gives partial credit by overlap of normalised tokens. Both miss paraphrases ("Big Apple" vs "New York"), which is where model-based judging or answer normalisation by an LLM helps.

**Q: Why use the unbiased pass@k estimator?**
> Computing 1 − (1 − p̂)^k from the sample success rate is biased for small n. The combinatorial estimator 1 − C(n−c,k)/C(n,k) is unbiased for drawing k of n samples, which is why the Codex paper and code benchmarks use it with n much larger than k.

**Q: Validation loss went down 10 % but the product metric did not move. Why?**
> The loss may be dominated by easy tokens, the eval set may not represent production, or the metric depends on rare critical tokens (a number, a JSON key, a refusal decision). Use task metrics on representative data; loss is a training diagnostic.

**Q: What metrics would you use for a fine-tuned ticket router producing JSON?**
> JSON parse and schema-valid rates, per-field accuracy, macro F1 over routes (classes are imbalanced), confusion matrix for costly confusions, latency and cost per call, and a general regression check on the base capabilities you still need.
