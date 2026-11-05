---
title: Top 20 questions on AI history and trends
description: The twenty questions you are most likely to get, each with a depth answer and the follow-ups, plus a self-quiz on the dates.
minutes: 30
objectives:
  - Answer the top twenty clearly in under a minute each
  - Handle the follow-ups with evidence levels
  - Get the key dates right
---

## Explain it like I'm 10

This is practice for the big test. Each question below is one an interviewer is likely to ask. Read the answer, then
cover it and say it out loud in your own words, in less than a minute, like explaining it to a friend. The little
questions under each one are what the interviewer asks next to see if you really understand.

Now the full adult version. Lesson references are module/lesson in this track.

### 1. Give me a one-minute history of AI. (01/01)
Symbolic AI from Dartmouth 1956 treated intelligence as search and logic; it hit the combinatorial explosion and the
first winter in the 1970s. Expert systems boomed in the 1980s and collapsed in 1987. Statistical ML (SVMs, n-grams,
boosting) learned from data in the 1990s and 2000s. Deep learning won from 2012 with ImageNet, GPUs and ReLU. The
Transformer (2017) enabled pretrained foundation models: BERT and GPT (2018), scaling laws (2020), RLHF and ChatGPT
(2022), then open weights, multimodal, reasoning models (2024 onward), and agents with MCP.
* *What is the common thread?* Each era ended at a scaling limit (rules, features, sequential compute), and the next got around it.

### 2. Why did neural networks fail in the 1960s and succeed in 2012? (03/02, 06/01)
Single-layer perceptrons cannot represent XOR, and there was no way to train hidden layers. Backprop (1986) fixed
training, but data and compute were too small and deep sigmoid nets had vanishing gradients. By 2012 ImageNet, GPUs and
ReLU and dropout made deep CNNs work.
* *What was really new in 2012?* Mostly scale and engineering; the algorithms were from the 1980s and 1990s.

### 3. What were the AI winters? (03/03)
1974 to 1980 after the Lighthill report, ALPAC and DARPA cuts; 1987 to 1993 after the Lisp-machine collapse and
expert-system brittleness. Both were driven by the gap between promises and delivery.
* *Will there be another?* Unknown; today has real revenue but capital spending far ahead of it. Name the signal, do not predict.

### 4. Explain backprop and who invented it. (04/01)
Reverse-mode autodiff applies the chain rule backwards, reusing upstream gradients, so all gradients cost about one extra
forward pass. Linnainmaa 1970, Werbos 1974, popularised by Rumelhart, Hinton and Williams 1986.
* *Why not finite differences?* One pass per parameter: impossible for billions.

### 5. What is the vanishing gradient and how was it fixed? (04/03)
Products of many Jacobians with norm below 1 shrink exponentially. Fixes: LSTM's additive cell (1997), ReLU, careful
initialisation, normalisation, and residual connections (2015).
* *Exploding?* Clip gradients.

### 6. Why did SVMs dominate the 1990s and lose later? (05/01)
Convex training, margin theory and the kernel trick gave strong results on small data. Kernel methods scale roughly
quadratically in examples and need chosen features; deep nets scale with SGD and learn features.

### 7. n-gram vs neural language model? (05/02, 06/03)
Both predict the next token. n-grams count contexts and cannot generalise between similar words; neural LMs share
statistics through embeddings (Bengio 2003), so they assign sensible probability to unseen combinations.
* *Measure?* Perplexity on held-out text with the same tokeniser.

### 8. What did word2vec contribute? (06/02)
Fast, scalable embeddings (skip-gram with negative sampling, 2013) showing linear semantic structure. Limit: one static
vector per word.

### 9. What problem did attention solve? (07/01, 07/02)
Seq2seq squeezed the input into one vector; attention let the decoder take a fresh weighted mix of all encoder states at
each step (Bahdanau 2014).

### 10. Why did the Transformer win? (07/03)
Self-attention parallelises over the sequence and gives path length 1 between tokens; that unlocked GPU-scale training.
Cost: quadratic attention.
* *Why scale by sqrt(d)?* Dot-product variance grows with d and saturates softmax.

### 11. BERT vs GPT? (08/01)
Masked encoder for understanding and embeddings; causal decoder for generation. Decoder-only won through simplicity,
signal at every position and emergent in-context learning at scale.

### 12. What are scaling laws and what did Chinchilla change? (08/02)
Loss follows power laws in parameters, data and compute. Chinchilla: scale both equally, about 20 tokens per parameter;
GPT-3 was undertrained. Today models train far past that because inference dominates cost.
* *C = 6ND?* About 6 FLOPs per parameter per token for training.

### 13. Explain RLHF. (08/03)
SFT, a Bradley-Terry reward model on human preferences, PPO with a KL penalty. DPO later removed the RL loop.
* *Why KL?* Prevent reward hacking and drift.

### 14. Why was ChatGPT such a big deal? (08/03)
Science largely existed (InstructGPT); the breakthrough was a free, usable chat product that drove mass adoption and
investment.

### 15. What are reasoning models and test-time compute? (09/01)
Models trained with RL on verifiable tasks to produce long chains of thought; accuracy rises with thinking tokens and
samples. o1 (September 2024), DeepSeek-R1 (January 2025).
* *Is the chain faithful?* Not reliably.

### 16. What is RLVR and GRPO? (09/02)
RL with programmatic rewards (correct answer, tests pass). GRPO normalises rewards within a group of samples to get
advantages, no value network.
* *Hacking?* Through weak verifiers.

### 17. What is MCP and why did it appear? (09/03)
An open JSON-RPC protocol (Anthropic, November 2024) so AI hosts can use tools, resources and prompts from any server;
turns M x N integrations into M + N. Now under the Linux Foundation's Agentic AI Foundation (December 2025); latest spec
2026-07-28 is stateless.

### 18. What are the main research directions today? (10/01 to 10/03)
Reasoning and RL beyond verifiable domains, long-horizon agents, effective long context and efficient inference, sparse
MoE and small models, multimodal and world models, robotics VLAs, interpretability (SAEs, circuit tracing), safety and
robustness, and better evals.

### 19. Open vs closed models? (08/04, 11/02)
Closed usually leads at the frontier by a few points; open weights give control, data locality and low marginal cost at
high volume. Decide with your own evals and constraints.

### 20. What does the EU AI Act require and when? (11/03)
Risk-based. Prohibitions from February 2025, GPAI duties from August 2025, transparency from August 2026, high-risk from
December 2027 (Annex III) and August 2028 (Annex I) after the 2026 Digital Omnibus.

## Self-quiz: dates

```python run
facts = {
    "Turing's imitation game paper": 1950, "Dartmouth workshop": 1956, "Perceptron": 1958,
    "Perceptrons book (Minsky and Papert)": 1969, "Lighthill report": 1973, "Backprop Nature paper": 1986,
    "LSTM": 1997, "AlexNet": 2012, "word2vec": 2013, "Transformer": 2017, "GPT-3": 2020,
    "ChatGPT": 2022, "MCP announced": 2024, "DeepSeek-R1": 2025,
}
for event, year in sorted(facts.items(), key=lambda kv: kv[1]):
    print(year, event)
```

## Exercise: order the events

Return the events sorted by year (ties by name) and print the first three and last three.

```python exercise id=order
facts = {"Transformer": 2017, "Dartmouth workshop": 1956, "ChatGPT": 2022, "Backprop Nature paper": 1986,
         "AlexNet": 2012, "LSTM": 1997, "Perceptron": 1958, "GPT-3": 2020}
ordered = []  # TODO: event names sorted by (year, name)
print(ordered[:3])
print(ordered[-3:])
```

```python solution id=order
facts = {"Transformer": 2017, "Dartmouth workshop": 1956, "ChatGPT": 2022, "Backprop Nature paper": 1986,
         "AlexNet": 2012, "LSTM": 1997, "Perceptron": 1958, "GPT-3": 2020}
ordered = [k for k, v in sorted(facts.items(), key=lambda kv: (kv[1], kv[0]))]
print(ordered[:3])
print(ordered[-3:])
```

```text expect id=order
['Dartmouth workshop', 'Perceptron', 'Backprop Nature paper']
['Transformer', 'GPT-3', 'ChatGPT']
```

## Interview check

**Q: What is the single most important idea in AI history?**
> Learning from data instead of programming rules, scaled with general architectures and compute. Sutton's "bitter lesson" (2019) states it: general methods that leverage computation win in the long run.

**Q: What is the bitter lesson and is it right?**
> Sutton argued that methods exploiting search and learning with more compute beat hand-built knowledge. It fits chess, Go, vision and language. Critics note data quality, architecture and post-training choices still matter a lot.

**Q: What is one prediction from AI history that aged badly?**
> Simon in 1965 said machines would do any work a man can do within twenty years. Or the 1960s claims that machine translation was a few years away.

**Q: What is one prediction that aged well?**
> Turing's 1950 suggestion that learning machines, educated like a child, were the way to build intelligence.

**Q: How do you show you understand trends, not just dates?**
> Explain the mechanism each era used to get around the last one's limit, label evidence levels for current claims, and cite dated sources.
