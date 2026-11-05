---
title: Build-a-tool round and design scenarios
description: A timed take-home style round (build a ticket-triage tool with validated LLM output, a baseline classifier, evaluation and a UI), plus two design scenarios with model answers.
minutes: 30
objectives:
  - Build a small end-to-end AI tool with tests under time pressure
  - Compare an LLM against a cheap baseline with a fair evaluation
  - Present design trade-offs for an AI product
---

## Explain it like I'm 10

**What it is for:** many interviews ask you to build something small but complete in an hour. This lesson is a
rehearsal.

**Analogy:** a cooking contest where you must make a full meal in 60 minutes. The judges care that the meal is
complete and tastes right (works and is tested) more than about fancy decorations. You also explain your choices:
why this recipe, what you would do with more time.

**The task:** build a tool that reads customer emails and labels them `billing`, `bug` or `other`, with a priority. It
uses an LLM, but also a simple baseline (a plain machine-learning model), checks the LLM's answers with Pydantic, and
measures which is better.

## The brief (60 minutes)

1. Define the output contract with Pydantic (5 min).
2. Build the LLM path with validation and one retry (10 min). Use a scripted fake LLM in tests.
3. Build a baseline: TF-IDF plus logistic regression in a pipeline (10 min).
4. Evaluate both on the same held-out set: accuracy and per-class recall (10 min).
5. Wrap it in a UI: Gradio or Streamlit, with the label, priority and evidence (10 min).
6. Write a short README: decisions, results, what you would do next (5 min).

The real Gradio and Streamlit versions of this tool are in `workbench/ai-lab/ai-libraries/`.

## Runnable: the whole tool in one cell

```python run
from typing import Literal
import numpy as np
from pydantic import BaseModel, Field, ValidationError
from sklearn.pipeline import make_pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, recall_score

class Triage(BaseModel):
    label: Literal["billing", "bug", "other"]
    priority: Literal["low", "high"]
    evidence: str = Field(min_length=3, description="Short quote from the email that justifies the label")

train = [("I was charged twice this month", "billing"), ("refund my last invoice please", "billing"),
         ("card declined but money taken", "billing"), ("app crashes when I open settings", "bug"),
         ("login button does nothing", "bug"), ("error 500 on checkout page", "bug"),
         ("do you have a dark mode", "other"), ("what are your office hours", "other"),
         ("love the product, thanks", "other")]
test = [("charged twice again on my card", "billing"), ("the app crashes on startup", "bug"),
        ("is there a student discount", "other"), ("invoice shows wrong amount", "billing"),
        ("page shows error after login", "bug"), ("thanks for the quick help", "other")]

# 1) baseline
X_tr, y_tr = zip(*train); X_te, y_te = zip(*test)
base = make_pipeline(TfidfVectorizer(ngram_range=(1, 2)), LogisticRegression(max_iter=1000, C=10))
base.fit(X_tr, y_tr)
pred_base = base.predict(X_te)

# 2) the LLM path, with a deterministic keyword "LLM" standing in for a real model
def fake_llm(email, attempt):
    e = email.lower()
    label = "billing" if any(w in e for w in ["charg", "invoice", "refund", "card"]) else \
            "bug" if any(w in e for w in ["crash", "error", "broken", "does nothing"]) else "other"
    if attempt == 0 and label == "bug":
        return '{"label": "BUG", "priority": "high", "evidence": "' + email[:20] + '"}'   # a format slip
    pr = "high" if label in ("bug", "billing") else "low"
    return '{"label": "%s", "priority": "%s", "evidence": "%s"}' % (label, pr, email[:20])

retries = 0
def llm_triage(email, max_retries=1):
    global retries
    for attempt in range(max_retries + 1):
        try:
            return Triage.model_validate_json(fake_llm(email, attempt))
        except ValidationError:
            retries += 1
    return Triage(label="other", priority="low", evidence="fallback")

pred_llm = [llm_triage(e).label for e in X_te]

# 3) evaluate both on the same items
for name, pred in [("baseline", pred_base), ("llm", pred_llm)]:
    rec = recall_score(y_te, pred, average=None, labels=["billing", "bug", "other"])
    print(f"{name:8} acc={accuracy_score(y_te, pred):.3f} recall={np.round(rec, 2).tolist()}")
print("validation retries:", retries)
```

What a strong candidate says after running this: six test items cannot separate the two systems (module 4); the next
step is a larger labelled set, a paired comparison, and a cost and latency column, because the baseline is almost free
and the LLM is not.

## Exercise: the evaluation report

Write `report(y_true, preds)` where `preds` maps a system name to its predictions. Return rows
`(name, accuracy, worst_class, worst_recall)` sorted by accuracy descending (name ascending on ties), with accuracy and
recall rounded to 3 places. Compute recall per class by hand, without sklearn. Classes are the sorted set of
`y_true`. On ties for worst class, take the alphabetically first.

```python exercise id=report
def report(y_true, preds):
    rows = []
    # TODO
    return rows

y = ["billing", "bug", "other", "billing", "bug", "other"]
preds = {
    "baseline": ["billing", "bug", "other", "billing", "other", "other"],
    "llm":      ["billing", "bug", "bug", "billing", "bug", "other"],
    "zero-shot": ["other", "bug", "other", "billing", "bug", "bug"],
}
for row in report(y, preds):
    print(row)
```

```text expect id=report
('baseline', 0.833, 'bug', 0.5)
('llm', 0.833, 'other', 0.5)
('zero-shot', 0.667, 'billing', 0.5)
```

```python solution id=report
def report(y_true, preds):
    classes = sorted(set(y_true))
    rows = []
    for name, p in preds.items():
        acc = sum(a == b for a, b in zip(y_true, p)) / len(y_true)
        recalls = []
        for c in classes:
            idx = [i for i, t in enumerate(y_true) if t == c]
            recalls.append((sum(p[i] == c for i in idx) / len(idx), c))
        worst_recall, worst_class = min(recalls)
        rows.append((name, round(acc, 3), worst_class, round(worst_recall, 3)))
    return sorted(rows, key=lambda r: (-r[1], r[0]))

y = ["billing", "bug", "other", "billing", "bug", "other"]
preds = {
    "baseline": ["billing", "bug", "other", "billing", "other", "other"],
    "llm":      ["billing", "bug", "bug", "billing", "bug", "other"],
    "zero-shot": ["other", "bug", "other", "billing", "bug", "bug"],
}
for row in report(y, preds):
    print(row)
```

By hand: the baseline misses one bug (bug recall 1/2); the LLM misses one "other" (other recall 1/2); zero-shot
misses one billing and one other, and both have recall 1/2, so the alphabetically first, billing, is reported.

## Design scenario 1: an internal "ask the handbook" assistant for 2,000 employees

Model answer outline:

* **Requirements**: SSO, answers only from the handbook with citations, "I don't know" when unsupported, no data
  leaves approved vendors, audit log, under 3 s to first token.
* **Build**: ingestion job (chunk, embed, upsert with deterministic ids into pgvector with department ACL metadata);
  FastAPI service doing retrieval with the user's ACL filter, then a streaming Claude call with a citation schema;
  Pydantic validation that citations are among retrieved ids; Streamlit or Chainlit UI for speed of delivery, or the
  company's React shell with the AI SDK if it must match the intranet.
* **Quality**: an eval set of 200 real questions with expected sources; track retrieval recall and citation precision
  per release in MLflow; thumbs feedback joined to traces feeds new eval cases.
* **Risks**: stale documents (re-ingest on change, show "last updated"), ACL leaks (enforced in the data layer, tested),
  prompt injection inside documents (treat retrieved text as data, no tools with side effects).

## Design scenario 2: a demo for a fine-tuned model the research team just trained

Model answer outline: merge the LoRA adapter, push to the Hub privately with a pinned revision and model card; serve
with vLLM for the shared demo (or a GGUF quant with llama.cpp for laptops); build a Gradio Blocks app with side-by-side
comparison against the base model, sampling controls, example prompts and thumbs feedback; deploy to a private
Hugging Face Space or behind the company proxy with auth, never `share=True`; log each comparison with the feedback
to W&B so the demo produces evaluation data.

## Interview check

**Q: In a build round, what do you do in the first five minutes?**
> Restate the task, define the input and output contract (the Pydantic model), pick the evaluation metric, and write a fake LLM so you can build and test without network calls. Then build the thinnest end-to-end slice before polishing.

**Q: Why build a baseline when the task says "use an LLM"?**
> It gives a reference point for quality, cost and latency. If a TF-IDF model gets 90% of the way for almost no cost, that changes the product decision, and interviewers reward that judgment.

**Q: How do you test code that calls an LLM?**
> Inject the client, use a scripted fake that returns fixed responses (including malformed ones) for unit tests, test validation and retry paths explicitly, and keep a small live smoke test plus an offline eval set for real model behaviour.

**Q: What goes in the README of a take-home?**
> How to run it, the design decisions and why, results with the eval method and its limits (sample size), known gaps, and what you would do next with more time.

**Q: How do you present results from a tiny eval set?**
> As indicative only, with the count stated, and a plan for a properly sized paired evaluation. Claiming a winner from six examples is a red flag.
