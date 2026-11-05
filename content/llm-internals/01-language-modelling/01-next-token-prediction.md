---
title: Language modelling is next-token prediction
description: What a language model computes, the chain rule of probability, why one objective gives you a chatbot, and how loss relates to probability.
minutes: 12
objectives:
  - State what a language model estimates and how the chain rule factorises it
  - Compute a sequence's log-probability and the average cross-entropy loss
  - Explain autoregressive generation and teacher forcing
---

## Explain it like I'm 10

A language model is a guessing machine for words. Show it the start of a sentence and it says how likely each next word is. Add a likely one and ask again: that is how a chatbot writes an answer, one piece at a time.

Think of friends taking turns adding one word to a story. A good player must understand the story to pick a fitting word. Mastering "what comes next?" quietly teaches grammar, facts and how people talk.

Tiny example: after "the cat", the model might say "sat" 50 percent, "ran" 30 percent, "is" 20 percent. If the real word was "sat", we score the model by the chance it gave "sat". More chance means a smaller penalty.

Words to know:
- **Token**: one small piece of text the model reads, like a word or part of a word.
- **Probability**: a number from 0 to 1 saying how likely something is.
- **Logits**: raw scores for each possible next token before they become probabilities.
- **Softmax**: the step that turns raw scores into probabilities that add up to 1.
- **Loss (cross-entropy)**: the penalty for giving the true next token low probability; training makes it small.
- **Perplexity**: roughly how many tokens the model is torn between at each step; lower is better.
- **Teacher forcing**: in training, the model sees the real earlier text, not its own guesses.
- **Autoregressive**: generating by feeding each new token back in to predict the next one.

## What a language model is

A language model (LM) is a probability distribution over sequences of tokens. Every modern LLM (GPT, Llama,
Claude, Gemini) uses the same factorisation, the **chain rule of probability**:

```text
P(x1, x2, ..., xn) = P(x1) * P(x2 | x1) * P(x3 | x1, x2) * ... * P(xn | x1..x(n-1))
```

Nothing is approximated yet: this identity is exact. The modelling choice is *how* you estimate each factor
`P(next | context)`. A bigram model looks at one previous token, an n-gram model at n-1, a transformer at up to
its whole context window. The network outputs a vector of **logits**, one per vocabulary item, and softmax turns
them into the next-token distribution.

Training minimises the **negative log-likelihood** of real text, averaged over positions. That is exactly the
cross-entropy between the one-hot "true next token" and the predicted distribution:

```text
loss = -(1/n) * sum_t log P(x_t | x_<t)
```

Two reference points: a model that predicts uniformly over a vocabulary of size V has loss `ln V`
(for V = 50,257, GPT-2's vocabulary, that is 10.82 nats). A perfect model has loss 0. `exp(loss)` is the
**perplexity**: the effective number of tokens the model is choosing between at each step.

```python run
import math
# a toy model's predicted probability of each actual next token in "the cat sat"
probs = {"the": 0.10, "cat": 0.20, "sat": 0.50}
logp = sum(math.log(p) for p in probs.values())
print("P(sequence) =", round(math.exp(logp), 4))
loss = -logp / len(probs)
print("mean NLL (nats) =", round(loss, 4))
print("perplexity =", round(math.exp(loss), 4))
print("uniform baseline over 50257 tokens:", round(math.log(50257), 4))
```

Note the arithmetic happens in **log space**. Multiplying thousands of probabilities below 1 underflows float64
to 0; summing logs never does.

## Why one objective is so powerful

To predict the next token of a physics textbook well you need physics; of Python code, Python semantics; of a
dialogue, a model of the speakers. Next-token prediction is a single **self-supervised** objective (labels come
free from the text itself) whose optimum requires modelling everything that makes text predictable. Chat
behaviour comes later from post-training (SFT, RLHF/DPO), covered in the next AI track.

## Teacher forcing and autoregressive generation

* **Training (teacher forcing):** feed the true sequence and predict the next token at *every* position in
  parallel. A sequence of T tokens yields T training examples in one forward pass. A causal mask (module 04)
  stops position t from seeing t+1.
* **Generation (autoregressive):** feed the prompt, pick one token, append it, repeat. Each step depends on the
  model's own previous outputs, so errors can compound (exposure bias).

```python run
# autoregressive loop with a hand-written "model": a lookup table of next-token distributions
table = {"<s>": {"the": 1.0}, "the": {"cat": 0.6, "dog": 0.4}, "cat": {"sat": 1.0},
         "dog": {"ran": 1.0}, "sat": {"</s>": 1.0}, "ran": {"</s>": 1.0}}
seq = ["<s>"]
while seq[-1] != "</s>":
    dist = table[seq[-1]]
    seq.append(max(dist, key=dist.get))      # greedy: take the most likely token
print(" ".join(seq))
```

The same loop in Hugging Face Transformers (static, needs torch and a download):

```python
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2")
ids = tok("The cat", return_tensors="pt").input_ids
out = model(ids, labels=ids)          # labels are shifted internally: teacher-forced loss
print(out.loss)                        # mean cross-entropy in nats
gen = model.generate(ids, max_new_tokens=10, do_sample=False)   # greedy autoregressive loop
print(tok.decode(gen[0]))
```

## Exercise: score a sequence

Given per-step probabilities of the true tokens, print the mean cross-entropy (nats, 4 dp) and the perplexity
(4 dp).

```python exercise id=score
import math
p_true = [0.5, 0.25, 0.125, 0.5]
# TODO: mean negative log-likelihood and perplexity
loss = 0.0
print(round(loss, 4), round(math.exp(loss), 4))
```

```text expect id=score
1.213 3.3636
```

```python solution id=score
import math
p_true = [0.5, 0.25, 0.125, 0.5]
loss = -sum(math.log(p) for p in p_true) / len(p_true)
print(round(loss, 4), round(math.exp(loss), 4))
```

Check by hand: the negative logs sum to ln2 x (1+2+3+1) = 7 ln2; divided by 4 that is 1.75 ln2 = 1.2130, and the
perplexity is 2^1.75 = 3.3636.

## Interview check

**Q: What exactly does a language model estimate?**
> A distribution over token sequences, factorised by the chain rule into next-token conditionals P(x_t | x_<t). The network outputs logits over the vocabulary at each position; softmax gives the conditional distribution.

**Q: What is the training loss of an LLM and why that one?**
> Average cross-entropy (negative log-likelihood) of the true next token. Minimising it is maximum likelihood estimation, it is a proper scoring rule (it rewards calibrated probabilities), and its exponent is perplexity.

**Q: What loss should a freshly initialised model with a 50k vocabulary show, and why check it?**
> About ln(50257) = 10.8 nats, because its predictions are near-uniform. A first loss far above that means the initialisation is wrong (logits too large, confidently wrong).

**Q: What is teacher forcing?**
> Feeding the ground-truth prefix during training and predicting all next tokens in parallel, rather than feeding the model's own samples. It makes training parallel over positions; the cost is a train/test mismatch called exposure bias.

**Q: How does a base model become a chatbot?**
> Pretraining gives a next-token predictor over web-scale text. Post-training (supervised fine-tuning on dialogues, then preference optimisation such as RLHF or DPO) shapes it into an assistant. The objective at inference is unchanged: it still predicts the next token.
