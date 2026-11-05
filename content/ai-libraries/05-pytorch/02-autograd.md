---
title: Autograd
description: How requires_grad, the dynamic graph, backward() and grad accumulation work, rebuilt as a 40-line reverse-mode engine.
minutes: 16
objectives:
  - Explain the dynamic computation graph and reverse-mode differentiation
  - Know why gradients accumulate and when to zero them
  - Use no_grad, detach and inference_mode correctly
---

## Explain it like I'm 10

**What it is for:** a neural network learns by nudging each of its numbers a little in the direction that makes its
mistakes smaller. To know which direction, you need the **gradient**: for every number, "if I increase this a tiny
bit, does the mistake go up or down, and by how much?" **Autograd** works this out automatically.

**Analogy:** a chain of dominoes. Forward, you push the first one and watch the chain fall to the end (the answer).
Backward, you walk from the end to the start asking "how much did each domino contribute to the last one falling?"
PyTorch writes down every step of the forward chain as it happens (the **computation graph**), then walks it backwards.

**Tiny example:** if `y = x * x` and `x = 3`, then nudging `x` up by a tiny bit raises `y` by about 6 times that bit,
so the gradient is 6.

## The real API

```python
import torch
x = torch.tensor(3.0, requires_grad=True)
y = x * x + 2 * x
y.backward()                 # dy/dx = 2x + 2
print(x.grad)                # tensor(8.)

y = x * x
y.backward()
print(x.grad)                # tensor(14.)  -- gradients ACCUMULATE: 8 + 6
x.grad = None                # what optimizer.zero_grad() does (set_to_none=True is the default)

with torch.no_grad():        # no graph recorded: evaluation, weight updates
    x -= 0.1 * 6
with torch.inference_mode(): # stricter and faster: tensors made here can never join a graph
    pred = x * 2
d = (x * 2).detach()         # same data, cut from the graph
```

* The graph is **dynamic** ("define by run"): it is rebuilt on every forward pass, so Python `if` and `for` work.
* `backward()` frees the graph by default. Calling it twice needs `retain_graph=True`.
* Only **leaf** tensors with `requires_grad=True` (parameters) keep `.grad`. Intermediates do not, unless you call
  `retain_grad()`.
* Accumulation is deliberate. It lets you add gradients from several micro-batches (**gradient accumulation**) before
  one optimizer step.

## Runnable: reverse-mode autograd in 40 lines

```python run
import math

class Value:
    def __init__(self, data, parents=(), op=""):
        self.data, self.grad = data, 0.0
        self._parents, self._op, self._backward = parents, op, lambda: None
    def __add__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data + o.data, (self, o), "+")
        def bw():
            self.grad += out.grad
            o.grad += out.grad
        out._backward = bw
        return out
    __radd__ = __add__
    def __mul__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data * o.data, (self, o), "*")
        def bw():
            self.grad += o.data * out.grad
            o.grad += self.data * out.grad
        out._backward = bw
        return out
    __rmul__ = __mul__
    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")
        def bw():
            self.grad += (1 - t * t) * out.grad
        out._backward = bw
        return out
    def backward(self):
        order, seen = [], set()
        def visit(v):
            if id(v) not in seen:
                seen.add(id(v))
                for p in v._parents:
                    visit(p)
                order.append(v)
        visit(self)
        self.grad = 1.0
        for v in reversed(order):          # reverse topological order
            v._backward()

x = Value(3.0)
y = x * x + 2 * x
y.backward()
print(y.data, x.grad)                      # 15.0, 8.0

# one neuron: out = tanh(w*x + b)
w, b, xi = Value(0.5), Value(-1.0), Value(2.0)
out = (w * xi + b).tanh()
out.backward()
print(round(out.data, 4), round(w.grad, 4), round(b.grad, 4))
```

`+=` in each backward function is the accumulation rule. It is needed because a value used twice (like `x` in
`x * x`) receives gradient from both uses.

## Exercise: add `pow` and check with finite differences

Add `__pow__` for a constant exponent `k` (d/dx of x^k is k x^(k-1)), compute the gradient of `f(x) = x**3 + 2*x`
at `x = 2`, and compare it with the central finite difference `(f(x+h) - f(x-h)) / 2h` with `h = 1e-5`.

```python exercise id=pow
class Value:
    def __init__(self, data, parents=()):
        self.data, self.grad, self._parents, self._backward = data, 0.0, parents, lambda: None
    def __add__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data + o.data, (self, o))
        def bw():
            self.grad += out.grad; o.grad += out.grad
        out._backward = bw
        return out
    def __mul__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data * o.data, (self, o))
        def bw():
            self.grad += o.data * out.grad; o.grad += self.data * out.grad
        out._backward = bw
        return out
    __rmul__ = __mul__
    # TODO: __pow__(self, k)
    def backward(self):
        order, seen = [], set()
        def visit(v):
            if id(v) not in seen:
                seen.add(id(v)); [visit(p) for p in v._parents]; order.append(v)
        visit(self); self.grad = 1.0
        for v in reversed(order): v._backward()

f = lambda x: x ** 3 + 2 * x
x = Value(2.0)
y = f(x)
y.backward()
h = 1e-5
fd = (f(2.0 + h) - f(2.0 - h)) / (2 * h)
print(y.data, x.grad, round(fd, 4))
```

```text expect id=pow
12.0 14.0 14.0
```

```python solution id=pow
class Value:
    def __init__(self, data, parents=()):
        self.data, self.grad, self._parents, self._backward = data, 0.0, parents, lambda: None
    def __add__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data + o.data, (self, o))
        def bw():
            self.grad += out.grad; o.grad += out.grad
        out._backward = bw
        return out
    def __mul__(self, o):
        o = o if isinstance(o, Value) else Value(o)
        out = Value(self.data * o.data, (self, o))
        def bw():
            self.grad += o.data * out.grad; o.grad += self.data * out.grad
        out._backward = bw
        return out
    __rmul__ = __mul__
    def __pow__(self, k):
        out = Value(self.data ** k, (self,))
        def bw():
            self.grad += k * self.data ** (k - 1) * out.grad
        out._backward = bw
        return out
    def backward(self):
        order, seen = [], set()
        def visit(v):
            if id(v) not in seen:
                seen.add(id(v)); [visit(p) for p in v._parents]; order.append(v)
        visit(self); self.grad = 1.0
        for v in reversed(order): v._backward()

f = lambda x: x ** 3 + 2 * x
x = Value(2.0)
y = f(x)
y.backward()
h = 1e-5
fd = (f(2.0 + h) - f(2.0 - h)) / (2 * h)
print(y.data, x.grad, round(fd, 4))
```

By hand: f(2) = 8 + 4 = 12, and f'(x) = 3x^2 + 2 = 14. Finite differences are how you test any hand-written
backward pass (`torch.autograd.gradcheck` does exactly this, in float64).

## Interview check

**Q: Why does PyTorch accumulate gradients instead of overwriting them?**
> So that gradients from several backward passes can be summed: gradient accumulation over micro-batches, multiple losses, or a parameter used in several places. The cost is that you must zero them (`optimizer.zero_grad()`) before each step, and forgetting that is a classic bug.

**Q: Why is reverse mode used for neural networks?**
> One reverse pass gives the gradient of a scalar loss with respect to all parameters, at a cost of a small multiple of the forward pass. Forward mode would need one pass per parameter. With millions of parameters and one loss, reverse mode wins.

**Q: `no_grad` versus `inference_mode` versus `detach`?**
> `no_grad` stops recording for a block, used for evaluation and manual weight updates. `inference_mode` also skips version counting and view tracking, so it is faster, but its tensors can never be used in autograd later. `detach` returns one tensor cut from the graph, sharing storage.

**Q: You call `backward()` twice and get "Trying to backward through the graph a second time". Why?**
> The graph's saved intermediate values are freed after the first backward to save memory. Pass `retain_graph=True` if you truly need two passes, or, usually, recompute the forward pass.

**Q: What is a leaf tensor?**
> A tensor created by the user rather than by an operation, typically a parameter with `requires_grad=True`. Leaves get `.grad` populated. Intermediate results have a `grad_fn` and do not keep `.grad` unless you call `retain_grad()`.
