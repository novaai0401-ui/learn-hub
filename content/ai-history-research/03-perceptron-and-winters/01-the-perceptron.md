---
title: Rosenblatt's perceptron (1958)
description: The first learning machine, its update rule, the convergence theorem, and a perceptron trained from scratch on AND and OR.
minutes: 14
objectives:
  - Implement the perceptron learning rule
  - State the perceptron convergence theorem and its condition
  - Explain how the perceptron relates to a modern neuron
---

## Explain it like I'm 10

A **perceptron** is a tiny decision-maker. It looks at a few inputs, gives each one a **weight** (how much it
cares about it), adds them up, and says YES if the total is big enough, otherwise NO. The clever part: when it gets an
answer wrong, it nudges its weights a little so it is less wrong next time. That is **learning**.

**Example:** deciding "go to the park?" from "is it sunny?" and "are friends going?". At first you weigh both at zero.
You stay home on a great day and regret it, so you raise both weights. After a few tries you have learned the rule.

The **bias** is how eager it is to say YES before looking at anything. An **epoch** is one pass through all the examples.

Now the full adult version.

## The idea

McCulloch and Pitts (1943) showed that threshold "neurons" could compute logic. Frank Rosenblatt (Cornell, 1958) added the
missing piece: a rule to **learn** the weights from examples. The Mark I Perceptron was custom hardware with a 20x20 photocell
"retina" and motor-driven potentiometers as weights. The press, encouraged by the US Navy's announcement, wrote that it
would soon walk, talk and be conscious of its existence. The first neural-net hype cycle.

A perceptron computes

```text
y = 1 if w . x + b > 0 else 0
```

and learns with the **perceptron rule**: for each example, `w += lr * (target - y) * x` and `b += lr * (target - y)`.
If the prediction is right, nothing changes. If it says 0 but should say 1, the weights move towards `x`.

```python run
import numpy as np

X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
y_and = np.array([0, 0, 0, 1])

def train_perceptron(X, y, epochs=20, lr=1.0):
    w, b = np.zeros(X.shape[1]), 0.0
    for epoch in range(epochs):
        errors = 0
        for xi, ti in zip(X, y):
            pred = int(w @ xi + b > 0)
            if pred != ti:
                w += lr * (ti - pred) * xi
                b += lr * (ti - pred)
                errors += 1
        if errors == 0:
            return w, b, epoch + 1
    return w, b, None

w, b, epochs = train_perceptron(X, y_and)
print("weights", w, "bias", b, "converged after", epochs, "epochs")
print("predictions", [int(w @ xi + b > 0) for xi in X])
```

## The convergence theorem

**If the data are linearly separable**, the perceptron rule finds a separating line in a finite number of updates
(Novikoff, 1962). The bound is `(R / gamma)^2` mistakes, where `R` is the largest input norm and `gamma` the margin of the
best separator. Big margin, fast convergence. That margin idea comes back, made optimal, in SVMs (module 05).

If the data are **not** separable, the rule never settles. It cycles forever. That is the next lesson.

## Perceptron vs a modern neuron

| | Perceptron (1958) | Modern unit |
|---|---|---|
| Activation | Step function | ReLU, GELU, sigmoid, SwiGLU |
| Learning | Error-driven rule, one layer | Gradient descent with backprop, many layers |
| Output | Hard 0/1 | Continuous, differentiable |

The step function has zero gradient almost everywhere, which is why you cannot backprop through it. Swapping it for a
smooth activation is what made multi-layer training possible. Deeper version:
[neurons and activations](/learn/ml-foundations/10-neural-networks/01-neurons-activations-forward-pass).

## Exercise: learn OR

Train the same perceptron on OR and print the final weights, bias, epochs to converge and the predictions.

```python exercise id=perceptron-or
import numpy as np
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
y_or = np.array([0, 1, 1, 1])

def train_perceptron(X, y, epochs=20, lr=1.0):
    w, b = np.zeros(X.shape[1]), 0.0
    for epoch in range(epochs):
        errors = 0
        for xi, ti in zip(X, y):
            pred = int(w @ xi + b > 0)
            # TODO: update w, b and count errors when pred != ti
        if errors == 0:
            return w, b, epoch + 1
    return w, b, None

w, b, e = train_perceptron(X, y_or)
print(w.tolist(), b, e)
print([int(w @ xi + b > 0) for xi in X])
```

```python solution id=perceptron-or
import numpy as np
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
y_or = np.array([0, 1, 1, 1])

def train_perceptron(X, y, epochs=20, lr=1.0):
    w, b = np.zeros(X.shape[1]), 0.0
    for epoch in range(epochs):
        errors = 0
        for xi, ti in zip(X, y):
            pred = int(w @ xi + b > 0)
            if pred != ti:
                w += lr * (ti - pred) * xi
                b += lr * (ti - pred)
                errors += 1
        if errors == 0:
            return w, b, epoch + 1
    return w, b, None

w, b, e = train_perceptron(X, y_or)
print(w.tolist(), b, e)
print([int(w @ xi + b > 0) for xi in X])
```

```text expect id=perceptron-or
[1.0, 1.0] 0.0 4
[0, 1, 1, 1]
```

## Interview check

**Q: What is the perceptron learning rule?**
> Predict with a step function of w.x + b; on a mistake, add lr times (target minus prediction) times x to w, and the same scalar to b. Correct predictions cause no update.

**Q: State the convergence theorem.**
> If the data are linearly separable with margin gamma and inputs have norm at most R, the perceptron makes at most (R/gamma) squared mistakes before finding a separator.

**Q: What happens on non-separable data?**
> It never converges; the weights cycle. Variants like the pocket algorithm keep the best weights seen, and the averaged perceptron averages them.

**Q: Why can't you backprop through a perceptron?**
> The step activation has zero derivative almost everywhere and is undefined at 0, so no gradient flows. Smooth activations fixed that.

**Q: Why did the 1958 perceptron cause hype?**
> It was the first machine that learned from examples, and the Navy's announcement led newspapers to predict walking, talking, self-aware machines. The gap between that and a linear classifier set up the backlash.
