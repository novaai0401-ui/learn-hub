---
title: Tracking research without drowning
description: Where new results appear, a weekly routine, the in-app research feed, and a small ranking function for deciding what to read.
minutes: 12
objectives:
  - Name the main channels where AI research appears
  - Set up a sustainable weekly routine using the in-app Research feed
  - Prioritise papers with a simple, explicit scoring rule
---

## Explain it like I'm 10

Hundreds of AI papers come out every day. Nobody can read them all, just like nobody can read every book in a library.
So you pick a few good **sources**, check them on a schedule (say, once a week), and choose only the papers that matter
for you. Think of it like fishing with a net that only keeps the big fish.

**Example:** every Friday you spend 30 minutes skimming headlines, pick 2 papers, and read one properly.

Now the full adult version.

## Where research appears

| Channel | What | Use |
|---|---|---|
| arXiv (cs.LG, cs.CL, cs.AI, cs.CV) | Preprints, not peer-reviewed; thousands a month | Primary source; filter hard |
| Hugging Face Daily Papers | Community-curated arXiv picks with discussion | Good daily filter |
| Conferences: NeurIPS, ICML, ICLR (ML); ACL, EMNLP, NAACL (NLP); CVPR, ICCV (vision) | Peer-reviewed, plus OpenReview discussions for ICLR | Quality signal, months behind arXiv |
| Lab blogs and system or model cards | Anthropic, OpenAI, Google DeepMind, Meta, Mistral, DeepSeek, Qwen, AI2 | Release details; vendor claims |
| Independent evaluators | Epoch AI, METR, Stanford HELM and AI Index, LMArena, Artificial Analysis, UK AI Security Institute | Cross-checks of vendor claims |
| GitHub releases | vLLM, llama.cpp, Transformers, MCP spec and SDKs | What practitioners can actually use |

## The in-app Research feed

LearnHub has a live [Research feed](/research) that pulls the latest from arXiv, Hugging Face Daily Papers and key GitHub
releases. Use it as the skim layer: scan titles, open the few that touch your work, and apply the reading method from
[the previous lesson](/learn/ai-history-research/12-reading-research/01-how-to-read-a-paper).

## A weekly routine that lasts

1. **Skim (30 min a week)**: the Research feed and one newsletter. Save at most five items.
2. **Read (1 to 2 hours)**: one paper, second pass. Write the five-sentence summary.
3. **Reproduce (monthly)**: one result in a notebook, even at toy scale, as this track does.
4. **Prune**: unfollow sources that are mostly hype.

## Deciding what to read

```python run
papers = [
    {"title": "New RL recipe for reasoning", "relevance": 0.9, "has_code": True,  "independent_eval": False, "hype": 0.8},
    {"title": "KV-cache compression study",  "relevance": 0.7, "has_code": True,  "independent_eval": True,  "hype": 0.2},
    {"title": "We achieved AGI (blog)",       "relevance": 0.5, "has_code": False, "independent_eval": False, "hype": 1.0},
    {"title": "Benchmark contamination audit","relevance": 0.6, "has_code": True,  "independent_eval": True,  "hype": 0.1},
]
def priority(p):
    return round(2 * p["relevance"] + 0.5 * p["has_code"] + 0.5 * p["independent_eval"] - 0.7 * p["hype"], 2)
for p in sorted(papers, key=priority, reverse=True):
    print(f"{priority(p):5}  {p['title']}")
```

The weights are yours to choose. What matters is writing them down, so that excitement is not the only input.

## Exercise: keep the top k

Write `reading_list(papers, k)` that returns the titles of the top `k` papers by `priority`, highest first. Print it for
k = 2.

```python exercise id=topk
papers = [
    {"title": "New RL recipe for reasoning", "relevance": 0.9, "has_code": True,  "independent_eval": False, "hype": 0.8},
    {"title": "KV-cache compression study",  "relevance": 0.7, "has_code": True,  "independent_eval": True,  "hype": 0.2},
    {"title": "We achieved AGI (blog)",       "relevance": 0.5, "has_code": False, "independent_eval": False, "hype": 1.0},
    {"title": "Benchmark contamination audit","relevance": 0.6, "has_code": True,  "independent_eval": True,  "hype": 0.1},
]
def priority(p):
    return round(2 * p["relevance"] + 0.5 * p["has_code"] + 0.5 * p["independent_eval"] - 0.7 * p["hype"], 2)
def reading_list(papers, k):
    return []  # TODO
print(reading_list(papers, 2))
```

```python solution id=topk
papers = [
    {"title": "New RL recipe for reasoning", "relevance": 0.9, "has_code": True,  "independent_eval": False, "hype": 0.8},
    {"title": "KV-cache compression study",  "relevance": 0.7, "has_code": True,  "independent_eval": True,  "hype": 0.2},
    {"title": "We achieved AGI (blog)",       "relevance": 0.5, "has_code": False, "independent_eval": False, "hype": 1.0},
    {"title": "Benchmark contamination audit","relevance": 0.6, "has_code": True,  "independent_eval": True,  "hype": 0.1},
]
def priority(p):
    return round(2 * p["relevance"] + 0.5 * p["has_code"] + 0.5 * p["independent_eval"] - 0.7 * p["hype"], 2)
def reading_list(papers, k):
    return [p["title"] for p in sorted(papers, key=priority, reverse=True)[:k]]
print(reading_list(papers, 2))
```

```text expect id=topk
['KV-cache compression study', 'Benchmark contamination audit']
```

## Interview check

**Q: How do you keep up with AI research?**
> A filtered skim of arXiv through Hugging Face Daily Papers and a feed, a few lab blogs and independent evaluators, one paper read properly each week with a written summary, and an occasional small reproduction.

**Q: Why is arXiv not enough on its own?**
> Volume is huge and nothing is peer-reviewed; you need filters (curation, independent evals, conference acceptance) and your own reading method.

**Q: Which sources do you trust for model comparisons?**
> Independent evaluators (Epoch AI, METR, HELM, LMArena with its caveats, AI Security Institutes) over vendor cards, and above all my own eval on my task.

**Q: How do you avoid hype-driven reading?**
> Explicit criteria: relevance to my work, released code, independent evaluation, and a penalty for marketing language. Wait a week for replication chatter on big claims.

**Q: How do you turn reading into skill?**
> Reproduce the key idea at toy scale, the way this track rebuilds the perceptron, attention and RLVR, and write a short summary I could present.
