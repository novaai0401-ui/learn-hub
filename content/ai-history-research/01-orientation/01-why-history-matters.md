---
title: Why AI history matters in an interview
description: The seventy-year map of AI in five eras, and why knowing it makes you sound credible about what is new today.
minutes: 12
objectives:
  - Name the five eras of AI and one idea that defines each
  - Explain the recurring cycle of hype, limits and winters
  - Place any modern technique on the timeline
---

## Explain it like I'm 10

Imagine people have been trying to build a robot friend for seventy years. Every few years someone says
"we have nearly done it!", everyone gets excited and gives them money, and then the robot turns out to be much dumber than
promised. People get grumpy and stop paying. That grumpy time is called an **AI winter**. Then someone finds a new trick and
the excitement starts again.

**Example:** in 1958 newspapers said a machine would soon walk and talk. It could only tell two shapes apart.

Words to know: **AI** (artificial intelligence) means computers doing things we would call clever if a person did them.
An **era** is a stretch of years when people mostly used one big idea.

Now the full adult version.

## Why bother with history?

Interviewers for senior AI roles ask history questions for one reason: it shows whether you understand *why* things work.
"Why did attention replace recurrence?" is a history question. So is "Is scaling going to stop working?" You cannot answer
either well without knowing what came before and what broke.

History also protects you from hype. Almost every claim made today ("this will replace programmers", "AGI in two years")
was made before, in the 1960s and the 1980s. Knowing how those predictions failed lets you judge new ones calmly.

## The five eras

| Era | Years | Core idea | What ended it |
|---|---|---|---|
| Symbolic AI | 1956 to 1974 | Intelligence is search and logic over symbols | Combinatorial explosion, the Lighthill report (1973), first winter |
| Expert systems | 1980 to 1987 | Encode expert knowledge as if-then rules | Brittle rules, costly upkeep, Lisp-machine market collapse, second winter |
| Statistical ML | 1993 to 2011 | Learn from data with convex models (SVMs, n-grams, boosting) | Hand-made features hit a ceiling |
| Deep learning | 2012 to 2017 | Learn the features too, with GPUs and big labelled data | Still one model per task |
| Foundation models | 2018 to now | Pretrain one huge model on raw text, then adapt it | Still running; open questions are in module 10 |

Inside the last era there are sub-phases to know by date: Transformer (2017), BERT and GPT (2018), scaling laws (2020),
RLHF and ChatGPT (2022), open weights and multimodal (2023 to 2024), reasoning models (late 2024 onward), agents and MCP
(2024 to 2026).

## The recurring cycle

Each era follows the same arc: a real breakthrough, then over-promising, then a hard limit, then funding drops.
The limit is usually a scaling problem (rules do not scale, hand-made features do not scale), and the next era is the
one that found a way around it.

```python run
eras = [
    ("Symbolic AI", 1956, 1974),
    ("Expert systems", 1980, 1987),
    ("Statistical ML", 1993, 2011),
    ("Deep learning", 2012, 2017),
    ("Foundation models", 2018, 2026),
]
for name, start, end in eras:
    bar = "#" * ((end - start) // 2 + 1)
    print(f"{name:18} {start}-{end} {bar}")
gaps = [(eras[i][2], eras[i + 1][1]) for i in range(len(eras) - 1)]
print("gaps between eras:", gaps)
```

The gaps 1974 to 1980 and 1987 to 1993 are the two AI winters. The 2011/2012 and 2017/2018 "gaps" are just one-year
boundaries, not winters.

## Exercise: place years on the timeline

Write `era_of(year)` that returns the era name for a year, or `"winter"` if the year falls in a gap. A year equal to an
era's start or end belongs to that era.

```python exercise id=era-lookup
eras = [("Symbolic AI", 1956, 1974), ("Expert systems", 1980, 1987),
        ("Statistical ML", 1993, 2011), ("Deep learning", 2012, 2017),
        ("Foundation models", 2018, 2026)]

def era_of(year):
    # TODO: return the era name, or "winter" if no era contains the year
    return "?"

for y in [1958, 1977, 1985, 1990, 1997, 2012, 2017, 2022]:
    print(y, era_of(y))
```

```python solution id=era-lookup
eras = [("Symbolic AI", 1956, 1974), ("Expert systems", 1980, 1987),
        ("Statistical ML", 1993, 2011), ("Deep learning", 2012, 2017),
        ("Foundation models", 2018, 2026)]

def era_of(year):
    for name, start, end in eras:
        if start <= year <= end:
            return name
    return "winter"

for y in [1958, 1977, 1985, 1990, 1997, 2012, 2017, 2022]:
    print(y, era_of(y))
```

```text expect id=era-lookup
1958 Symbolic AI
1977 winter
1985 Expert systems
1990 winter
1997 Statistical ML
2012 Deep learning
2017 Deep learning
2022 Foundation models
```

The boundaries are a teaching device. Statistical methods were used in the 1980s too, and neural nets never fully
disappeared. Say so if an interviewer pushes on the dates.

## Where the other tracks go deeper

This track tells the story and reproduces each key idea in a small experiment. For the full build-from-scratch treatment see
[ML from scratch](/learn/ml-foundations/01-orientation/01-what-is-ai-ml-dl),
[Transformers and LLMs from scratch](/learn/llm-internals/01-language-modelling/01-next-token-prediction),
[RLHF and fine-tuning](/learn/fine-tuning/09-rlhf/01-reward-models),
[agents](/learn/agents/01-foundations/01-what-is-an-agent) and [MCP](/learn/mcp/01-foundations/01-what-is-mcp).

## Interview check

**Q: Why would an interviewer ask about AI history?**
> To test whether you understand why methods work and fail. Each era ended at a scaling limit and the next got around it. Knowing that lets you reason about whether today's limits are real.

**Q: Name the two AI winters and their causes.**
> The first, roughly 1974 to 1980, followed over-promising in symbolic AI, the combinatorial explosion, and the 1973 Lighthill report in the UK, alongside DARPA cuts in the US. The second, roughly 1987 to 1993, followed the collapse of the Lisp-machine market and the brittleness and upkeep cost of expert systems.

**Q: What single idea separates deep learning from statistical ML?**
> Learned features. Statistical ML learned weights over features that engineers designed; deep learning learns the features too, end to end, which needed big data and GPUs.

**Q: What separates the foundation-model era from deep learning?**
> One model pretrained on raw unlabelled data, then adapted to many tasks by prompting or fine-tuning, instead of one labelled dataset and one model per task.

**Q: Is a winter coming?**
> Honest answer: unknown. Unlike past winters, today's systems earn real revenue, which supports funding. The risks people cite are cost, data limits and returns below investment. I would point to concrete signals, such as revenue against compute spend, rather than predict.
