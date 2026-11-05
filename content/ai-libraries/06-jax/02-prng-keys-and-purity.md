---
title: Explicit PRNG keys and functional training
description: Why JAX has no global random state, how key splitting works, and what a functional training step looks like with Optax.
minutes: 12
objectives:
  - Split and use PRNG keys correctly
  - Write a pure training step that returns new parameters and optimizer state
  - Explain why key reuse is a bug
---

## Explain it like I'm 10

**What it is for:** making randomness repeatable even when work runs in parallel on many chips.

**Analogy:** numpy's randomness is like one shared bag of raffle tickets: whoever draws first changes what the next
person gets, so order matters. JAX gives you a **key** instead, like a master ticket. Before using it you **split** it
into new tickets, one for each job. The same master ticket always splits into the same tickets, wherever and in
whatever order the jobs run.

**Tiny example:** `k1, k2 = jax.random.split(key)` makes two independent tickets. Using the same ticket twice gives
the same "random" numbers twice, which is usually a bug.

## The real API

```python
import jax, jax.numpy as jnp, optax

key = jax.random.key(0)
key, sub = jax.random.split(key)
w = jax.random.normal(sub, (784, 10)) * 0.01
key, drop_key = jax.random.split(key)       # a fresh key for every random use

params = {"w": w, "b": jnp.zeros(10)}
opt = optax.adamw(3e-4)
opt_state = opt.init(params)

@jax.jit
def train_step(params, opt_state, x, y):
    def loss_fn(p):
        logits = x @ p["w"] + p["b"]
        return optax.softmax_cross_entropy_with_integer_labels(logits, y).mean()
    loss, grads = jax.value_and_grad(loss_fn)(params)
    updates, opt_state = opt.update(grads, opt_state, params)
    params = optax.apply_updates(params, updates)
    return params, opt_state, loss             # new values; nothing mutated
```

Compare PyTorch's `opt.step()`, which mutates parameters in place. In JAX the step is a pure function from
`(params, state, batch)` to `(params, state, loss)`, which is exactly what makes it jit-able, vmap-able and easy to
shard across devices.

## Runnable: a splittable key

JAX uses the Threefry counter-based generator. This toy version derives child keys from a hash of the parent, which
shows the property that matters: splitting is deterministic and independent of call order.

```python run
import hashlib, numpy as np

def split(key, n=2):
    return [int(hashlib.sha256(f"{key}:{i}".encode()).hexdigest()[:8], 16) for i in range(n)]

def normal(key, shape):
    return np.random.default_rng(key).standard_normal(shape)

root = 0
k_init, k_drop = split(root)
a = np.round(normal(k_init, 3), 4).tolist()
b = np.round(normal(k_init, 3), 4).tolist()
c = np.round(normal(k_drop, 3), 4).tolist()
print(a == b, a == c)                  # same key -> same numbers; different key -> different numbers

# order independence: workers can split in any order and get the same streams
w1, w2, w3 = split(k_drop, 3)
print(split(k_drop, 3)[::-1] == [w3, w2, w1])
```

## Exercise: per-step dropout keys

A common bug is using the same dropout key on every step, so the "random" mask never changes. Write
`step_keys(root, steps)` that returns one key per step by repeatedly splitting `key, sub = split(key)` and keeping
`sub`. Print whether all step keys are distinct, and whether calling it twice gives the same list.

```python exercise id=keys
import hashlib

def split(key, n=2):
    return [int(hashlib.sha256(f"{key}:{i}".encode()).hexdigest()[:8], 16) for i in range(n)]

def step_keys(root, steps):
    keys = []
    # TODO
    return keys

ks = step_keys(42, 5)
print(len(ks), len(set(ks)) == 5, step_keys(42, 5) == ks)
```

```text expect id=keys
5 True True
```

```python solution id=keys
import hashlib

def split(key, n=2):
    return [int(hashlib.sha256(f"{key}:{i}".encode()).hexdigest()[:8], 16) for i in range(n)]

def step_keys(root, steps):
    keys, key = [], root
    for _ in range(steps):
        key, sub = split(key)
        keys.append(sub)
    return keys

ks = step_keys(42, 5)
print(len(ks), len(set(ks)) == 5, step_keys(42, 5) == ks)
```

## Interview check

**Q: Why doesn't JAX have `np.random.seed`-style global state?**
> Global state is a side effect, which breaks purity and therefore `jit`, `vmap` and parallel execution. With explicit keys, the same program and key give the same numbers on any device and in any execution order.

**Q: What happens if you reuse a key?**
> You get identical random numbers: the same dropout mask every step, or identical initial weights in every layer. Split the key every time you need fresh randomness, and never use a key after splitting it.

**Q: How does a JAX training step differ from PyTorch's?**
> It is a pure function that takes parameters, optimizer state and a batch and returns new parameters, new state and metrics. Nothing is mutated. PyTorch mutates parameters and optimizer state in place with `opt.step()`.

**Q: What is Optax?**
> JAX's gradient-processing and optimizer library. Optimizers are composable gradient transformations (`optax.chain(optax.clip_by_global_norm(1.0), optax.adamw(lr))`) with `init` and `update` functions.

**Q: How would you vmap over random operations?**
> Split the key into one key per batch element (`jax.random.split(key, n)`) and vmap over the keys along with the data. Each element gets its own independent stream.
