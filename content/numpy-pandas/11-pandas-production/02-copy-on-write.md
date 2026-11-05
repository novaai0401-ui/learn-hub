---
title: Copy-on-Write in pandas 3
description: The view/copy confusion behind SettingWithCopyWarning, what Copy-on-Write guarantees, why chained assignment no longer works in pandas 3, how lazy copies make methods cheap, to_numpy read-only views, and how to migrate from pandas 2.x.
minutes: 15
objectives:
  - Explain the old SettingWithCopyWarning problem
  - State the Copy-on-Write rules in pandas 3
  - Migrate code that relied on views or chained assignment
---

## Explain it like I'm 10

Old pandas had a confusing rule. When you took part of a table, sometimes you got **binoculars** looking at the
original (a view: writing on it changed the original), and sometimes you got a **photocopy** (a copy: writing on it
changed nothing). You often could not tell which, so pandas shouted a warning: `SettingWithCopyWarning`.

**Copy-on-Write** (CoW) fixes this with one simple rule: **anything you take out of a table behaves like a
photocopy.** Changing it never changes the original. And the clever bit: pandas does not actually photocopy until
somebody writes (that is the "copy *on write*"), so it is still fast.

Tiny example: `col = df["a"]; col[0] = 99` leaves `df` unchanged under CoW.

Words used below: **chained assignment** = assigning through two brackets in a row, `df[mask]["a"] = 1`;
**lazy copy** = sharing memory until a write happens.

## The rules (pandas 3.0, January 2026)

| Before (pandas 1.x/2.x default) | pandas 3 (CoW always on) |
|---|---|
| A subset could be a view or a copy depending on internals | Every indexing result and method result behaves as a copy |
| `df[mask]["a"] = 1` sometimes worked, usually warned | Chained assignment **never** updates `df` (emits `ChainedAssignmentError` warning) |
| `SettingWithCopyWarning` | Removed |
| Defensive `.copy()` everywhere | Not needed |
| Methods like `reset_index`, `rename`, `set_index` copied data | They return lazy copies sharing memory until written |
| `mode.copy_on_write` option | Has no effect, deprecated, to be removed in 4.0 |

```python run
import pandas as pd

if pd.__version__ < "3":                    # pandas 2.x in the browser: opt in to the pandas 3 behaviour
    pd.set_option("mode.copy_on_write", True)

df = pd.DataFrame({"a": [1, 2, 3], "b": [10, 20, 30]})
col = df["a"]
col.iloc[0] = 99                             # modifies only col
print(df["a"].tolist(), col.tolist())

sub = df[df["b"] > 10]
sub.loc[:, "b"] = 0                          # sub is its own object; no warning, df untouched
print(df["b"].tolist(), sub["b"].tolist())

df.loc[df["b"] > 10, "a"] = -1               # the correct way to update df: one loc call
print(df["a"].tolist())

r = df.reset_index(drop=True)                # lazy copy: no data copied yet
print(r is df, r["a"].tolist())
```

## What breaks when you upgrade

```python
# 1. Chained assignment: silently no longer updates df (warns ChainedAssignmentError)
df["a"][0] = 5                   # -> df.loc[0, "a"] = 5
df[df.x > 0]["y"] = 1            # -> df.loc[df.x > 0, "y"] = 1
df["a"].fillna(0, inplace=True)  # -> df["a"] = df["a"].fillna(0)   (inplace on a column no longer reaches df)

# 2. Relying on a view to propagate
arr = df["a"].to_numpy()         # read-only view under CoW
arr[0] = 1                       # ValueError: assignment destination is read-only
arr = df["a"].to_numpy().copy()  # take an explicit copy if you need to write

# 3. Code that mutated a subset expecting the parent to change: write back with loc instead
```

Migration path from the pandas docs: upgrade to pandas 2.3 first, enable `pd.options.mode.copy_on_write = "warn"`
to surface every place behaviour will change, fix them, then move to 3.0.

## Why CoW also speeds things up

Without CoW, many methods copied data defensively, so a 10-step chain could copy a big frame 10 times. With CoW,
results share buffers and only the first write triggers a real copy (per column block). Method chains become
cheap, and `inplace=True` loses most of its (mostly imaginary) performance reason.

## Exercise: fix the chained assignment

The function tries to set `bonus` to 100 for rows with `score >= 90` but uses chained assignment, which does nothing
under Copy-on-Write. Fix it and print the bonus list.

```python exercise id=cow
import pandas as pd

if pd.__version__ < "3":
    pd.set_option("mode.copy_on_write", True)

df = pd.DataFrame({"score": [95, 80, 91, 70], "bonus": [0, 0, 0, 0]})

def give_bonus(df):
    # BUG: chained assignment - df[...]["bonus"] = 100 never reaches df under CoW
    # TODO: rewrite with a single .loc call
    return df

df = give_bonus(df)
print(df["bonus"].tolist())
```

```text expect id=cow
[100, 0, 100, 0]
```

```python solution id=cow
import pandas as pd

if pd.__version__ < "3":
    pd.set_option("mode.copy_on_write", True)

df = pd.DataFrame({"score": [95, 80, 91, 70], "bonus": [0, 0, 0, 0]})

def give_bonus(df):
    df.loc[df["score"] >= 90, "bonus"] = 100
    return df

df = give_bonus(df)
print(df["bonus"].tolist())
```

## Exercise: predict the output

Predict, then print: after `s = df["x"]; s.iloc[1] = 0`, the list `df["x"]` and the list `s`, under Copy-on-Write.

```python exercise id=predictcow
import pandas as pd

if pd.__version__ < "3":
    pd.set_option("mode.copy_on_write", True)

df = pd.DataFrame({"x": [1, 2, 3]})
# TODO
```

```text expect id=predictcow
[1, 2, 3] [1, 0, 3]
```

```python solution id=predictcow
import pandas as pd

if pd.__version__ < "3":
    pd.set_option("mode.copy_on_write", True)

df = pd.DataFrame({"x": [1, 2, 3]})
s = df["x"]
s.iloc[1] = 0
print(df["x"].tolist(), s.tolist())
```

## Interview check

**Q: What is SettingWithCopyWarning?**
> A pandas 1.x/2.x warning when you assign into an object that might be a copy of a slice, so the write may not
> reach the original. It is removed in pandas 3.

**Q: What does Copy-on-Write guarantee?**
> Any object derived from another (indexing or method result) behaves as an independent copy; modifying one never
> modifies another. Copies are lazy: memory is shared until a write.

**Q: Why does `df["a"][0] = 5` not work in pandas 3?**
> It is chained assignment: `df["a"]` returns a new (lazy-copy) Series, and the write goes to it. Use `df.loc[0, "a"] = 5`.

**Q: Is `.copy()` still needed?**
> Rarely; only to break memory sharing explicitly, for example before handing a NumPy array to code that writes to it.

**Q: How do you migrate to pandas 3 safely?**
> Upgrade to 2.3, fix all deprecation warnings, turn on CoW warning mode, replace chained assignment and
> column-level `inplace=True`, check `dtype == object` string checks, and datetime unit assumptions.
