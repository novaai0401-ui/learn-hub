---
title: A tiny autograd engine
description: Build a micrograd-style scalar autograd engine with operator overloading, a topological sort and per-op backward closures, then train a small neural net with it, and see how PyTorch autograd does the same thing.
minutes: 22
objectives:
  - Implement a Value class that records a computational graph
  - Implement backward() with a topological sort and gradient accumulation
  - Train a neuron and an MLP using only the engine
---

## Explain it like I'm 10

An **autograd engine** works out gradients for you automatically. You write normal maths; it figures out how every number affected the final result. PyTorch does exactly this, and in this lesson you build a tiny one.

Story: every number is a bead on a string, and each bead remembers which beads made it and how: "I am 4, made by multiplying 2 and -3, then adding 10." Ask the last bead "who is to blame for you?" and it passes blame to the beads that made it, they pass it to theirs, and so on. Each bead only knows its own small rule.

Order matters: a bead must collect all its blame before passing any on. So the engine first lines beads up from first-made to last-made (a **topological sort**), then works backwards along the line.

One crucial detail: a bead used twice must **add** the blame from both uses, not overwrite one with the other.

Tiny example: f = x times x plus x, at x = 3, is 12. The blame on x is 3 + 3 from the multiply plus 1 from the add: 7.

Words to know:

- **Autograd**: automatic gradient computation.
- **Node (Value)**: a number in the graph that remembers its inputs.
- **Closure**: a saved little function that passes blame to a node's inputs.
- **Topological sort**: each node placed after the nodes it depends on.
- **Accumulation (+=)**: adding contributions from every path.
- **zero_grad**: clearing old gradients before the next step.

## The idea

Every arithmetic operation creates a new node that remembers its inputs (`_prev`) and a closure
(`_backward`) that knows how to push its output gradient to its inputs. `backward()` sorts the graph
topologically and runs the closures from the output back. This is how PyTorch's autograd works, with
tensors instead of scalars. (The design follows Andrej Karpathy's micrograd.)

```python setup
import math, random

class Value:
    def __init__(self, data, _prev=(), _op=""):
        self.data = float(data); self.grad = 0.0
        self._prev = set(_prev); self._op = _op
        self._backward = lambda: None

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), "+")
        def _backward():
            self.grad += out.grad            # += : a node used twice gets both contributions
            other.grad += out.grad
        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), "*")
        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad
        out._backward = _backward
        return out

    def __pow__(self, k):
        out = Value(self.data ** k, (self,), f"**{k}")
        def _backward():
            self.grad += k * self.data ** (k - 1) * out.grad
        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")
        def _backward():
            self.grad += (1 - t * t) * out.grad
        out._backward = _backward
        return out

    def relu(self):
        out = Value(max(0.0, self.data), (self,), "relu")
        def _backward():
            self.grad += (out.data > 0) * out.grad
        out._backward = _backward
        return out

    def exp(self):
        e = math.exp(self.data)
        out = Value(e, (self,), "exp")
        def _backward():
            self.grad += e * out.grad
        out._backward = _backward
        return out

    def backward(self):
        topo, seen = [], set()
        def build(v):
            if v not in seen:
                seen.add(v)
                for p in v._prev:
                    build(p)
                topo.append(v)
        build(self)
        self.grad = 1.0
        for v in reversed(topo):
            v._backward()

    __radd__ = __add__
    __rmul__ = __mul__
    def __neg__(self): return self * -1
    def __sub__(self, other): return self + (-other)
    def __rsub__(self, other): return (-self) + other
    def __truediv__(self, other): return self * (other ** -1 if isinstance(other, Value) else 1.0 / other)
    def __repr__(self): return f"Value(data={self.data:.4f}, grad={self.grad:.4f})"
```

The class above is in this lesson's hidden `setup` cell, so every cell below can use `Value`. Read it
first: it is the whole engine, about 70 lines.

## Using it

```python run
a = Value(2.0); b = Value(-3.0); c = Value(10.0)
d = a * b + c          # 4
e = d * a              # 8, and a is used twice
e.backward()
print("e =", e.data)
print("de/da =", a.grad, " (by hand: d + a*b = 4 - 6 = -2)")
print("de/db =", b.grad, " (a*a = 4)")
print("de/dc =", c.grad, " (a = 2)")

x = Value(0.5); y = (x * 3).tanh() + x ** 2
y.backward()
h = 1e-6
f = lambda t: math.tanh(3 * t) + t * t
print("autograd dy/dx:", round(x.grad, 6), " numeric:", round((f(0.5 + h) - f(0.5 - h)) / (2 * h), 6))
```

Note the `+=` in every backward closure. Assigning (`=`) instead would lose the contribution of all but
one path when a value is reused: the most common bug in hand-written autograd. It is also why PyTorch
accumulates into `.grad` and you must call `zero_grad()`.

## A neural net on the engine

```python run
random.seed(0)
class Neuron:
    def __init__(self, nin, act=True):
        self.w = [Value(random.uniform(-1, 1)) for _ in range(nin)]; self.b = Value(0.0); self.act = act
    def __call__(self, x):
        s = sum((wi * xi for wi, xi in zip(self.w, x)), self.b)
        return s.tanh() if self.act else s
    def parameters(self): return self.w + [self.b]

class MLP:
    def __init__(self, sizes):
        self.layers = [[Neuron(sizes[i], act=i < len(sizes) - 2) for _ in range(sizes[i + 1])] for i in range(len(sizes) - 1)]
    def __call__(self, x):
        for layer in self.layers:
            x = [n(x) for n in layer]
        return x[0] if len(x) == 1 else x
    def parameters(self): return [p for layer in self.layers for n in layer for p in n.parameters()]

X = [[2.0, 3.0, -1.0], [3.0, -1.0, 0.5], [0.5, 1.0, 1.0], [1.0, 1.0, -1.0]]
Y = [1.0, -1.0, -1.0, 1.0]
model = MLP([3, 4, 4, 1])
print("parameters:", len(model.parameters()))
for step in range(60):
    preds = [model(x) for x in X]
    loss = sum((p - y) ** 2 for p, y in zip(preds, Y)) * (1 / len(X))
    for p in model.parameters():
        p.grad = 0.0                                   # zero_grad
    loss.backward()
    for p in model.parameters():
        p.data -= 0.1 * p.grad                         # SGD step
    if step % 15 == 0 or step == 59:
        print(f"step {step:2d} loss {loss.data:.4f}")
print("predictions:", [round(model(x).data, 2) for x in X])
```

## The same in PyTorch (static)

```python
import torch
a = torch.tensor(2.0, requires_grad=True); b = torch.tensor(-3.0, requires_grad=True)
c = torch.tensor(10.0, requires_grad=True)
e = (a * b + c) * a
e.backward()
print(a.grad, b.grad, c.grad)        # tensor(-2.) tensor(4.) tensor(2.)
# Dynamic graph: rebuilt on every forward pass, freed after backward()
# (pass retain_graph=True to backprop twice). torch.no_grad() disables recording for inference.
```

## Exercise: add sigmoid to the engine

Write `sigmoid(v)` that returns a new `Value` with the correct backward closure (`σ(1-σ)`). The check
computes `sigmoid(x * 2)` at x = 0.3 and prints the value and `x.grad`.

```python exercise id=sigmoid
def sigmoid(v):
    # TODO: create out = Value(s, (v,), "sigmoid") and set out._backward
    return v
x = Value(0.3)
y = sigmoid(x * 2)
y.backward()
print(round(y.data, 4), round(x.grad, 4))
```

```text expect id=sigmoid
0.6457 0.4576
```
```python solution id=sigmoid
def sigmoid(v):
    s = 1 / (1 + math.exp(-v.data))
    out = Value(s, (v,), "sigmoid")
    def _backward():
        v.grad += s * (1 - s) * out.grad
    out._backward = _backward
    return out
x = Value(0.3)
y = sigmoid(x * 2)
y.backward()
print(round(y.data, 4), round(x.grad, 4))
```

Check: σ(0.6) = 0.6457, and dy/dx = 2 · σ(1 - σ) = 2 · 0.6457 · 0.3543 = 0.4576.

## Exercise: a node used twice

Compute `f = x*x + x` at x = 3 using `Value` and print `f.data` and `x.grad` (expect 2x + 1 = 7).

```python exercise id=reuse
x = Value(3.0)
# TODO
f = Value(0.0)
f.backward()
print(f.data, x.grad)
```

```text expect id=reuse
12.0 7.0
```
```python solution id=reuse
x = Value(3.0)
f = x * x + x
f.backward()
print(f.data, x.grad)
```

## Interview check

**Q: How does an autograd engine work?**
> Each operation creates a node recording its inputs and a function computing local gradients. Calling backward on a scalar output topologically sorts the graph and, in reverse order, propagates gradients from each node to its inputs with the chain rule, accumulating sums where values are reused.

**Q: Why is a topological sort needed?**
> A node's gradient is complete only after every node that consumes it has propagated back. Reverse topological order guarantees all downstream contributions are accumulated before the node pushes its gradient further.

**Q: Why do gradients accumulate in PyTorch?**
> Because a tensor used in several places must sum contributions, the engine adds into .grad. That also enables gradient accumulation across micro-batches, but means you must zero gradients before each step.

**Q: Static vs dynamic computation graphs?**
> PyTorch builds the graph dynamically as Python executes (define-by-run), easy to debug and supports data-dependent control flow. Static graphs (TF1, XLA/JAX jit, torch.compile traces) are built ahead and can be optimized and fused. Modern frameworks offer both.

**Q: What does `torch.no_grad()` do and why use it in inference?**
> Disables graph recording so no intermediate activations are kept for backward, cutting memory and time. `torch.inference_mode()` is a stricter, faster variant. Use them for evaluation and serving.
