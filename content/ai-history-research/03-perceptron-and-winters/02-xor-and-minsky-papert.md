---
title: The XOR failure and Perceptrons (1969)
description: Watch a single-layer perceptron fail on XOR, see why no line can separate it, and fix it by hand with a hidden layer.
minutes: 13
objectives:
  - Show experimentally that a perceptron cannot learn XOR
  - Prove XOR is not linearly separable
  - Solve XOR with a hand-wired two-layer network
---

## Explain it like I'm 10

**XOR** means "one or the other, but not both". You can have cake OR ice cream, but not both. Draw the
four cases as dots on paper: two dots are YES and two are NO, at opposite corners. Now try to separate YES from NO with
one straight ruler line. You cannot. A perceptron can only draw one straight line, so it can never learn XOR.

**Example:** (no cake, no ice cream) NO. (cake only) YES. (ice cream only) YES. (both) NO.

The fix is to use two steps: first ask two simpler questions ("any treat at all?" and "both treats?"), then combine the
answers. Those in-between questions are a **hidden layer**. In 1969 Minsky and Papert wrote a book proving the one-line
limit, and many people gave up on these networks for years.

Now the full adult version.

## The failure, live

```python run
import numpy as np

X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
y_xor = np.array([0, 1, 1, 0])
w, b = np.zeros(2), 0.0
history = []
for epoch in range(12):
    errors = 0
    for xi, ti in zip(X, y_xor):
        pred = int(w @ xi + b > 0)
        if pred != ti:
            w += (ti - pred) * xi
            b += ti - pred
            errors += 1
    history.append(errors)
print("errors per epoch:", history)
print("final predictions:", [int(w @ xi + b > 0) for xi in X], "target:", y_xor.tolist())
```

The errors never reach 0. The weights cycle through the same states forever.

## Why: the proof in four lines

Suppose `w1*x1 + w2*x2 + b > 0` exactly for the XOR-true points.

1. (0,0) is false, so `b <= 0`.
2. (1,0) and (0,1) are true, so `w1 + b > 0` and `w2 + b > 0`.
3. Adding them: `w1 + w2 + 2b > 0`, so `w1 + w2 + b > -b >= 0`.
4. But (1,1) is false, so `w1 + w2 + b <= 0`. Contradiction.

No line works. XOR is the simplest function that is **not linearly separable**.

## Minsky and Papert, *Perceptrons* (1969)

Marvin Minsky and Seymour Papert proved this and much stronger limits, such as that single-layer perceptrons with local
receptive fields cannot compute *parity* or *connectedness*. They knew multi-layer networks could represent these, but
there was no known way to **train** them, and they were pessimistic that one would be found.

The book is often blamed for killing neural-net research for a decade. The fair version: it was one cause, together with
Rosenblatt's death in 1971, the lack of a training algorithm for hidden layers, and computers too slow for the experiments.
Funding moved to symbolic AI. Backprop (module 04) answered the training question in 1986.

## The fix: one hidden layer

XOR = (x1 OR x2) AND NOT (x1 AND x2). Each piece is linearly separable, so two hidden perceptrons and one output do it.

```python run
import numpy as np
step = lambda z: (z > 0).astype(int)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
W1 = np.array([[1, 1], [1, 1]]); b1 = np.array([-0.5, -1.5])   # OR unit, AND unit
W2 = np.array([1, -1]);          b2 = -0.5                     # OR and not AND
h = step(X @ W1 + b1)
print("hidden:", h.tolist())
print("xor   :", step(h @ W2 + b2).tolist())
```

The hidden layer **re-represents** the input so that the problem becomes linearly separable. That sentence is the whole
case for deep learning.

## Exercise: wire XNOR

XNOR is 1 when the inputs are equal. Reuse the hidden layer and change only `W2` and `b2` so the output is XNOR.

```python exercise id=xnor
import numpy as np
step = lambda z: (z > 0).astype(int)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
W1 = np.array([[1, 1], [1, 1]]); b1 = np.array([-0.5, -1.5])
W2 = np.array([0, 0]); b2 = 0.0   # TODO: choose weights so the output is XNOR
h = step(X @ W1 + b1)
print(step(h @ W2 + b2).tolist())
```

```python solution id=xnor
import numpy as np
step = lambda z: (z > 0).astype(int)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
W1 = np.array([[1, 1], [1, 1]]); b1 = np.array([-0.5, -1.5])
W2 = np.array([-1, 1]); b2 = 0.5   # NOT OR, or AND
h = step(X @ W1 + b1)
print(step(h @ W2 + b2).tolist())
```

```text expect id=xnor
[1, 0, 0, 1]
```

Hidden values per input are [0,0], [1,0], [1,0], [1,1]. With W2 = [-1, 1], b2 = 0.5 the sums are 0.5, -0.5, -0.5, 0.5,
giving [1, 0, 0, 1].

## Interview check

**Q: Why can't a single-layer perceptron learn XOR?**
> XOR is not linearly separable. From (0,0) false, b <= 0; from (1,0) and (0,1) true, w1 + b > 0 and w2 + b > 0; adding gives w1 + w2 + b > 0, contradicting (1,1) false.

**Q: What did Minsky and Papert actually prove?**
> Limits on single-layer perceptrons, including that with locally connected units they cannot compute parity or connectedness. They did not prove multi-layer nets were useless; they doubted they could be trained.

**Q: Did Perceptrons cause the first neural-net winter?**
> It contributed, along with no training method for hidden layers, slow computers and Rosenblatt's death in 1971. Funding shifted to symbolic AI through the 1970s.

**Q: How does a hidden layer solve XOR?**
> It maps the inputs to new features, here OR and AND, in which the classes are linearly separable, so one output unit can split them.

**Q: Why is XOR still used as a test?**
> It is the smallest non-linearly-separable problem, so it checks that a network and its training actually use the hidden layer.
