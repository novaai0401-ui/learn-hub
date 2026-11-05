"""Shared ticket-triage logic for the Gradio and Streamlit apps.

- Triage: the Pydantic output contract.
- baseline(): a TF-IDF + logistic regression pipeline trained on a tiny labelled set.
- llm_triage(): Claude with a forced tool call and Pydantic validation plus one retry;
  falls back to the baseline when ANTHROPIC_API_KEY is not set, so the apps run offline.
"""
from __future__ import annotations

import json
import os
from functools import lru_cache
from typing import Iterator, Literal

from pydantic import BaseModel, Field, ValidationError
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

MODEL = os.environ.get("TRIAGE_MODEL", "claude-sonnet-5-5")   # example id; override via env


class Triage(BaseModel):
    """Triage decision for one customer email."""

    label: Literal["billing", "bug", "other"]
    priority: Literal["low", "high"]
    evidence: str = Field(min_length=3, description="Short quote from the email that justifies the label")
    source: Literal["claude", "baseline"] = "baseline"


TRAIN = [
    ("I was charged twice this month", "billing"), ("refund my last invoice please", "billing"),
    ("card declined but money taken", "billing"), ("why did my subscription price go up", "billing"),
    ("app crashes when I open settings", "bug"), ("login button does nothing", "bug"),
    ("error 500 on checkout page", "bug"), ("export to csv produces an empty file", "bug"),
    ("do you have a dark mode", "other"), ("what are your office hours", "other"),
    ("love the product, thanks", "other"), ("can I change my username", "other"),
]


@lru_cache(maxsize=1)
def baseline():
    texts, labels = zip(*TRAIN)
    pipe = make_pipeline(TfidfVectorizer(ngram_range=(1, 2)), LogisticRegression(max_iter=1000, C=10))
    return pipe.fit(texts, labels)


def baseline_triage(email: str) -> Triage:
    label = str(baseline().predict([email])[0])
    return Triage(label=label, priority="high" if label != "other" else "low",
                  evidence=email[:80] or "n/a", source="baseline")


TOOL = {
    "name": "record_triage",
    "description": "Record the triage decision for the email.",
    "input_schema": {k: v for k, v in Triage.model_json_schema().items() if k != "title"},
}
TOOL["input_schema"]["properties"].pop("source", None)   # set by our code, not by the model


def llm_triage(email: str, max_retries: int = 1) -> Triage:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return baseline_triage(email)
    import anthropic

    client = anthropic.Anthropic()
    messages = [{"role": "user", "content": f"Triage this customer email:\n\n{email}"}]
    for _ in range(max_retries + 1):
        resp = client.messages.create(model=MODEL, max_tokens=512, tools=[TOOL],
                                      tool_choice={"type": "tool", "name": "record_triage"}, messages=messages)
        block = next(b for b in resp.content if b.type == "tool_use")
        try:
            return Triage.model_validate({**block.input, "source": "claude"})
        except ValidationError as e:
            messages += [{"role": "assistant", "content": resp.content},
                         {"role": "user", "content": [{"type": "tool_result", "tool_use_id": block.id,
                                                       "content": f"Invalid: {e}. Call the tool again.",
                                                       "is_error": True}]}]
    return baseline_triage(email)


def stream_reply(email: str, triage: Triage) -> Iterator[str]:
    """Stream a suggested reply. Uses Claude when a key is set, otherwise a canned template word by word."""
    if os.environ.get("ANTHROPIC_API_KEY"):
        import anthropic

        prompt = (f"Write a short, polite support reply. Category: {triage.label}, priority: {triage.priority}."
                  f"\n\nEmail:\n{email}")
        with anthropic.Anthropic().messages.stream(model=MODEL, max_tokens=400,
                                                   messages=[{"role": "user", "content": prompt}]) as s:
            yield from s.text_stream
        return
    canned = {
        "billing": "Thanks for reaching out about billing. We have flagged your account and will review the charge within one business day.",
        "bug": "Thanks for reporting this. Our engineers are looking into it; we will update you as soon as there is a fix.",
        "other": "Thanks for your message! Here is what we can share.",
    }[triage.label]
    for word in canned.split(" "):
        yield word + " "


if __name__ == "__main__":
    t = llm_triage("I was charged twice for my plan")
    print(json.dumps(t.model_dump(), indent=2))
