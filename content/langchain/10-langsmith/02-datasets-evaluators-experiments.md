---
title: Datasets, evaluators and experiments
description: "Offline evaluation in LangSmith: building datasets from traces and hand-written cases, evaluator functions (heuristic, reference-based, LLM-as-judge), running evaluate() as experiments, comparing versions, and running evals in CI."
minutes: 18
objectives:
  - Create a dataset and write evaluators with the inputs/outputs/reference_outputs signature
  - Run an experiment and read the summary
  - Design an evaluation strategy for a RAG or agent app
---

## Explain it like I'm 10

To know whether a change makes your app better or worse, you test it on a fixed set of questions, score each answer, and compare. In LangSmith the set of questions is a dataset, the scoring rules are evaluators, and each test run is an experiment.

It is like a practice spelling test with the same 20 words every week. A checker marks each word right or wrong. This week you score 17 out of 20, last week 15, so the new study method helped.

Tiny example: a dataset of 3 questions with expected answers. Version A gets 2 right, version B gets 3, so B wins. An evaluator can be a simple rule ("does the answer contain the number?"), a comparison with the expected answer, or another model acting as a judge.

Where the picture stops working: a higher total can hide new mistakes (B may break a question A got right), so compare question by question. A model judge can also be biased; check it against human marks.

Words to know:
- **Dataset**: a saved list of example inputs, often with expected outputs.
- **Example**: one input with its reference output.
- **Evaluator**: a function that scores an output, given inputs, outputs and reference_outputs.
- **Heuristic evaluator**: a simple rule-based check.
- **Reference-based evaluator**: compares with the expected answer.
- **LLM-as-judge**: a model scoring another model's answer.
- **Experiment**: one run of your app over a dataset with scores.
- **evaluate()**: the function that runs an experiment.

## The loop

```text
dataset (inputs + reference outputs) --> target (your chain/agent) --> outputs
                                                   |
evaluators(inputs, outputs, reference_outputs) --> scores --> experiment --> compare with the last one
```

```python
from langsmith import Client

client = Client()
ds = client.create_dataset(dataset_name="refund-qa", description="Support questions with gold answers")
client.create_examples(dataset_id=ds.id, examples=[
    {"inputs": {"question": "How long do refunds take?"}, "outputs": {"answer": "5 business days"}},
    ...
])

def correct(inputs: dict, outputs: dict, reference_outputs: dict) -> bool:
    return reference_outputs["answer"].lower() in outputs["answer"].lower()

def target(inputs: dict) -> dict:
    return {"answer": rag.invoke({"question": inputs["question"]})["answer"]}

results = client.evaluate(target, data="refund-qa", evaluators=[correct],
                          experiment_prefix="rag-v3-gpt-5.4-mini", max_concurrency=4)
```

Evaluators may return a bool, a number, or a dict `{"key": ..., "score": ..., "comment": ...}`.
`openevals` (and `agentevals` for trajectories) provide ready-made LLM-as-judge evaluators such as
correctness, conciseness, groundedness and hallucination, built with `create_llm_as_judge(prompt=...,
model=...)`.

## Kinds of evaluators

| Kind | Example | Notes |
|---|---|---|
| Heuristic | valid JSON, length, contains citation, regex | cheap, deterministic, run always |
| Reference-based | exact match, contains gold answer, F1 | needs gold outputs |
| LLM-as-judge | correctness vs reference, groundedness vs context, helpfulness | calibrate against human labels; use a strong judge; watch bias |
| Retrieval | recall@k, MRR of the gold doc ids | evaluate retrieval separately from generation |
| Trajectory (agents) | right tools in right order, number of steps | agentevals |
| Pairwise | A vs B preference | for comparing two versions |
| Summary | aggregate across the dataset (F1 over all) | `summary_evaluators=` |

## Simulated experiment

```python run
client = Client()
client.create_dataset("refund-qa")
client.create_examples("refund-qa", [
    {"inputs": {"question": "How long do refunds take?"}, "outputs": {"answer": "five days"}},
    {"inputs": {"question": "Can I get a refund on annual plans?"}, "outputs": {"answer": "pro rata"}},
    {"inputs": {"question": "Where do I reset my password?"}, "outputs": {"answer": "login page"}},
])

def correct(inputs, outputs, reference_outputs):
    return reference_outputs["answer"] in outputs["answer"].lower()

def cites(inputs, outputs, reference_outputs):
    return {"key": "has_citation", "score": 1.0 if "[" in outputs["answer"] else 0.0}

answers_v1 = {"How long do refunds take?": "Refunds take five days.",
              "Can I get a refund on annual plans?": "Yes, refunded pro rata [billing.md].",
              "Where do I reset my password?": "Contact support."}
v1 = client.evaluate(lambda i: {"answer": answers_v1[i["question"]]}, data="refund-qa",
                     evaluators=[correct, cites], experiment_prefix="v1")
print(v1.name, v1.summary())
for row in v1.rows:
    print(row["example"], row["scores"])
```

## Exercise: compare two versions

Run experiment `v2` with the better answers below and print both summaries plus the per-example
regressions (examples where `correct` dropped from v1 to v2).

```python exercise id=compare
client = Client()
client.create_dataset("qa")
client.create_examples("qa", [
    {"inputs": {"q": "refund time"}, "outputs": {"a": "five days"}},
    {"inputs": {"q": "annual refund"}, "outputs": {"a": "pro rata"}},
    {"inputs": {"q": "reset password"}, "outputs": {"a": "login page"}},
])
def correct(inputs, outputs, reference_outputs):
    return reference_outputs["a"] in outputs["a"].lower()

v1_ans = {"refund time": "five days", "annual refund": "no", "reset password": "on the login page"}
v2_ans = {"refund time": "about a week", "annual refund": "pro rata", "reset password": "login page"}
v1 = client.evaluate(lambda i: {"a": v1_ans[i["q"]]}, data="qa", evaluators=[correct], experiment_prefix="v1")
v2 = None  # TODO: evaluate v2_ans
print(v1.summary(), v2.summary())
regressions = []  # TODO: example ids where v1 correct == 1 and v2 correct == 0
print(regressions)
```

```text expect id=compare
{'correct': 0.6667} {'correct': 0.6667}
['ex1']
```
```python solution id=compare
client = Client()
client.create_dataset("qa")
client.create_examples("qa", [
    {"inputs": {"q": "refund time"}, "outputs": {"a": "five days"}},
    {"inputs": {"q": "annual refund"}, "outputs": {"a": "pro rata"}},
    {"inputs": {"q": "reset password"}, "outputs": {"a": "login page"}},
])
def correct(inputs, outputs, reference_outputs):
    return reference_outputs["a"] in outputs["a"].lower()

v1_ans = {"refund time": "five days", "annual refund": "no", "reset password": "on the login page"}
v2_ans = {"refund time": "about a week", "annual refund": "pro rata", "reset password": "login page"}
v1 = client.evaluate(lambda i: {"a": v1_ans[i["q"]]}, data="qa", evaluators=[correct], experiment_prefix="v1")
v2 = client.evaluate(lambda i: {"a": v2_ans[i["q"]]}, data="qa", evaluators=[correct], experiment_prefix="v2")
print(v1.summary(), v2.summary())
regressions = [a["example"] for a, b in zip(v1.rows, v2.rows) if a["scores"]["correct"] == 1 and b["scores"]["correct"] == 0]
print(regressions)
```

Both average 0.6667, yet v2 broke example 1. Averages hide regressions; always look per example (the
LangSmith comparison view highlights exactly this).

## Exercise: an LLM-as-judge evaluator

Write `grounded(inputs, outputs, reference_outputs)` that asks a judge model (fake here) whether the
answer is supported by `inputs["context"]` and returns `{"key": "grounded", "score": 1.0 or 0.0}` based
on the judge replying `"yes"`.

```python exercise id=judge
judge = FakeChatModel(["yes", "no"])
judge_prompt = ChatPromptTemplate.from_template("Context: {context}\nAnswer: {answer}\nIs the answer supported? yes/no")

def grounded(inputs, outputs, reference_outputs):
    return {"key": "grounded", "score": 0.0}  # TODO: call judge_prompt | judge

client = Client()
client.create_dataset("g")
client.create_examples("g", [{"inputs": {"context": "Refunds take five days."}}, {"inputs": {"context": "Plans renew yearly."}}])
res = client.evaluate(lambda i: {"answer": "Refunds take five days."}, data="g", evaluators=[grounded])
print([r["scores"]["grounded"] for r in res.rows], res.summary())
```

```text expect id=judge
[1.0, 0.0] {'grounded': 0.5}
```
```python solution id=judge
judge = FakeChatModel(["yes", "no"])
judge_prompt = ChatPromptTemplate.from_template("Context: {context}\nAnswer: {answer}\nIs the answer supported? yes/no")

def grounded(inputs, outputs, reference_outputs):
    verdict = (judge_prompt | judge | StrOutputParser()).invoke({"context": inputs["context"], "answer": outputs["answer"]})
    return {"key": "grounded", "score": 1.0 if verdict.strip().lower().startswith("yes") else 0.0}

client = Client()
client.create_dataset("g")
client.create_examples("g", [{"inputs": {"context": "Refunds take five days."}}, {"inputs": {"context": "Plans renew yearly."}}])
res = client.evaluate(lambda i: {"answer": "Refunds take five days."}, data="g", evaluators=[grounded])
print([r["scores"]["grounded"] for r in res.rows], res.summary())
```

## Evaluation strategy (what a lead says)

1. Start with 20 to 50 real questions from logs, labeled by domain experts; grow from production
   failures (add every bad trace to the dataset).
2. Separate retrieval metrics (recall@k) from generation metrics (correctness, groundedness).
3. Calibrate LLM judges against a human-labeled sample; track agreement.
4. Run the suite on every prompt, model or retrieval change, in CI (`pytest` with the LangSmith
   integration or a script calling `evaluate`), with thresholds that block merges.
5. Look at per-example diffs, not just averages.

## Interview check

**Q: What is a LangSmith experiment?**
> One run of a target over a dataset with evaluators, storing outputs and scores so you can compare versions example by example.

**Q: What is the evaluator signature?**
> A function receiving `inputs`, `outputs` and `reference_outputs` (and optionally the run/example) returning a bool, number, or `{"key", "score", "comment"}` dict.

**Q: How do you trust an LLM-as-judge?**
> Use a strong judge with a specific rubric and binary or small scales, few-shot it, and measure agreement with human labels on a sample; watch for position and verbosity bias.

**Q: How do you evaluate RAG?**
> Retrieval: recall@k / MRR against labeled relevant docs. Generation: correctness vs reference, groundedness vs retrieved context, citation validity, and unanswerable-question handling.

**Q: How do you evaluate agents?**
> Final answer correctness plus trajectory evaluators (expected tools and order, step count, no forbidden actions), and cost and latency per task.

```python setup
# minilc: the simulated LangChain runtime. Readable source: workbench/ai-lab/langchain/minilc.py
import zlib as _z, base64 as _b
exec(_z.decompress(_b.b64decode("""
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
""")).decode())
```