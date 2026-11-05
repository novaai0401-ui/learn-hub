---
title: "UX patterns for AI: citations, uncertainty and feedback"
description: Designing AI interfaces people can trust, with inline citations tied to sources, honest uncertainty, graceful refusals and errors, and feedback loops that become eval data.
minutes: 16
objectives:
  - Render inline citations that link claims to source passages
  - Show uncertainty without fake precision
  - Design feedback capture that produces usable eval data
---

## Explain it like I'm 10

**What it is for:** making an AI app that people can trust and correct.

**Analogy:** a good school report. It does not just say "the Moon is 384,000 km away". It says where that fact came
from (a **citation**, like a footnote), admits when it is not sure (**uncertainty**: "I think, but I'm not certain"),
and lets the teacher write "wrong, see page 12" in the margin (**feedback**). Those margin notes help the next report
get better.

**Tiny example:** "Refunds take 5 days [1]." with [1] linking to the exact line in the refund policy, a "Not sure?
Ask a person" button, and thumbs up and down under the answer.

## The patterns

**1. Streaming with structure.** Stream text, but show tool and retrieval progress as distinct UI states
("Searching 3 sources..."), not just a spinner. Keep the layout stable as text arrives, render markdown
incrementally, and auto-scroll only when the user is already at the bottom.

**2. Citations.** Ask the model to cite source ids per claim (in a schema, or as `[n]` markers). Then:

* validate that every cited id was really retrieved (module 2), and drop or flag unknown ones;
* link each marker to the passage, with the snippet highlighted using offsets (module 7);
* show a sources list in citation order; do not cite everything retrieved.

Anthropic's Citations feature and the AI SDK's `source-url` / `source-document` parts return citation data in
structured form, which is more reliable than parsing markers yourself.

**3. Uncertainty.** Raw token probabilities are poorly calibrated for factual correctness, and "87.3% confident" is
fake precision. Better signals: retrieval found nothing relevant (similarity below a threshold), the answer cites no
source, several samples disagree (self-consistency), or a classifier or judge scored it low. Map the signal to
**coarse, actionable** states, such as "answered from your docs", "partially supported, check the sources", or
"I could not find this in your docs". Offer an action, such as contacting a person.

**4. Refusals and errors.** Say what you cannot do and what the user can do instead. Distinguish "I am not allowed"
from "I could not find it" from "something broke, retry". Keep partial output on errors and mark it as incomplete.

**5. Feedback.** Thumbs on each answer, an optional reason ("wrong", "not helpful", "unsafe", "outdated"), and an
optional correction. Store it with the trace id, prompt version, model, retrieved ids and answer, or it is useless
for debugging. Feedback is biased (unhappy users click more), so treat it as a pointer to examples for an eval set,
not as a metric on its own.

**6. Control.** Stop, regenerate, edit the last message, copy, and show which model and data sources were used.
For actions with side effects (sending, deleting, paying), show a confirmation with the exact parameters (a human in
the loop).

## Runnable: citations from markers to a sources list

```python run
import re

retrieved = {
    "d7": "Refunds are processed within 5 business days.",
    "d2": "Orders over 500 need manager approval.",
    "d9": "Gift cards cannot be refunded.",
}
answer = "Refunds take 5 business days [d7]. Gift cards are not refundable [d9][d7]. Shipping is free [d4]."

def render_citations(answer, retrieved):
    order, unknown = [], []
    def repl(m):
        space, sid = m.group(1), m.group(2)
        if sid not in retrieved:
            unknown.append(sid); return ""          # drop the marker and the space before it
        if sid not in order:
            order.append(sid)
        return f"{space}[{order.index(sid) + 1}]"
    text = re.sub(r"( ?)\[(\w+)\]", repl, answer)
    sources = [f"[{i + 1}] {sid}: {retrieved[sid]}" for i, sid in enumerate(order)]
    return text, sources, unknown

text, sources, unknown = render_citations(answer, retrieved)
print(text)
print("\n".join(sources))
print("unsupported citations:", unknown)
```

The claim "Shipping is free" cited a document that was never retrieved. A good UI shows that sentence as
unsupported (or the pipeline regenerates) rather than silently trusting it.

## Runnable: coarse uncertainty states

```python run
def support_state(top_similarity, n_citations, samples_agree):
    if top_similarity < 0.35:
        return "not-found"                   # "I couldn't find this in your documents."
    if n_citations == 0 or not samples_agree:
        return "partial"                     # "Partially supported. Check the sources."
    return "supported"                       # "Answered from your documents."

for case in [(0.82, 2, True), (0.82, 0, True), (0.6, 1, False), (0.2, 1, True)]:
    print(case, "->", support_state(*case))
```

The thresholds come from an eval set, not intuition: pick the similarity cut-off where answers start being wrong.

## Exercise: feedback records that are useful

Write `make_record(event, trace)` that validates a thumbs event and joins it with the trace: return a dict with
`trace_id`, `rating` (+1 or -1), `reason` (must be one of the allowed reasons, or None), `prompt_version`, `model`
and `retrieved_ids`. Raise `ValueError` for an unknown rating or reason. Print a valid record and the error for a bad
reason.

```python exercise id=feedback
REASONS = {"wrong", "not_helpful", "unsafe", "outdated"}

def make_record(event, trace):
    # TODO
    return {}

trace = {"id": "tr_1", "prompt_version": "v12", "model": "claude-sonnet-5-5", "retrieved": ["d7", "d9"]}
print(make_record({"trace_id": "tr_1", "thumbs": "down", "reason": "outdated"}, trace))
try:
    make_record({"trace_id": "tr_1", "thumbs": "down", "reason": "meh"}, trace)
except ValueError as e:
    print("error:", e)
```

```text expect id=feedback
{'trace_id': 'tr_1', 'rating': -1, 'reason': 'outdated', 'prompt_version': 'v12', 'model': 'claude-sonnet-5-5', 'retrieved_ids': ['d7', 'd9']}
error: unknown reason: meh
```

```python solution id=feedback
REASONS = {"wrong", "not_helpful", "unsafe", "outdated"}

def make_record(event, trace):
    ratings = {"up": 1, "down": -1}
    if event["thumbs"] not in ratings:
        raise ValueError(f"unknown rating: {event['thumbs']}")
    reason = event.get("reason")
    if reason is not None and reason not in REASONS:
        raise ValueError(f"unknown reason: {reason}")
    return {"trace_id": trace["id"], "rating": ratings[event["thumbs"]], "reason": reason,
            "prompt_version": trace["prompt_version"], "model": trace["model"],
            "retrieved_ids": list(trace["retrieved"])}

trace = {"id": "tr_1", "prompt_version": "v12", "model": "claude-sonnet-5-5", "retrieved": ["d7", "d9"]}
print(make_record({"trace_id": "tr_1", "thumbs": "down", "reason": "outdated"}, trace))
try:
    make_record({"trace_id": "tr_1", "thumbs": "down", "reason": "meh"}, trace)
except ValueError as e:
    print("error:", e)
```

## Interview check

**Q: How do you show uncertainty in an AI answer?**
> With coarse, honest states backed by measurable signals: retrieval relevance, whether claims are cited, agreement across samples, or a verifier score, with thresholds tuned on an eval set. Pair each state with an action (check sources, contact support). Avoid precise percentages from token probabilities, which users misread and which are poorly calibrated.

**Q: How do you make citations trustworthy?**
> Cite at the claim level, validate that every cited id was retrieved, link to the exact passage with highlighting, and flag or regenerate unsupported sentences. Use the provider's structured citation features where available, and measure citation precision and recall in evals.

**Q: What makes feedback data useful?**
> Joining it with the full trace: prompt version, model, retrieved documents, the answer and the user's correction. Structured reasons beat free text alone. Use it to find failure clusters and build eval cases; do not treat the thumbs-up rate as a quality metric, because it is biased and sparse.

**Q: What should happen when the model fails mid-stream?**
> Keep the partial text visible but marked incomplete, show a clear error with a retry button, log the trace, and never replace the text with a different answer silently. Retries should be explicit.

**Q: How do you design for actions with side effects?**
> Show the proposed action with its exact parameters (recipient, amount, file) and require explicit confirmation, keep an audit log, and allow undo where possible. Read-only actions can run automatically; irreversible ones need a human in the loop.
