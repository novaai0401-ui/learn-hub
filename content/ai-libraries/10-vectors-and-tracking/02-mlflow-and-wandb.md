---
title: "Experiment tracking: MLflow and Weights & Biases"
description: Runs, params, metrics, artifacts and the model registry in MLflow 3, W&B runs, sweeps and artifacts, tracing LLM calls, and a mini tracker you can run.
minutes: 15
objectives:
  - Log params, metrics and artifacts for a run in MLflow and W&B
  - Compare runs and pick the best by a validation metric
  - Explain the model registry, aliases and LLM tracing
---

## Explain it like I'm 10

**What it is for:** keeping a lab notebook for your experiments, automatically.

**Analogy:** a science fair project where you test which paper aeroplane flies furthest. For each attempt you write
down the settings (paper type, fold style), the results (distance), and keep the aeroplane itself. Weeks later you
can say exactly which settings made the winner. In tracking tools, an attempt is a **run**, settings are **params**,
results over time are **metrics**, saved files are **artifacts**, and the shelf of approved winners is the **model
registry**.

**Tiny example:** run 1 used learning rate 0.01 and reached 82% accuracy; run 2 used 0.001 and reached 85%. The tool
shows them side by side in a chart.

## MLflow

```python
import mlflow
mlflow.set_tracking_uri("http://localhost:5000")       # or a local ./mlruns folder by default
mlflow.set_experiment("ticket-classifier")

with mlflow.start_run(run_name="logreg-C1"):
    mlflow.log_params({"C": 1.0, "features": "tfidf"})
    for epoch, loss in enumerate(losses):
        mlflow.log_metric("val_loss", loss, step=epoch)
    mlflow.log_artifact("confusion.png")
    mlflow.sklearn.log_model(pipe, name="model", registered_model_name="ticket-classifier",
                             input_example=X_val[:2])

mlflow.sklearn.autolog()                               # logs params, metrics and the model for sklearn fits

client = mlflow.MlflowClient()
client.set_registered_model_alias("ticket-classifier", "champion", version=3)
model = mlflow.pyfunc.load_model("models:/ticket-classifier@champion")

# LLM apps: MLflow 3 tracing and GenAI evaluation
mlflow.anthropic.autolog()                             # also openai, langchain, ...: every call becomes a trace
@mlflow.trace
def answer(question): ...

from mlflow.genai.scorers import Correctness, Guidelines
results = mlflow.genai.evaluate(
    data=[{"inputs": {"question": "How long do refunds take?"},
           "expectations": {"expected_response": "5 business days"}}],
    predict_fn=answer,                                 # called with each row's inputs as keyword arguments
    scorers=[Correctness(), Guidelines(name="tone", guidelines="Polite and concise")],
)
# custom scorers: `from mlflow.genai import scorer` and decorate a function with @scorer
```

* MLflow is open source and self-hostable (tracking server plus a database plus artifact storage such as S3).
* Registry **aliases** (`@champion`, `@challenger`) replaced the old fixed stages (Staging/Production). Serving
  code loads by alias, and promotion is moving the alias.
* MLflow 3 added GenAI features: tracing, prompt registry, and LLM-judge evaluation.

## Weights & Biases

```python
import wandb
run = wandb.init(project="ticket-classifier", config={"lr": 3e-4, "batch_size": 32})
for step, (loss, acc) in enumerate(history):
    run.log({"train/loss": loss, "val/acc": acc}, step=step)
art = wandb.Artifact("tickets-v2", type="dataset"); art.add_file("train.jsonl"); run.log_artifact(art)
run.finish()

sweep_id = wandb.sweep({"method": "bayes", "metric": {"name": "val/acc", "goal": "maximize"},
                        "parameters": {"lr": {"min": 1e-5, "max": 1e-3}}}, project="ticket-classifier")
wandb.agent(sweep_id, function=train, count=20)
```

W&B is a hosted SaaS (with self-managed options), strong on live dashboards, sweeps, artifact lineage and team
reports. Its Weave product traces and evaluates LLM apps. Choose MLflow when you need open source and self-hosting
or a Databricks stack; choose W&B for collaboration and visualization, if a SaaS is acceptable.

What to log for every run, whatever the tool: the git commit, the data version (an artifact hash), all
hyperparameters, environment (library versions), seeds, metrics per step, and the final model with an input example
and signature.

## Runnable: a mini tracker

```python run
import json, hashlib

class Tracker:
    def __init__(self):
        self.runs = []
    def start_run(self, name, params):
        run = {"name": name, "params": params, "metrics": {}, "artifacts": {}}
        self.runs.append(run); return run
    def log_metric(self, run, key, value, step):
        run["metrics"].setdefault(key, []).append((step, value))
    def log_artifact(self, run, name, content):
        run["artifacts"][name] = hashlib.sha256(content.encode()).hexdigest()[:10]
    def best(self, metric, mode="min"):
        def final(r): return r["metrics"][metric][-1][1]
        return (min if mode == "min" else max)(self.runs, key=final)

t = Tracker()
for lr, losses in [(0.1, [1.0, 0.7, 0.9]), (0.01, [1.0, 0.8, 0.6]), (0.001, [1.0, 0.95, 0.9])]:
    r = t.start_run(f"lr={lr}", {"lr": lr})
    for step, v in enumerate(losses):
        t.log_metric(r, "val_loss", v, step)
    t.log_artifact(r, "config.json", json.dumps(r["params"], sort_keys=True))
b = t.best("val_loss")
print(b["name"], b["metrics"]["val_loss"][-1], b["artifacts"])
```

`best` uses the **final** value. Often you want the minimum over steps (the best checkpoint) instead. Trackers let you
choose, and it is a question worth asking in a design review.

## Exercise: compare runs on best-so-far

Write `leaderboard(runs, metric)` that returns `(name, best_value, best_step)` for each run, using the minimum value
over all steps (earliest step on ties), sorted by best value ascending.

```python exercise id=board
def leaderboard(runs, metric):
    # TODO
    return []

runs = [
    {"name": "a", "metrics": {"val_loss": [(0, 1.0), (1, 0.7), (2, 0.9)]}},
    {"name": "b", "metrics": {"val_loss": [(0, 1.0), (1, 0.8), (2, 0.6)]}},
    {"name": "c", "metrics": {"val_loss": [(0, 0.65), (1, 0.65), (2, 0.66)]}},
]
for row in leaderboard(runs, "val_loss"):
    print(row)
```

```text expect id=board
('b', 0.6, 2)
('c', 0.65, 0)
('a', 0.7, 1)
```

```python solution id=board
def leaderboard(runs, metric):
    rows = []
    for r in runs:
        step, value = min(r["metrics"][metric], key=lambda sv: (sv[1], sv[0]))
        rows.append((r["name"], value, step))
    return sorted(rows, key=lambda row: row[1])

runs = [
    {"name": "a", "metrics": {"val_loss": [(0, 1.0), (1, 0.7), (2, 0.9)]}},
    {"name": "b", "metrics": {"val_loss": [(0, 1.0), (1, 0.8), (2, 0.6)]}},
    {"name": "c", "metrics": {"val_loss": [(0, 0.65), (1, 0.65), (2, 0.66)]}},
]
for row in leaderboard(runs, "val_loss"):
    print(row)
```

## Interview check

**Q: What is the minimum you log to make a run reproducible?**
> Code version (git commit and dirty flag), data version (artifact or hash), every hyperparameter and config, seeds, library versions and hardware, the metrics per step, and the model artifact with its signature. Without the data version, "reproducible" is not true.

**Q: Registry stages versus aliases in MLflow?**
> Stages were a fixed set (None, Staging, Production, Archived). Aliases are named, movable pointers to versions (`@champion`). They are more flexible, allow several at once, and make promotion and rollback a pointer change. MLflow recommends aliases now.

**Q: MLflow or W&B?**
> MLflow: open source, self-hosted, a model registry and deployment tooling, native in Databricks. W&B: a hosted service with excellent dashboards, sweeps, artifact lineage and collaboration. Many teams use W&B for research and MLflow for the registry.

**Q: How does experiment tracking apply to LLM apps that you do not train?**
> Each prompt, model and retrieval configuration is a run. Log the configuration, the eval dataset version, per-example outputs and scores, cost and latency, and the traces of each call. MLflow tracing and GenAI evaluation, or W&B Weave, are built for this.

**Q: How do you avoid tracking slowing training?**
> Log scalars every N steps rather than every step, log asynchronously (both SDKs buffer in a background process or thread), and upload big artifacts at checkpoints only. Avoid syncing GPU tensors to the CPU just to log them.
