---
title: Fine-tune, prompt, or RAG?
description: A decision framework for choosing between prompting, retrieval and fine-tuning, with the failure modes each one fixes.
minutes: 15
objectives:
  - State what each adaptation technique changes (context, knowledge source, weights)
  - Apply the cost ladder prompt, then RAG, then fine-tune
  - Recognise the cases where fine-tuning is the right first move
---

## Explain it like I'm 10

Imagine a very clever helper who has read a huge library but works for you for the first time. There are three ways to get better answers from it, and each one fixes a different problem. You can give it clearer instructions, you can hand it the right page to read before it answers, or you can train it until a new habit sticks.

Think of a new waiter. Telling him "always say the specials first" is prompting. Handing him today's menu card is retrieval: the menu changes every day, so you would never make him memorise it. Practising with him for a week until he carries plates the house way is fine-tuning: it changes how he behaves, not what he knows.

Tiny example: the helper keeps quoting last month's prices (hand it the new price list), and it keeps answering in long essays when you need a short form (train the habit).

Words to know:
- **Prompting**: changing the instructions and examples you send with each question.
- **RAG (retrieval-augmented generation)**: searching your own documents and pasting the useful bits in before the model answers.
- **Fine-tuning**: training the model a little more so its internal numbers (its weights) change.
- **Weights**: the millions of numbers inside a model that decide what it says.
- **Eval set**: a fixed list of test questions with known good answers, used to measure progress.

## Three knobs, three different things they change

A deployed language model produces `p(output | weights, context)`. Every adaptation technique changes one
of the two inputs:

| Technique | What changes | Good at | Bad at |
|---|---|---|---|
| **Prompting** (instructions, few-shot examples) | the context | quick iteration, format, tone, simple tasks | long instructions cost tokens on every call; brittle on complex behaviour |
| **RAG** (retrieval-augmented generation) | the context, filled from a search index | fresh, private, citable **knowledge**; facts that change | teaching a new *skill*, style or output format |
| **Fine-tuning** | the weights | **behaviour**: format, style, domain jargon, tool-call syntax, latency and cost (smaller model, shorter prompt) | injecting facts reliably; anything that changes weekly |

The single most useful sentence for an interview: **RAG is for knowledge, fine-tuning is for behaviour.**
A fine-tuned model that "learned" your product catalogue will still hallucinate SKUs, cannot cite a source,
and goes stale the day the catalogue changes. A RAG system with a base model will retrieve the right
policy and still answer in the wrong JSON shape if the format is unusual.

## The cost ladder

Climb only when the rung below has **measurably** failed on an eval set:

1. **Prompt engineering**: minutes to iterate, zero training cost. Write the eval set first.
2. **Few-shot + structured output** (JSON schema, constrained decoding).
3. **RAG**: when the failures are "did not know" (missing, private or recent facts).
4. **Fine-tuning (usually LoRA SFT)**: when the failures are "knew, but did not behave": wrong format
   after many examples, inconsistent style, domain language, or the prompt is so long that cost and latency hurt.
5. **Preference tuning (DPO and friends)**: when SFT outputs are acceptable but you have a signal of *which*
   of two outputs is better (tone, helpfulness, safety, refusals).
6. **Continued pretraining**: only when the domain's language itself is foreign (a new programming language,
   a low-resource human language) and you have hundreds of millions of tokens.

Fine-tuning is often the *right first move* in three cases: (a) **distilling** a large model's behaviour into a
small cheap one for a high-volume narrow task (classification, extraction, routing), (b) strict output formats
the base model keeps breaking, (c) latency budgets that cannot afford a 3,000-token system prompt.

And the techniques **compose**: production systems commonly fine-tune a model to use retrieved context well
(cite, abstain when context is missing) and then serve it behind RAG.

```python run
# A rule-based version of the framework. Real decisions use eval results, but the logic is the same.
def recommend(need):
    steps = ["prompt"]                                  # always start here and build the eval set
    if need["knowledge_changes"] or need["private_docs"]:
        steps.append("rag")
    if need["format_or_style_failures"] or need["prompt_tokens"] > 2000 or need["calls_per_day"] > 1_000_000:
        if need["labelled_examples"] >= 200:
            steps.append("lora-sft")
        else:
            steps.append("collect-data")
    if need["has_preferences"]:
        steps.append("dpo")
    return steps

cases = {
    "support bot over weekly-changing docs": dict(knowledge_changes=True, private_docs=True, format_or_style_failures=False,
                                                 prompt_tokens=800, calls_per_day=20_000, labelled_examples=0, has_preferences=False),
    "invoice field extraction at scale":     dict(knowledge_changes=False, private_docs=False, format_or_style_failures=True,
                                                 prompt_tokens=2500, calls_per_day=3_000_000, labelled_examples=5000, has_preferences=False),
    "brand-voice marketing copy":            dict(knowledge_changes=False, private_docs=False, format_or_style_failures=True,
                                                 prompt_tokens=600, calls_per_day=500, labelled_examples=80, has_preferences=True),
}
for name, need in cases.items():
    print(f"{name:40s} -> {' > '.join(recommend(need))}")
```

## What fine-tuning cannot fix

* **Missing knowledge at inference time.** Studies of fine-tuning on new facts (for example Gekhman et al.,
  2024, "Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations?") found that examples carrying facts
  the model did not already know are learned slowly and *increase* hallucination once learned. Use RAG.
* **A bad eval.** If you cannot say how you will measure success, you cannot tell whether a fine-tune helped.
* **Reasoning far beyond the base model.** SFT mostly surfaces and shapes capabilities the base model already has.
  RL with verifiable rewards (module 10) can push reasoning further, but it starts from what is there.

## Exercise: the first question to ask

Write `diagnose(failure)` that maps a failure description to the technique that addresses it:
`"stale"` or `"unknown_fact"` → `"rag"`; `"wrong_format"`, `"wrong_tone"` or `"too_slow"` → `"fine-tune"`;
`"ambiguous_task"` → `"prompt"`; anything else → `"build-eval"`.

```python exercise id=diagnose
def diagnose(failure):
    # TODO
    return "build-eval"

for f in ["stale", "wrong_format", "ambiguous_task", "unknown_fact", "too_slow", "wrong_tone", "toxic"]:
    print(f, diagnose(f))
```

```text expect id=diagnose
stale rag
wrong_format fine-tune
ambiguous_task prompt
unknown_fact rag
too_slow fine-tune
wrong_tone fine-tune
toxic build-eval
```

```python solution id=diagnose
def diagnose(failure):
    if failure in ("stale", "unknown_fact"):
        return "rag"
    if failure in ("wrong_format", "wrong_tone", "too_slow"):
        return "fine-tune"
    if failure == "ambiguous_task":
        return "prompt"
    return "build-eval"

for f in ["stale", "wrong_format", "ambiguous_task", "unknown_fact", "too_slow", "wrong_tone", "toxic"]:
    print(f, diagnose(f))
```

## Interview check

**Q: "We want the model to know our 50,000 internal documents. Should we fine-tune?"**
> No, start with RAG. Fine-tuning is a poor and lossy way to store facts: the model cannot cite, will blend and hallucinate facts, and goes stale when documents change, forcing retraining. RAG keeps knowledge in an index you can update, permission-filter and cite. Fine-tune later if the model handles retrieved context badly (ignores it, does not abstain, wrong format).

**Q: When is fine-tuning the better choice than a longer prompt?**
> When the behaviour is hard to describe but easy to demonstrate (style, format, domain conventions), when few-shot examples stop helping, and when cost or latency matter: a fine-tuned small model with a 100-token prompt can replace a large model with a 3,000-token prompt at a fraction of the price per call.

**Q: What do you need before you start any fine-tuning project?**
> An eval set with a metric tied to the business goal, a prompt-only baseline on it, and enough clean examples of the target behaviour (hundreds to a few thousand for LoRA SFT). Without the baseline you cannot show the fine-tune helped.

**Q: Can fine-tuning and RAG be combined?**
> Yes, and it is common: fine-tune (often called RAFT-style training) on examples that include retrieved passages, including distractors, so the model learns to ground answers in context, cite and say "not in the documents" when retrieval misses. Then serve it behind the retriever.

**Q: Why is "teach it new facts" a risky reason to fine-tune?**
> Research on SFT with unknown facts shows those examples are fitted slowly and, once fitted, raise the hallucination rate on other questions: the model learns to answer confidently beyond its knowledge. Facts belong in retrieval; fine-tuning should teach how to use them.
