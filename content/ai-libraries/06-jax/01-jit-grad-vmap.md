---
title: "JAX transformations: jit, grad, vmap"
description: JAX as numpy plus composable function transformations, with grad and vmap re-implemented in numpy and the tracing rules behind jit.
minutes: 16
objectives:
  - Use grad, jit and vmap and compose them
  - Explain tracing, static arguments and why side effects disappear under jit
  - Compare JAX's functional style with PyTorch's
---

## Explain it like I'm 10

**What it is for:** JAX is numpy that can also run on GPUs and TPUs (Google's AI chips), plus three magic helpers
that take a function and give you back a new, better function.

**Analogy:** a kitchen gadget that improves recipes. `grad` turns "the recipe for a cake" into "the recipe for how
the cake changes if you add a bit more sugar" (the gradient). `vmap` turns "make one sandwich" into "make a whole
tray of sandwiches at once". `jit` (just-in-time compilation) reads the whole recipe once and works out the fastest
plan before cooking.

The rule JAX needs: functions must be **pure**. A pure function gives the same output for the same input and does not
change anything outside itself, like a calculator: no secret notes, no printing, no changing global variables.

**Tiny example:** `grad(lambda x: x ** 2)(3.0)` returns `6.0`.

## The real API

```python
import jax, jax.numpy as jnp

def loss(w, x, y):
    return jnp.mean((x @ w - y) ** 2)

g = jax.grad(loss)                         # gradient w.r.t. the first argument
gw = g(w, x, y)
val, gw = jax.value_and_grad(loss)(w, x, y)

fast = jax.jit(loss)                       # traced once per shape/dtype, compiled with XLA
per_example = jax.vmap(loss, in_axes=(None, 0, 0))    # map over the batch axis of x and y
per_ex_grads = jax.jit(jax.vmap(jax.grad(loss), in_axes=(None, 0, 0)))(w, x, y)   # composition

@jax.jit
def bad(x):
    print("tracing!")                      # runs once, during tracing, not on every call
    return x * 2

from functools import partial
@partial(jax.jit, static_argnames=["n"])   # n changes the program, so mark it static
def power(x, n):
    for _ in range(n):
        x = x * x
    return x
```

* **Tracing**: `jit` calls your function with abstract "tracer" values that carry only shape and dtype, records the
  operations, and compiles them with XLA. Python `if x > 0` on a traced value fails, so use `jnp.where` or
  `jax.lax.cond`. Loops over Python ints unroll; use `jax.lax.scan` or `fori_loop` for long loops.
* **Arrays are immutable**: `x[0] = 1` is an error. Write `x = x.at[0].set(1)`.
* Pytrees: JAX transformations work over nested dicts, lists and tuples of arrays, which is how Flax NNX, Equinox
  and Optax represent parameters.
* JAX dispatches asynchronously like CUDA: call `.block_until_ready()` before timing.

## Runnable: grad and vmap in numpy

`grad` here uses central finite differences (real JAX uses exact reverse-mode autodiff, as in the autograd lesson),
and `vmap` loops over an axis (real vmap rewrites the operations to be batched, with no loop).

```python run
import numpy as np

def grad(f, eps=1e-6):
    def g(w, *args):
        w = np.asarray(w, dtype=float); out = np.zeros_like(w)
        for i in np.ndindex(w.shape):
            e = np.zeros_like(w); e[i] = eps
            out[i] = (f(w + e, *args) - f(w - e, *args)) / (2 * eps)
        return out
    return g

def vmap(f, in_axes):
    def batched(*args):
        n = next(a.shape[ax] for a, ax in zip(args, in_axes) if ax is not None)
        outs = []
        for i in range(n):
            outs.append(f(*[a if ax is None else np.take(a, i, axis=ax) for a, ax in zip(args, in_axes)]))
        return np.stack(outs)
    return batched

def loss(w, x, y):
    return np.mean((x @ w - y) ** 2)

x = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]]); y = np.array([1.0, 2.0, 3.0]); w = np.array([0.1, 0.2])
print(np.round(grad(loss)(w, x, y), 4).tolist())
print(np.round(2 * x.T @ (x @ w - y) / len(y), 4).tolist())     # analytic gradient, same answer

per_example = vmap(lambda w, xi, yi: (xi @ w - yi) ** 2, in_axes=(None, 0, 0))
print(np.round(per_example(w, x, y), 4).tolist())
per_ex_grads = vmap(grad(lambda w, xi, yi: (xi @ w - yi) ** 2), in_axes=(None, 0, 0))
print(np.round(per_ex_grads(w, x, y), 4).tolist())
```

Per-example gradients are awkward in PyTorch (`torch.func.vmap` exists for this) and one line in JAX. They are used in
differential privacy and in data attribution.

## Exercise: a jit-safe clamp

Under `jit`, `if x > 0:` on an array fails. Rewrite `relu_clip(x, hi)` without Python `if` on array values, using
`np.where` (the same code works with `jnp.where`). It must also work on 2-D input, which the loop version cannot.

```python exercise id=where
import numpy as np

def relu_clip(x, hi):
    # TODO: 0 for negatives, x in [0, hi], hi above hi -- no Python if on x
    out = []
    for v in x:
        if v < 0: out.append(0.0)
        elif v > hi: out.append(hi)
        else: out.append(v)
    return np.array(out)

print(relu_clip(np.array([-2.0, 0.5, 3.0, 7.0]), 4.0).tolist())
print(relu_clip(np.array([[-1.0, 5.0], [2.0, -3.0]]), 4.0).tolist())   # must work on any shape
```

```text expect id=where
[0.0, 0.5, 3.0, 4.0]
[[0.0, 4.0], [2.0, 0.0]]
```

```python solution id=where
import numpy as np

def relu_clip(x, hi):
    return np.where(x < 0, 0.0, np.where(x > hi, hi, x))

print(relu_clip(np.array([-2.0, 0.5, 3.0, 7.0]), 4.0).tolist())
print(relu_clip(np.array([[-1.0, 5.0], [2.0, -3.0]]), 4.0).tolist())   # must work on any shape
```

## Interview check

**Q: Why does a `print` inside a jitted function run only once?**
> `jit` runs the Python function once with tracers to record the computation, then executes the compiled XLA program on later calls. Python side effects happen only during tracing. Use `jax.debug.print` for runtime values.

**Q: What makes JAX recompile?**
> A new input shape or dtype, or a new value of a static argument. Static arguments are hashed into the cache key. Changing a static argument every call or feeding many different shapes means recompiling every time.

**Q: How do you write `if` and loops in jitted code?**
> Use `jnp.where` for elementwise choices, `jax.lax.cond` or `switch` for branches on traced values, and `jax.lax.scan` or `fori_loop` for loops, which compile to one loop instead of unrolling.

**Q: JAX or PyTorch?**
> PyTorch dominates open-source model code, Hugging Face and most hiring. JAX is strong on TPUs, at very large scale with sharding (`jax.sharding`, `pjit`), and for research needing composable transformations such as per-example gradients or higher-order derivatives. Google's Gemma and many DeepMind models are trained in JAX.

**Q: How are model parameters handled without `nn.Module` state?**
> Parameters are an explicit pytree passed into pure functions, and optimizers (Optax) return new parameter and state pytrees. Libraries like Flax NNX and Equinox add module-like ergonomics on top while keeping the functional core.
