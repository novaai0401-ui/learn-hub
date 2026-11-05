---
title: matplotlib and static plotting
description: The Figure and Axes model, the object-oriented API, training curves, confusion matrices and saving figures headlessly for reports and CI.
minutes: 13
objectives:
  - Use the object-oriented API (fig, ax) rather than pyplot state
  - Plot training curves, histograms and confusion matrices
  - Save figures with the Agg backend on a server
---

## Explain it like I'm 10

**What it is for:** drawing charts from numbers, such as how a model's error went down while it trained.

**Analogy:** a **Figure** is a sheet of paper. An **Axes** is one drawing box on that paper, with its own x-line and
y-line. You can put several boxes on one sheet. A **backend** is the pen: one draws on screen, another (called
**Agg**) draws straight into an image file without any screen, which is what servers use.

**Tiny example:** `ax.plot([1, 2, 3], [3, 1, 2])` draws a line through three points.

matplotlib is not available in this lesson's runtime, so the plotting code below is static. The runnable cells
compute exactly the numbers you would plot, and draw a small text chart so you can see the shape.

## The object-oriented API

```python
import matplotlib
matplotlib.use("Agg")                  # headless: servers, CI, notebooks exporting files
import matplotlib.pyplot as plt
import numpy as np

steps = np.arange(1, 201)
train = 2.5 * steps ** -0.3
val = train + 0.05 + 0.004 * np.maximum(0, steps - 120)     # starts overfitting after step 120

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10, 4), constrained_layout=True)
ax1.plot(steps, train, label="train")
ax1.plot(steps, val, label="validation")
ax1.set(xlabel="step", ylabel="loss", title="Loss curves", yscale="log")
ax1.axvline(int(np.argmin(val)) + 1, ls="--", c="gray", label="best checkpoint")
ax1.legend()

cm = np.array([[50, 3], [7, 40]])
im = ax2.imshow(cm, cmap="Blues")
for (i, j), v in np.ndenumerate(cm):
    ax2.text(j, i, v, ha="center", va="center")
ax2.set(xticks=[0, 1], yticks=[0, 1], xlabel="predicted", ylabel="actual", title="Confusion matrix")
fig.colorbar(im, ax=ax2)

fig.savefig("report.png", dpi=150)
plt.close(fig)                         # free memory in long-running processes
```

Rules worth saying in an interview:

* Prefer `fig, ax = plt.subplots()` and `ax.set_*` over the implicit `plt.plot` state machine. Functions that take an
  `ax` argument compose into dashboards.
* Call `plt.close(fig)` in loops and servers. pyplot keeps references to every figure, which leaks memory.
* Set `matplotlib.use("Agg")` (or `MPLBACKEND=Agg`) on headless machines.
* scikit-learn has display helpers: `ConfusionMatrixDisplay.from_predictions`, `RocCurveDisplay.from_estimator`.
* For interactive plots in a UI, use Plotly or Altair. Gradio `gr.Plot` and Streamlit `st.pyplot` accept a matplotlib
  figure as well.

## Runnable: the numbers behind the plot

```python run
import numpy as np
steps = np.arange(1, 201)
train = 2.5 * steps ** -0.3
val = train + 0.05 + 0.004 * np.maximum(0, steps - 120)
best = int(np.argmin(val)) + 1
print("best step", best, "val loss", round(float(val[best - 1]), 4))

# a text sparkline of validation loss, sampled every 20 steps
bars = " .:-=+*#%@"
v = val[::20]
scaled = ((v - v.min()) / (v.max() - v.min()) * (len(bars) - 1)).round().astype(int)
print("".join(bars[i] for i in scaled))
```

The best checkpoint is step 120, where the overfitting penalty starts; the sparkline falls, bottoms out, then climbs.
That U shape is the picture of overfitting, and the dashed `axvline` in the real plot marks its bottom.

## Exercise: histogram bins by hand

`ax.hist(x, bins=4)` uses `np.histogram`: equal-width bins from min to max, where the last bin includes its right
edge. Implement `hist(x, bins)` without `np.histogram`, return `(counts, edges)`, and check it against numpy.

```python exercise id=hist
import numpy as np

def hist(x, bins):
    x = np.asarray(x, dtype=float)
    # TODO
    return [], []

x = [1, 2, 2, 3, 3, 3, 4, 7, 9]
c, e = hist(x, 4)
print(c, e)
nc, ne = np.histogram(x, bins=4)
print(c == nc.tolist() and np.allclose(e, ne))
```

```text expect id=hist
[3, 4, 0, 2] [1.0, 3.0, 5.0, 7.0, 9.0]
True
```

```python solution id=hist
import numpy as np

def hist(x, bins):
    x = np.asarray(x, dtype=float)
    lo, hi = float(x.min()), float(x.max())
    edges = [lo + (hi - lo) * i / bins for i in range(bins + 1)]
    counts = [0] * bins
    for v in x:
        i = int((v - lo) / (hi - lo) * bins)
        counts[min(i, bins - 1)] += 1          # the max value goes in the last bin
    return counts, edges

x = [1, 2, 2, 3, 3, 3, 4, 7, 9]
c, e = hist(x, 4)
print(c, e)
nc, ne = np.histogram(x, bins=4)
print(c == nc.tolist() and np.allclose(e, ne))
```

By hand: the bins are [1,3), [3,5), [5,7) and [7,9]. Values 1, 2, 2 go in the first; 3, 3, 3, 4 in the second; none
in the third; and 7, 9 in the last.

## Interview check

**Q: Figure versus Axes?**
> A Figure is the whole canvas, which owns one or more Axes. An Axes is a single plot area with its own x and y axis, title and data. (`Axis` is the separate object for one axis line.) The object-oriented API calls methods on these objects directly.

**Q: Why does a long-running service that renders charts run out of memory?**
> pyplot keeps a reference to every figure created with `plt.figure` or `plt.subplots` until it is closed. Call `plt.close(fig)` after `savefig`, or create figures with `matplotlib.figure.Figure` directly, which pyplot does not track.

**Q: How do you plot on a server with no display?**
> Use the Agg backend (`matplotlib.use("Agg")` before importing pyplot, or `MPLBACKEND=Agg`) and `savefig` to PNG, SVG or PDF, or into a `BytesIO` to return over HTTP.

**Q: Which plots do you make first when a training run looks wrong?**
> Train and validation loss on a log scale, the learning-rate schedule, gradient norm, and a histogram of predictions or of the labels. Divergence, a gap between train and validation, and collapsed predictions show up immediately.

**Q: matplotlib or Plotly for an AI demo UI?**
> matplotlib for static reports and papers. Plotly or Altair when users should hover, zoom or filter. Gradio and Streamlit render both, and Streamlit also has `st.line_chart` for quick charts.
