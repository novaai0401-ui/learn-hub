---
title: Pipelines and ColumnTransformer
description: Chain preprocessing and a model into one estimator, handle mixed numeric and text columns, and avoid data leakage by construction.
minutes: 15
objectives:
  - Build a Pipeline with make_pipeline and named steps
  - Route columns with ColumnTransformer
  - Explain why pipelines prevent leakage in cross-validation
---

## Explain it like I'm 10

**What it is for:** before a model can learn, data has to be cleaned: numbers put on the same scale, words turned
into numbers, gaps filled. A **pipeline** joins all those cleaning steps and the model into one machine.

**Analogy:** a car wash. The car goes in one end and passes through soap, brushes, rinse and dryer in order. You do
not carry the car between machines by hand. A **ColumnTransformer** is a car wash with separate lanes: tyres go to
the tyre brush, windows to the window wiper, and everything joins up at the end.

**Why it matters:** **data leakage** means the model accidentally peeks at the test answers while studying, for
example by computing an average that includes test rows. The pipeline learns its cleaning only from the training
data, so it cannot peek.

**Tiny example:** `make_pipeline(StandardScaler(), LogisticRegression())` scales and then classifies, with one
`fit` and one `predict`.

## A pipeline is an estimator

A `Pipeline` calls `fit_transform` on every step except the last, and `fit` on the last. At predict time it calls
`transform` on each step, then `predict`. Because the whole thing is one estimator, you can cross-validate it,
grid-search it and pickle it.

```python run
import numpy as np
from sklearn.pipeline import make_pipeline, Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression

rng = np.random.default_rng(0)
X = rng.normal(size=(200, 3)) * [1, 100, 0.01]        # wildly different scales
y = (X[:, 0] + X[:, 1] / 100 + X[:, 2] * 100 > 0).astype(int)

pipe = make_pipeline(StandardScaler(), LogisticRegression())
pipe.fit(X[:150], y[:150])
print(list(pipe.named_steps))
print(round(pipe.score(X[150:], y[150:]), 4) > 0.9)
print(np.round(pipe.named_steps["standardscaler"].scale_, 2).tolist())

# step__param addresses a hyperparameter inside a step
pipe.set_params(logisticregression__C=0.1)
print(pipe.get_params()["logisticregression__C"])
```

## Mixed columns: ColumnTransformer

Real data mixes numbers, categories and free text. `ColumnTransformer` applies a different transformer to each
column group and concatenates the outputs side by side.

```python run
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import make_pipeline
from sklearn.linear_model import LogisticRegression

# columns: 0 = amount, 1 = plan, 2 = support message
X = np.array([
    [10.0, "free", "app crashes on login"],
    [99.0, "pro", "love the new export"],
    [12.0, "free", "crashes every time, refund please"],
    [80.0, "pro", "great support, thanks"],
    [15.0, "free", "login broken again"],
    [95.0, "pro", "export works great"],
], dtype=object)
y = np.array([1, 0, 1, 0, 1, 0])      # 1 = likely to churn

pre = ColumnTransformer([
    ("num", StandardScaler(), [0]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), [1]),
    ("txt", TfidfVectorizer(), 2),            # a scalar column, because Tfidf wants 1-D strings
])
model = make_pipeline(pre, LogisticRegression())
model.fit(X, y)
new = np.array([[11.0, "free", "it crashes"], [90.0, "enterprise", "great export"]], dtype=object)
print(model.predict(new).tolist())
print(pre.transform(X).shape)
```

Note `handle_unknown="ignore"`: the plan `"enterprise"` was never seen, so it becomes all zeros instead of
raising an error. In production, unseen categories are guaranteed to arrive eventually.

## Exercise: count the output columns

Using the same `pre` design, but with `OneHotEncoder(handle_unknown="ignore")` on the plan column and
`TfidfVectorizer()` on the text column, fit on the data below and print: the total number of output columns, the
plan categories learned, and the vocabulary size. Work out the answer by hand first.

```python exercise id=ctcols
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.feature_extraction.text import TfidfVectorizer

X = np.array([[1.0, "a", "red cat"], [2.0, "b", "red dog"], [3.0, "a", "blue cat"]], dtype=object)

pre = None  # TODO: ColumnTransformer with num (StandardScaler on [0]), cat ([1]), txt (2)
pre.fit(X)
print(pre.transform(X).shape[1])
print(pre.named_transformers_["cat"].categories_[0].tolist())
print(len(pre.named_transformers_["txt"].vocabulary_))
```

```text expect id=ctcols
7
['a', 'b']
4
```

```python solution id=ctcols
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.feature_extraction.text import TfidfVectorizer

X = np.array([[1.0, "a", "red cat"], [2.0, "b", "red dog"], [3.0, "a", "blue cat"]], dtype=object)

pre = ColumnTransformer([
    ("num", StandardScaler(), [0]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), [1]),
    ("txt", TfidfVectorizer(), 2),
])
pre.fit(X)
print(pre.transform(X).shape[1])
print(pre.named_transformers_["cat"].categories_[0].tolist())
print(len(pre.named_transformers_["txt"].vocabulary_))
```

By hand: 1 numeric column, plus 2 one-hot columns (a, b), plus 4 words (red, cat, dog, blue), gives 7.

## Interview check

**Q: How does a pipeline prevent leakage?**
> In cross-validation the whole pipeline is cloned and fitted on each training fold, so scalers, encoders and vectorizers learn their statistics only from that fold. If you scale the full dataset first and then cross-validate, the test folds' mean and variance have leaked into training.

**Q: How do you tune a hyperparameter inside a pipeline?**
> With the `step__param` naming convention, such as `{"logisticregression__C": [0.1, 1, 10]}` or `{"columntransformer__txt__ngram_range": [(1,1), (1,2)]}`, in `GridSearchCV` or `set_params`.

**Q: What does `handle_unknown="ignore"` do and when is it dangerous?**
> Unseen categories encode as all zeros instead of raising an error. It is the right default for serving, but it hides drift silently, so monitor how often unknown categories appear.

**Q: Why does `TfidfVectorizer` take a scalar column index in a ColumnTransformer?**
> Text vectorizers expect a 1-D sequence of strings. A list such as `[2]` passes a 2-D slice, while a scalar `2` passes a 1-D column. Numeric transformers want 2-D, so they take lists.

**Q: How do you get feature names out of a fitted pipeline?**
> `get_feature_names_out()` on the ColumnTransformer or pipeline, which prefixes each name with its transformer name, such as `cat__x1_free` or `txt__crashes`. You can also call `set_output(transform="pandas")` to get DataFrames.
