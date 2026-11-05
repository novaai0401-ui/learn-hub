---
title: Turing, the imitation game and ELIZA
description: What Turing actually proposed in 1950, why ELIZA fooled people in 1966, and what that says about judging chatbots today.
minutes: 13
objectives:
  - State Turing's 1950 question and test precisely
  - Build a working ELIZA-style pattern matcher
  - Explain the ELIZA effect and why it still matters for LLM evaluation
---

## Explain it like I'm 10

Can a computer think? That is a hard question, so Alan Turing asked an easier one: if you chat by typing
with a hidden person and a hidden computer, can you tell which is which? If you cannot, the computer did a very good
impression. That guessing game is the **Turing test** (he called it the *imitation game*).

Then in 1966 a program called **ELIZA** pretended to be a listening therapist. It did not understand anything. It just
spotted words and turned your sentence around, like a parrot with a few tricks.

**Example:** you type "I am sad". ELIZA swaps "I am" to "you are" and replies "How long have you been sad?" People still felt
it understood them. Thinking something understands you because it talks smoothly is called the **ELIZA effect**.

Now the full adult version.

## Turing, 1950

Alan Turing's paper *Computing Machinery and Intelligence* (Mind, 1950) opens with "Can machines think?" and immediately
replaces it with a test he could define: the **imitation game**. A human judge chats by text with a hidden human and a
hidden machine. If the judge cannot reliably tell which is which, the machine has done as well as we can measure.

Three points interviewers like:

1. Turing **swapped a philosophical question for an operational one**. That move (define the goal by a measurable
   behaviour) is how all of ML still works: benchmarks are imitation games.
2. He listed and answered objections, including "Lady Lovelace's objection" that machines only do what they are told.
   His answer was **learning machines**: build a child machine and educate it. That is machine learning, proposed in 1950.
3. Earlier, in 1936, he defined the Turing machine, the formal model of computation. Do not mix the two up.

## ELIZA, 1966

Joseph Weizenbaum's ELIZA (MIT, 1966) played a Rogerian therapist with nothing but keyword patterns and pronoun swaps. It
had no model of meaning. People still confided in it, which alarmed Weizenbaum. The tendency to read understanding into
fluent text is now called the **ELIZA effect**.

```python run
import re

reflect = {"i": "you", "my": "your", "am": "are", "me": "you", "you": "I", "your": "my"}
rules = [
    (r"i need (.*)", "Why do you need {0}?"),
    (r"i am (.*)", "How long have you been {0}?"),
    (r"(.*) mother(.*)", "Tell me more about your family."),
    (r"(.*)", "Please go on."),
]

def swap(text):
    return " ".join(reflect.get(w, w) for w in text.split())

def eliza(line):
    line = line.lower().strip(".!?")
    for pattern, reply in rules:
        m = re.fullmatch(pattern, line)
        if m:
            return reply.format(*[swap(g) for g in m.groups()])

for msg in ["I need a holiday", "I am worried about my exams", "My mother calls daily", "It rained."]:
    print(">", msg)
    print(eliza(msg))
```

Four rules already feel conversational. The original had a few hundred.

## Why this matters for LLMs

The ELIZA effect is the reason "it sounded convincing" is not an evaluation. Modern LLMs are not ELIZA: they have learned
rich statistical representations of language. But judges (human or model) still over-rate fluent, confident answers.
See [LLM-as-judge biases](/learn/testing-ai/03-llm-as-judge/02-judge-biases).

On the Turing test itself: in 2025, Jones and Bergen (UC San Diego) reported a randomised three-party test in which GPT-4.5
with a persona prompt was judged human 73% of the time, more often than the real humans (arXiv 2503.23674, March 2025).
**Level: emerging**, one preregistered study. It mostly shows the test measures persuasive imitation, which was always its
weakness, rather than general intelligence.

## Exercise: add a rule

Add a rule so that `"I feel X"` returns `"Do you often feel X?"`, placed before the catch-all. Keep pronoun reflection.

```python exercise id=eliza-feel
import re
reflect = {"i": "you", "my": "your", "am": "are", "me": "you", "you": "I", "your": "my"}
rules = [
    (r"i need (.*)", "Why do you need {0}?"),
    # TODO: add the "i feel" rule here
    (r"(.*)", "Please go on."),
]
def swap(t): return " ".join(reflect.get(w, w) for w in t.split())
def eliza(line):
    line = line.lower().strip(".!?")
    for p, r in rules:
        m = re.fullmatch(p, line)
        if m: return r.format(*[swap(g) for g in m.groups()])
for s in ["I feel ignored by my team", "I need sleep", "Hello"]:
    print(eliza(s))
```

```python solution id=eliza-feel
import re
reflect = {"i": "you", "my": "your", "am": "are", "me": "you", "you": "I", "your": "my"}
rules = [
    (r"i need (.*)", "Why do you need {0}?"),
    (r"i feel (.*)", "Do you often feel {0}?"),
    (r"(.*)", "Please go on."),
]
def swap(t): return " ".join(reflect.get(w, w) for w in t.split())
def eliza(line):
    line = line.lower().strip(".!?")
    for p, r in rules:
        m = re.fullmatch(p, line)
        if m: return r.format(*[swap(g) for g in m.groups()])
for s in ["I feel ignored by my team", "I need sleep", "Hello"]:
    print(eliza(s))
```

```text expect id=eliza-feel
Do you often feel ignored by your team?
Why do you need sleep?
Please go on.
```

## Interview check

**Q: What did Turing actually propose in 1950?**
> He replaced "can machines think?" with the imitation game: a judge chatting by text with a hidden human and a hidden machine. If the judge cannot reliably tell them apart, the machine passes. He also proposed learning machines as the way to get there.

**Q: What is the ELIZA effect?**
> People attributing understanding to a system because its output is fluent. ELIZA used only keyword patterns and pronoun swaps and people still confided in it.

**Q: Has the Turing test been passed?**
> A 2025 preregistered study reported GPT-4.5 with a persona prompt judged human 73% of the time in a three-party test. That is one study, and it shows the test rewards persuasive imitation, so most researchers no longer treat it as a measure of intelligence.

**Q: Why is the Turing test a weak benchmark?**
> It depends on the judge, rewards deception and style over capability, and has no fixed task or scoring. Modern evals use specific tasks with checkable answers.

**Q: What links Turing's move to modern ML?**
> Defining intelligence by measurable behaviour. Every benchmark is an operational stand-in for a vaguer goal, with the same risk: you can optimise the measure rather than the goal.
