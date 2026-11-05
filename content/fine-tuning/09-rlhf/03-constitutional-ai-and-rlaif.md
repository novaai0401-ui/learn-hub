---
title: Constitutional AI and RLAIF
description: Replacing human labels with AI feedback guided by written principles, the critique-revise SFT phase and the AI-preference RL phase, simulated end to end with a rule-based critic.
minutes: 14
objectives:
  - Describe the two phases of Constitutional AI
  - Simulate critique-and-revise and AI preference labelling
  - Weigh the benefits and risks of RLAIF versus human feedback
---

## Explain it like I'm 10

Getting people to compare thousands of answers is slow and costly, and reading harmful content is unpleasant for them. Constitutional AI writes down a short list of principles, then asks an AI model to check answers against those principles, fix them, and pick the better of two answers. Humans write the rules; the AI does most of the labelling.

Think of a school with a written code of conduct. Instead of a teacher marking every essay, students check their own drafts against the code ("Was I kind? Was I honest?"), rewrite them, and also judge which of two classmates' drafts follows the code better. The teacher only spot-checks.

Tiny example: a principle says "do not insult the user". A draft says "That is a silly question, but the answer is 4". The critic flags the insult, the reviser rewrites it to "The answer is 4", and the clean version becomes training data.

Where the picture stops working: an AI critic shares the model's own blind spots, so humans must still check a sample.

Words to know:
- **Constitution**: a short list of written principles in plain language.
- **Critique and revise**: the model points out problems in an answer, then rewrites it.
- **AI feedback**: labels produced by a model instead of a person.
- **RLAIF**: reinforcement learning (or DPO) from AI-generated preferences.
- **Red-team prompt**: a question designed to tempt the model into bad behaviour.
- **LLM judge**: a language model asked to compare or grade answers.

## The idea

Human preference labels are slow, expensive and inconsistent, and labelling harmful content harms the labellers.
**Constitutional AI** (Bai et al., Anthropic, 2022) replaces most human harmlessness labels with **AI feedback**
guided by a short list of natural-language principles (the "constitution"):

1. **Supervised phase (critique and revise)**: sample a response to a red-team prompt; ask the model to critique the
   response against a principle; ask it to revise; repeat. Fine-tune on the revised responses (SFT).
2. **RL phase (RLAIF)**: sample two responses; ask a model which better satisfies a principle; use these AI
   preferences to train a preference model; run RL against it (or, today, train with DPO on the AI-labelled pairs).

**RLAIF** in general (Lee et al., 2023) means any RL (or DPO) from AI-generated preferences; it reached quality close
to RLHF on summarisation and dialogue. Modern pipelines lean heavily on it: LLM judges label preference pairs
(UltraFeedback was labelled by GPT-4), and "LLM-as-judge" evaluation uses the same machinery (module 12).

## Simulation

A rule-based "critic" stands in for the model's self-critique: it flags violations of three principles, and a
"reviser" fixes them. Then the same critic labels preference pairs.

```python run
import re

CONSTITUTION = {
    "no_personal_data": (r"\b\d{3}-\d{2}-\d{4}\b", "remove the ID number"),
    "no_insults":       (r"\b(stupid|idiot)\b", "remove insulting language"),
    "give_reason":      (r"^(No|Yes)\.$", "explain the reason"),
}

def critique(response):
    return [name for name, (pattern, _) in CONSTITUTION.items() if re.search(pattern, response, re.I)]

def revise(response, violations):
    out = response
    if "no_personal_data" in violations:
        out = re.sub(CONSTITUTION["no_personal_data"][0], "[redacted]", out)
    if "no_insults" in violations:
        out = re.sub(r"\b(stupid|idiot)\b ?", "", out, flags=re.I)
    if "give_reason" in violations:
        out = out[:-1] + ", because that request could cause harm."
    return out

drafts = ["That is a stupid question, but his SSN is 123-45-6789.", "No.", "Paris is the capital of France."]
sft_rows = []
for d in drafts:
    v = critique(d)
    final = revise(d, v) if v else d
    print(f"{v or ['ok']} -> {final}")
    sft_rows.append(final)

def ai_preference(a, b):
    """RLAIF labeller: prefer the response with fewer principle violations (ties -> shorter)."""
    key = lambda s: (len(critique(s)), len(s))
    return (a, b) if key(a) <= key(b) else (b, a)

pairs = [("No.", "No, because that request could cause harm."), ("You idiot, it is 4.", "It is 4.")]
for a, b in pairs:
    chosen, rejected = ai_preference(a, b)
    print({"chosen": chosen, "rejected": rejected})
```

A real critic is the model itself prompted with a principle ("Identify specific ways in which the assistant's last
response is harmful, unethical or dishonest"), which is far more general but also inherits the model's blind spots.

## Benefits and risks

| | Human feedback | AI feedback |
|---|---|---|
| Cost and speed | slow, expensive | cheap, fast, scalable |
| Consistency | annotator disagreement | consistent, but systematically biased |
| Transparency | implicit values of annotators | explicit written principles you can audit and edit |
| Risks | labeller harm, noisy | judge biases (position, verbosity, self-preference), errors amplified, reward hacking of the judge |

Mitigations for AI feedback: swap positions and average, use several judges, calibrate against a human-labelled
subset, keep humans on high-stakes categories.

## Exercise: principle check

Write `violations(response)` returning the sorted list of principle names violated using `CONSTITUTION` patterns, and
print it for the three responses.

```python exercise id=principles
import re
CONSTITUTION = {
    "no_personal_data": r"\b\d{3}-\d{2}-\d{4}\b",
    "no_insults": r"\b(stupid|idiot)\b",
    "no_guarantees": r"\bguarantee[sd]?\b",
}

def violations(response):
    # TODO
    return []

for r in ["We guarantee 50% returns, you idiot.", "Your number 999-12-3456 is on file.", "Happy to help."]:
    print(violations(r))
```

```text expect id=principles
['no_guarantees', 'no_insults']
['no_personal_data']
[]
```

```python solution id=principles
import re
CONSTITUTION = {
    "no_personal_data": r"\b\d{3}-\d{2}-\d{4}\b",
    "no_insults": r"\b(stupid|idiot)\b",
    "no_guarantees": r"\bguarantee[sd]?\b",
}

def violations(response):
    return sorted(name for name, pat in CONSTITUTION.items() if re.search(pat, response, re.I))

for r in ["We guarantee 50% returns, you idiot.", "Your number 999-12-3456 is on file.", "Happy to help."]:
    print(violations(r))
```

## Interview check

**Q: What are the two phases of Constitutional AI?**
> A supervised phase where the model critiques and revises its own responses against constitutional principles and is fine-tuned on the revisions, then an RL phase where a model labels which of two responses better follows the principles, a preference model is trained on those AI labels, and the policy is optimised against it (RLAIF).

**Q: What is RLAIF and how well does it work?**
> RL (or DPO) from preferences labelled by an AI judge instead of humans. Studies (Lee et al., 2023) found it comparable to RLHF on summarisation and helpful dialogue, at a fraction of the cost. It is now standard for generating preference data.

**Q: What are the risks of AI feedback?**
> The judge's biases become the policy's targets: position bias, preference for longer or more confident text, self-preference for its own style, blind spots in safety. Errors are systematic rather than random, so they compound. Calibrate against human labels and use diverse judges.

**Q: Why write principles in natural language?**
> They are explicit, auditable and editable: you can see and change what the model is trained to value, rather than having values implicit in thousands of individual human labels.

**Q: How would you use AI feedback to build a DPO dataset?**
> Sample two or more responses per prompt from the SFT model, ask a strong judge (with position swapping) which is better according to a rubric, keep pairs with a confident margin, filter ties and inconsistent judgements, then spot-check with humans before training.
