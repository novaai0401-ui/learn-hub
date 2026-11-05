---
title: Grill-me mock round
description: A strict mock interview - each opening question is followed by three escalating follow-ups, with model answers and a runnable check for the claims that are easiest to get wrong.
minutes: 25
objectives:
  - Hold up under three levels of follow-up on each core topic
  - Back answers with mechanisms, numbers and code
---

## Explain it like I'm 10

A "grill me" round is a quiz where the quizmaster keeps digging: you answer, they ask "why?", then "what if?", then
"prove it". Like a friend who asks "why is the sky blue?", then "why does blue light scatter more?", then "how do you
know?". Practise by answering out loud before reading the model answer.

Tiny example: "What is a view?" "A window onto the same memory." "Why?" "So slicing is free." "Prove it."
"`np.shares_memory(a, a[1:])` is True."

Words used below: **mock** = a practice interview; **escalating** = each question goes one level deeper;
**model answer** = a good answer to compare yours against.

## Round 1: memory model

**Q: What is an ndarray?**
> A buffer plus dtype, shape and strides (and flags/offset).

*Follow-up 1: What are the strides of a C-ordered (100, 200) float32 array?*
> (800, 4): one row is 200 x 4 bytes.

*Follow-up 2: And of its transpose? Is summing along axis 0 slower than axis 1?*
> (4, 800). Reducing across non-contiguous memory touches more cache lines; NumPy reorders loops to iterate
> contiguous memory where it can, so the gap is smaller than naive reasoning suggests, but it exists for large arrays.

*Follow-up 3: When does `reshape` silently copy, and how would you force an error instead?*
> When the new shape cannot be expressed with strides (e.g. after a transpose). Assigning `a.shape = new` raises
> instead of copying, and `np.shares_memory` verifies.

## Round 2: broadcasting and precision

**Q: Normalise each row of X to unit L2 norm.**
> `X / np.linalg.norm(X, axis=1, keepdims=True)`.

*Follow-up 1: A row is all zeros. What happens?*
> 0/0 gives NaN with a RuntimeWarning. Guard with `np.maximum(norm, eps)` or `np.divide(..., where=norm > 0, out=zeros)`.

*Follow-up 2: X is float32 and huge. Any precision issue in the norm?*
> Squares can overflow float32 (above about 1.8e19) or lose precision; accumulate in float64 (`dtype=np.float64` in
> the sum) or scale first.

*Follow-up 3: Memory?*
> The division creates one full-size result; do it in place with `X /= norms` if X can be overwritten.

## Round 3: pandas joins and groupby

**Q: Revenue per customer segment from orders and customers.**
> Merge orders to customers (m:1), then groupby segment and sum.

*Follow-up 1: Revenue doubled after the merge. Why, and how do you prevent it?*
> Duplicate customer ids in the dimension table; `validate="m:1"`, and deduplicate customers first.

*Follow-up 2: Orders with no customer row disappeared. Why?*
> Default `how="inner"`; use `how="left"` and label unmatched as "unknown", checking counts with `indicator=True`.

*Follow-up 3: The segment column is categorical and the report shows segments with 0 revenue. Why?*
> `observed=False` (the pre-pandas-3 default) includes unobserved categories; pass `observed=True`.

## Round 4: Copy-on-Write

**Q: This code ran fine for years and now does nothing: `df[df.status == "x"]["flag"] = True`. Why?**
> pandas 3 Copy-on-Write: chained assignment writes to a temporary object. Use one `loc`.

*Follow-up 1: Did it really work before?*
> Sometimes: whether the intermediate was a view or copy depended on internals, which is exactly why there was a
> `SettingWithCopyWarning`.

*Follow-up 2: Does CoW make pandas slower because of extra copying?*
> No, usually faster: copies are lazy and many methods that used to copy now share memory until written.

*Follow-up 3: `arr = df["a"].to_numpy(); arr[0] = 1` raises. Why?*
> Under CoW the returned array is a read-only view to protect the DataFrame; copy it to write.

```python run
import numpy as np
import pandas as pd

X = np.array([[3.0, 4.0], [0.0, 0.0]])
n = np.linalg.norm(X, axis=1, keepdims=True)
out = np.zeros_like(X)
np.divide(X, n, out=out, where=n > 0)
print(out)
orders = pd.DataFrame({"cust": [1, 2, 3], "amt": [10, 20, 30]})
custs = pd.DataFrame({"cust": [1, 1, 2], "seg": ["a", "a", "b"]})
print(orders.merge(custs, on="cust")["amt"].sum(), orders["amt"].sum())
try:
    orders.merge(custs, on="cust", validate="m:1")
except pd.errors.MergeError:
    print("caught duplicate keys")
```

## Exercise: fix the report

Fix `report` so that it counts each order once even though `custs` has a duplicate row, keeps orders without a
customer under segment `"unknown"`, and returns revenue per segment as a dict.

```python exercise id=report
import pandas as pd

orders = pd.DataFrame({"cust": [1, 2, 3, 1], "amt": [10, 20, 30, 5]})
custs = pd.DataFrame({"cust": [1, 1, 2], "seg": ["a", "a", "b"]})

def report(orders, custs):
    m = orders.merge(custs, on="cust")          # BUG: duplicates and inner join
    return m.groupby("seg")["amt"].sum().to_dict()
    # TODO

print({k: int(v) for k, v in report(orders, custs).items()})
```

```text expect id=report
{'a': 15, 'b': 20, 'unknown': 30}
```

```python solution id=report
import pandas as pd

orders = pd.DataFrame({"cust": [1, 2, 3, 1], "amt": [10, 20, 30, 5]})
custs = pd.DataFrame({"cust": [1, 1, 2], "seg": ["a", "a", "b"]})

def report(orders, custs):
    dim = custs.drop_duplicates("cust")
    m = orders.merge(dim, on="cust", how="left", validate="m:1")
    m["seg"] = m["seg"].fillna("unknown")
    return m.groupby("seg")["amt"].sum().to_dict()

print({k: int(v) for k, v in report(orders, custs).items()})
```

## Interview check

**Q: Strides of a (100, 200) float32 C array?**
> (800, 4).

**Q: Unit-normalise rows safely?**
> Divide by `norm(axis=1, keepdims=True)` with `where=norm > 0` and a zero-filled `out`.

**Q: Revenue doubled after a merge?**
> Duplicate keys on the right; deduplicate and `validate="m:1"`.

**Q: Why does chained assignment fail in pandas 3?**
> CoW: the intermediate is a separate object.

**Q: Why is `to_numpy()` read-only under CoW?**
> It may share memory with the DataFrame; writes would bypass CoW, so pandas marks it read-only.
