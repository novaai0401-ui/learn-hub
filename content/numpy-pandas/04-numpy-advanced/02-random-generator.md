---
title: The random Generator API
description: np.random.default_rng versus the legacy global RandomState, bit generators, SeedSequence spawning for parallel streams, common distributions, permutations and a Monte Carlo estimate.
minutes: 13
objectives:
  - Use Generator instead of np.random.seed
  - Create independent reproducible streams with spawn
  - Run and judge a seeded Monte Carlo experiment
---

## Explain it like I'm 10

A computer cannot really roll dice, so it uses a **pseudo-random generator**: a recipe that produces numbers that *look* random. If you start the recipe from the same **seed** (starting number), you get exactly the same "random" numbers again, which is great for tests.

Tiny example: `rng = np.random.default_rng(42)` then `rng.integers(0, 10, 3)` gives the same three digits every time you run it.

The old way, `np.random.seed`, is like one shared dice for the whole school: anyone who rolls it changes what you get next. The new way gives each person their own dice (a **Generator** object).

Words used below: **stream** = the sequence of numbers a generator produces; **spawn** = make independent child dice for parallel workers; **Monte Carlo** = estimating an answer by lots of random tries.

## Legacy versus modern

| Legacy (avoid in new code) | Modern |
|---|---|
| `np.random.seed(0)` sets **global** state | `rng = np.random.default_rng(0)` local object |
| `np.random.rand(3)` | `rng.random(3)` |
| `np.random.randint(0, 10, 5)` | `rng.integers(0, 10, 5)` (`endpoint=False` by default) |
| `np.random.randn(3)` | `rng.standard_normal(3)` |
| `RandomState` uses MT19937 | `Generator` uses PCG64 by default |

The legacy API is frozen: its streams are kept bit-for-bit stable forever, which is also why it gets no
improvements. A global seed is shared mutable state: any library call that draws numbers shifts your stream.
A `Generator` you pass explicitly makes code testable and thread-safe per object.

The Generator's streams are **not** guaranteed identical across NumPy versions for every method (NumPy
reserves the right to fix bugs in distribution algorithms), so for golden test outputs, round your numbers
or compare statistics.

```python run
import numpy as np

rng = np.random.default_rng(42)
print(rng.integers(0, 10, size=5))
print(np.round(rng.normal(loc=0, scale=1, size=3), 4))
print(rng.choice(["a", "b", "c"], size=4, p=[0.5, 0.25, 0.25]))
print(rng.permutation(5), type(rng.bit_generator).__name__)
again = np.random.default_rng(42)
print(again.integers(0, 10, size=5))     # same seed, same stream
```

## Parallel streams: spawn, never seed+i

Seeding workers with `seed + i` can produce correlated streams for some generators. Spawn independent
children from a `SeedSequence` (or `rng.spawn(n)` on a Generator, NumPy 1.25+):

```python run
import numpy as np

children = np.random.default_rng(7).spawn(3)
print([int(c.integers(0, 1000)) for c in children])
ss = np.random.SeedSequence(7)
print([int(np.random.default_rng(s).integers(0, 1000)) for s in ss.spawn(3)])
```

## Monte Carlo

Estimate pi by sampling points in the unit square and counting those inside the quarter circle. The error
shrinks like `1/sqrt(n)`: 100x more samples for one more digit.

```python run
import numpy as np

rng = np.random.default_rng(0)
for n in [1_000, 100_000]:
    pts = rng.random((n, 2))
    est = 4 * float(((pts ** 2).sum(axis=1) <= 1).mean())
    print(n, abs(est - np.pi) < 5 / np.sqrt(n))
```

## Exercise: bootstrap a confidence interval

With `rng = np.random.default_rng(1)`, draw 2000 bootstrap resamples (with replacement) of `data`, compute
each resample's mean, and print whether the 2.5th..97.5th percentile interval contains 5.0 and whether its
width is below 3. Print two booleans.

```python exercise id=boot
import numpy as np

data = np.array([4.1, 5.3, 6.0, 4.8, 5.5, 3.9, 6.2, 5.1, 4.7, 5.6])
rng = np.random.default_rng(1)
# TODO
```

```text expect id=boot
True True
```

```python solution id=boot
import numpy as np

data = np.array([4.1, 5.3, 6.0, 4.8, 5.5, 3.9, 6.2, 5.1, 4.7, 5.6])
rng = np.random.default_rng(1)
idx = rng.integers(0, data.size, size=(2000, data.size))
means = data[idx].mean(axis=1)
lo, hi = np.percentile(means, [2.5, 97.5])
print(bool(lo <= 5.0 <= hi), bool(hi - lo < 3))
```

The data mean is 5.12 with a standard error near 0.23, so the interval is roughly 4.7 to 5.6.

## Exercise: shuffle a train/test split

With `default_rng(0)`, permute the row indices of a 10-row dataset, take the first 8 for training and the
rest for test, and print the sizes and whether the two sets are disjoint and cover all rows.

```python exercise id=split
import numpy as np

n = 10
rng = np.random.default_rng(0)
# TODO
```

```text expect id=split
8 2 True True
```

```python solution id=split
import numpy as np

n = 10
rng = np.random.default_rng(0)
perm = rng.permutation(n)
train, test = perm[:8], perm[8:]
print(train.size, test.size, len(set(train) & set(test)) == 0, sorted(set(train) | set(test)) == list(range(n)))
```

## Interview check

**Q: Why prefer `default_rng` over `np.random.seed`?**
> No hidden global state, better default algorithm (PCG64), better API, and easy independent streams with
> `spawn`. Pass the Generator explicitly into functions.

**Q: How do you get reproducible parallel random streams?**
> `SeedSequence(seed).spawn(n)` or `rng.spawn(n)`, one child per worker. Avoid `seed + worker_id`.

**Q: `integers(0, 10)` includes 10?**
> No, high is exclusive unless `endpoint=True`.

**Q: How fast does Monte Carlo error shrink?**
> Proportional to `1/sqrt(n)`.

**Q: Are Generator streams stable across NumPy versions?**
> Bit generators are; some distribution methods can change. Legacy `RandomState` is frozen for compatibility.
