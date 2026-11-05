---
title: Saving and serving models
description: Serialization formats and their risks (pickle, joblib, state_dict, safetensors, ONNX), versioning the preprocessing with the model, batch vs online serving, a minimal prediction service, and monitoring for drift.
minutes: 17
objectives:
  - Save and load a fitted model (pickle, joblib, a JSON artifact) and know what each needs at load time
  - Choose a serialization format and explain the security risks of pickle
  - Design batch vs online serving and drift monitoring
---

## Explain it like I'm 10

After training, a model must be saved, loaded elsewhere and used for real requests, safely, with someone watching it once live.

Story: a baker sends a cake recipe to another shop. It must include everything, including how to prepare the flour first (the preprocessing), or the other shop's cakes taste different.

Packaging matters. The Python format **pickle** is like a box that runs any instructions inside when opened, harmful if a stranger packed it. **safetensors** or plain JSON only hold numbers.

Serving comes in flavours: bake everything overnight (**batch**) or each order as it arrives (**online**). Roll out a new recipe by baking it quietly beside the old one unsold (**shadow**), then selling to a few customers (**canary**).

Customers change. Different ingredients arriving is **data drift**; the same ingredients now needing a different recipe is **concept drift**, which only real outcomes reveal.

Tiny example: a saved model with average 10 and spread 2 turns an input of 12 into (12 - 10) / 2 = 1 before applying its weights.

Words to know:

- **Serialization**: saving a model to a file.
- **ONNX**: a portable model format runnable from many languages.
- **Artifact**: the saved bundle of model, preprocessing and version.
- **PSI**: a score comparing live features with training.
- **Prior shift**: the base rate of the answer changing.
- **Train-serve skew**: features computed differently online and offline.

## Formats

| Format | What | Notes |
|---|---|---|
| `pickle` / `joblib` | Python objects (scikit-learn pipelines) | **executes code on load**: never load untrusted files; tied to library versions |
| `skops` | safer scikit-learn persistence | lets you audit types before loading |
| PyTorch `state_dict` via `torch.save` | dict of tensors | load with `torch.load(path, weights_only=True)` (the default since PyTorch 2.6) |
| **safetensors** | raw tensors + JSON header | no code execution, memory-mappable, the Hugging Face default |
| **ONNX** | a portable graph | serve with ONNX Runtime from any language; TensorRT for NVIDIA |
| `torch.export` (TorchScript is deprecated) | a graph of a PyTorch model | deploy without Python model code; feeds ONNX, AOTInductor, ExecuTorch |
| JSON / npz | small, transparent weights | what we can use here |

**Save the preprocessing with the model.** The scaler, encoder, vocabulary and thresholds are part of the
model; losing or re-fitting them causes train/serve skew. A scikit-learn `Pipeline` bundles them.

```python run
import io, json, pickle
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(5, 2, size=(400, 6)); y = (X @ np.array([1, -1, 0.5, 0, 0, 2]) + rng.normal(0, 1, 400) > 15).astype(int)

class ScaledLogReg:                                   # a tiny stand-in for make_pipeline(StandardScaler(), LogisticRegression())
    def fit(self, X, y, steps=500, lr=0.5):
        self.mean_, self.scale_ = X.mean(0), X.std(0); Z = (X - self.mean_) / self.scale_
        self.coef_ = np.zeros(X.shape[1]); self.intercept_ = 0.0
        for _ in range(steps):
            p = 1 / (1 + np.exp(-(Z @ self.coef_ + self.intercept_)))
            self.coef_ -= lr * Z.T @ (p - y) / len(y); self.intercept_ -= lr * float(np.mean(p - y))
        return self
    def predict(self, X):
        return ((((X - self.mean_) / self.scale_) @ self.coef_ + self.intercept_) >= 0).astype(int)

model = ScaledLogReg().fit(X, y)
buf = io.BytesIO(); pickle.dump(model, buf)          # joblib.dump(model, "model.joblib") on disk
print("pickle stores a reference to the class:", b"ScaledLogReg" in buf.getvalue())
restored = pickle.loads(buf.getvalue())              # only works where that class can be imported
print("pickle round trip predictions equal:", np.array_equal(restored.predict(X), model.predict(X)))

# A transparent, code-free format: just the numbers needed to recompute predictions
artifact = {"model_version": "1.0.0", "features": [f"x{i}" for i in range(6)],
            "mean": model.mean_.tolist(), "scale": model.scale_.tolist(),
            "coef": model.coef_.tolist(), "intercept": model.intercept_, "threshold": 0.5}
blob = json.dumps(artifact)
a = json.loads(blob)
def predict(x):
    z = ((np.asarray(x) - a["mean"]) / a["scale"]) @ np.array(a["coef"]) + a["intercept"]
    return (1 / (1 + np.exp(-z)) >= a["threshold"]).astype(int)
print("json artifact predictions equal:", np.array_equal(predict(X), model.predict(X)))
print("artifact is plain JSON under 1 KB:", len(blob) < 1024)
```

The pickle bytes contain the **name** of the class (`__main__.ScaledLogReg` here), not its code, so
loading needs the same code importable at the same path, and usually the same library versions. That
is why a scikit-learn pickle from 1.5 may fail or warn under 1.7, and why the JSON artifact (numbers +
a documented formula) is the more portable contract. The real scikit-learn version (static; importing
sklearn costs seconds in the browser):

```python
import joblib, sklearn
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X, y)
joblib.dump(pipe, "model-1.0.0.joblib")                  # pickle underneath: trusted sources only
meta = {"model_version": "1.0.0", "sklearn": sklearn.__version__, "features": feature_names}
pipe = joblib.load("model-1.0.0.joblib")                 # same sklearn version as at save time

import skops.io as sio                                   # pip install skops: audit types before loading
sio.dump(pipe, "model.skops")
unknown = sio.get_untrusted_types(file="model.skops")    # review this list, then:
pipe = sio.load("model.skops", trusted=unknown)
```

Why pickle is dangerous, concretely: unpickling calls whatever `__reduce__` says.

```python run
import pickle
class Evil:
    def __reduce__(self):
        return (print, ("this ran during pickle.loads: it could have been os.system(...)",))
payload = pickle.dumps(Evil())
pickle.loads(payload)
```

## Serving patterns

* **Batch (offline)**: score a table nightly, write predictions to a database. Simple, cheap, high throughput; stale between runs.
* **Online (real time)**: an HTTP/gRPC service. Latency budgets, autoscaling, feature freshness. Features must be computed the same way as in training (a feature store helps).
* **Streaming**: score events from Kafka as they arrive.
* **Edge**: on device (ONNX, Core ML, TFLite), quantized.

A minimal online service (static):

```python
from fastapi import FastAPI
from pydantic import BaseModel
import joblib, numpy as np

app = FastAPI()
model = joblib.load("model-1.0.0.joblib")       # load ONCE at startup (lifespan), not per request

class Features(BaseModel):
    values: list[float]

@app.post("/v1/predict")
def predict(f: Features):                         # def: sklearn is CPU-bound and sync
    p = float(model.predict_proba(np.array([f.values]))[0, 1])
    return {"probability": p, "model_version": "1.0.0"}
```

Dedicated servers handle batching, GPUs and versioning for you: NVIDIA Triton, BentoML, TorchServe (now in limited maintenance),
KServe/Seldon on Kubernetes, and for LLMs vLLM or TGI. **Dynamic batching** (group requests arriving
within a few milliseconds) multiplies GPU throughput.

## Rollout and monitoring

Version every model, deploy behind a **shadow** (scores traffic, results not used) or **canary**
(small % of traffic) before full rollout, and keep the previous version for instant rollback. Monitor:
latency and errors, input feature drift (PSI, KS test), prediction drift, and the business metric when
labels arrive. Retrain on a schedule or on drift alerts.

Name the kind of drift precisely, because the fixes differ:

| Drift | What changes | Detect with | Typical fix |
|---|---|---|---|
| **data (covariate) drift** | P(x): inputs look different (new market, new device) | PSI / KS on features, no labels needed | often fine if P(y\|x) holds; check slices, retrain if performance drops |
| **prior (label) shift** | P(y): base rate changes (fraud wave) | prediction mean, label rate | recalibrate or adjust the threshold |
| **concept drift** | P(y\|x): the same input now means something else (fraudsters adapt, tastes change) | performance on fresh labels only | retrain on recent data, shorter windows, online learning |
| **training-serving skew** | the features are computed differently online and offline | compare logged serving features with recomputed offline ones | one shared feature pipeline or feature store |

Feature drift monitoring cannot see concept drift: inputs can look identical while the right answer
changed. That is why delayed-label performance monitoring is not optional.

```python run
import numpy as np
def psi(expected, actual, bins=10):
    edges = np.quantile(expected, np.linspace(0, 1, bins + 1)); edges[0], edges[-1] = -np.inf, np.inf
    e = np.histogram(expected, edges)[0] / len(expected)
    a = np.histogram(actual, edges)[0] / len(actual)
    e, a = np.clip(e, 1e-6, None), np.clip(a, 1e-6, None)
    return float(((a - e) * np.log(a / e)).sum())
rng = np.random.default_rng(0)
train_feature = rng.normal(0, 1, 5000)
for shift in [0.0, 0.1, 0.5]:
    live = rng.normal(shift, 1, 5000)
    v = psi(train_feature, live)
    print(f"mean shift {shift}: PSI {v:.3f} -> {'stable' if v < 0.1 else 'moderate drift' if v < 0.25 else 'significant drift'}")
```

The usual rule of thumb: PSI below 0.1 is stable, 0.1 to 0.25 is worth watching, above 0.25 is significant.

## Exercise: a self-contained model artifact

Save the linear model below to a JSON string containing `version`, `mean`, `std`, `w`, `b`. Load it back
into `predict(x)` and print the predictions for `X_new` rounded to 3.

```python exercise id=artifact
import json, numpy as np
mean, std = np.array([10.0, 0.5]), np.array([2.0, 0.1])
w, b = np.array([0.8, -1.2]), 0.3
X_new = np.array([[12.0, 0.6], [8.0, 0.4]])
# TODO: blob = json.dumps({...}); a = json.loads(blob); predict = standardize then w.x + b
print(np.round(np.zeros(2), 3))
```

```text expect id=artifact
[-0.1  0.7]
```
```python solution id=artifact
import json, numpy as np
mean, std = np.array([10.0, 0.5]), np.array([2.0, 0.1])
w, b = np.array([0.8, -1.2]), 0.3
X_new = np.array([[12.0, 0.6], [8.0, 0.4]])
blob = json.dumps({"version": "1.0.0", "mean": mean.tolist(), "std": std.tolist(), "w": w.tolist(), "b": b})
a = json.loads(blob)
def predict(X):
    return ((X - np.array(a["mean"])) / np.array(a["std"])) @ np.array(a["w"]) + a["b"]
print(np.round(predict(X_new), 3))
```

By hand: row 1 standardizes to (1, 1), giving 0.8 - 1.2 + 0.3 = -0.1; row 2 to (-1, -1), giving 0.7.

## Interview check

**Q: Why is loading a pickle file dangerous?**
> Unpickling can execute arbitrary code through `__reduce__`, so a malicious model file is remote code execution. Only load pickles you produced, prefer safetensors/ONNX/skops for sharing, and use `torch.load(weights_only=True)`.

**Q: What do you need to save besides the weights?**
> All preprocessing (scalers, encoders, tokenizers, vocabularies), the decision threshold, feature order and schema, the model version, library versions, and the training data/code versions for lineage. Serve them together so training and serving compute features identically.

**Q: Batch vs online inference?**
> Batch precomputes predictions on a schedule: cheap, simple, high throughput, but stale and limited to known entities. Online computes on request: fresh and handles new inputs, but needs low latency, autoscaling, and online feature computation. Many systems mix them.

**Q: How do you roll out a new model safely?**
> Offline evaluation, then shadow deployment to compare predictions on live traffic, then a canary or A/B test on a small share with guardrail metrics, then gradual ramp-up with automated rollback. Keep the old version deployable.

**Q: How do you detect model drift?**
> Monitor input distributions against the training baseline (PSI, KS, Jensen-Shannon), prediction distributions, data quality (missing values, schema changes), and when labels arrive, actual performance. Alert on thresholds and investigate before blind retraining.
