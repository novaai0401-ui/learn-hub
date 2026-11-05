---
title: Convolutional neural networks
description: Convolution as a sliding dot product implemented in numpy, kernels, stride, padding and output-size arithmetic, channels, pooling, parameter sharing, receptive fields, a tiny CNN trained from scratch with im2col backprop, and a small CNN in PyTorch.
minutes: 26
objectives:
  - Implement 2-D convolution and max pooling in numpy
  - Derive and implement the conv layer's backward pass and train a tiny CNN
  - Compute output shapes and parameter counts of conv layers
  - Explain parameter sharing, translation equivariance and receptive fields
---

## Explain it like I'm 10

A convolutional neural network (CNN) is a network built for pictures. Instead of treating every pixel separately, it slides small pattern detectors across the image, so a pattern learned in one spot is recognised anywhere.

Story: searching a "Where's Wally?" page with a small cardboard window shaped like a red-and-white stripe. Slide it over the page and note how well each spot matches. The window is a **kernel**; sliding it is a **convolution**. You made the window once and reuse it everywhere.

Early kernels learn simple things like edges; later layers combine them into textures, parts and objects. **Pooling** keeps the strongest match in each small area, so exact position matters less.

Where the picture stops working: nobody tells a CNN what to look for; it learns its windows from examples.

Tiny example: a 2-by-2 window with 1 at top-left and -1 at bottom-right, slid over a grid that grows by 5 along each diagonal, gives -5 at every spot.

Words to know:

- **Kernel (filter)**: a small grid of learned weights.
- **Stride / padding**: how far the kernel jumps, and a border so edges are covered.
- **Channel**: one layer of a feature map, like red, green or blue.
- **Pooling**: summarising small areas, for example by their maximum.
- **Parameter sharing**: the same kernel at every position.
- **Receptive field**: how much of the image one output sees.
- **Translation equivariance**: shifting the input shifts the output.

## Why not an MLP on pixels?

A 224 x 224 x 3 image has 150,528 inputs; one fully connected layer to 1000 units would need 150 million
weights, and it would have to learn "edge at top-left" and "edge at bottom-right" separately. Images
have **local** structure and the same patterns appear **anywhere**. A convolution uses a small kernel
(3 x 3) that slides over the image: the same weights everywhere (**parameter sharing**), looking at a
local patch (**local connectivity**). Shifting the input shifts the output (**translation
equivariance**); pooling adds some invariance.

## Convolution is a sliding dot product

(Deep learning "convolution" is technically cross-correlation: the kernel is not flipped.)

```python run
import numpy as np
def conv2d(x, k, stride=1, pad=0):
    if pad:
        x = np.pad(x, pad)
    H, W = x.shape; kh, kw = k.shape
    oh, ow = (H - kh) // stride + 1, (W - kw) // stride + 1
    out = np.zeros((oh, ow))
    for i in range(oh):
        for j in range(ow):
            patch = x[i * stride:i * stride + kh, j * stride:j * stride + kw]
            out[i, j] = (patch * k).sum()        # dot product of patch and kernel
    return out
def maxpool(x, s=2):
    H, W = x.shape
    return x[:H // s * s, :W // s * s].reshape(H // s, s, W // s, s).max(axis=(1, 3))

img = np.zeros((6, 6)); img[:, 3:] = 1.0          # a vertical edge
sobel_x = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], dtype=float)
print("image:\n", img)
print("vertical-edge detector output:\n", conv2d(img, sobel_x))
print("same padding keeps the size:", conv2d(img, sobel_x, pad=1).shape)
print("stride 2:", conv2d(img, sobel_x, stride=2).shape)
print("max pool 2x2 of the edge map:\n", maxpool(conv2d(img, sobel_x, pad=1)))
```

The kernel lights up exactly where the edge is. A CNN **learns** its kernels: early layers end up as
edge and colour detectors, later layers as textures, parts and objects.

## Shapes and parameters

Output size: `floor((n + 2p - k) / s) + 1`. With k=3, p=1, s=1 the size is preserved ("same").

A conv layer maps `C_in` channels to `C_out` channels with `C_out` kernels of shape `C_in x k x k`:
**parameters = C_out · (C_in · k · k + 1)**, independent of image size. Each output channel sums over all
input channels.

**Receptive field**: the input region one output unit sees. Stacking two 3 x 3 convs gives 5 x 5, three
give 7 x 7 (with fewer parameters than one 7 x 7: VGG's insight). Pooling and stride grow it faster.

```python run
def out_size(n, k, s=1, p=0): return (n + 2 * p - k) // s + 1
def conv_params(c_in, c_out, k): return c_out * (c_in * k * k + 1)
print("32x32, k=5, s=1, p=0 ->", out_size(32, 5))
print("224x224, k=7, s=2, p=3 ->", out_size(224, 7, 2, 3))
print("conv 3->64, 3x3 params:", conv_params(3, 64, 3))
print("conv 64->128, 3x3 params:", conv_params(64, 128, 3))
print("one 7x7 (64->64) vs three 3x3:", conv_params(64, 64, 7), "vs", 3 * conv_params(64, 64, 3))
```

## Training a tiny CNN in numpy

The forward pass above is half the story. To **train** a conv layer you need its backward pass, and it
follows from parameter sharing: the same kernel produced every output position, so its gradient is the
**sum over positions** of (input patch × upstream gradient). If `out[i,j] = Σ_ab x[i+a, j+b] K[a,b]`, then

* `∂L/∂K[a,b] = Σ_ij dout[i,j] · x[i+a, j+b]`: a correlation of the input with the upstream gradient;
* `∂L/∂x` is a "full" convolution of dout with the flipped kernel (needed only when a layer sits below).

**im2col** makes both a matrix multiply: lay every 3 x 3 patch out as a row (N, positions, 9). The
convolution is then `patches @ K`, and `dK = Σ patchesᵀ @ dZ`. That is how cuDNN-era GPU code (and
`torch.nn.functional.unfold`) works.

The model below: one conv layer with 4 learned 3 x 3 kernels → ReLU → **global max pool** (the
strongest response anywhere in the image) → a linear layer to 3 classes → softmax cross-entropy. The
data is 8 x 8 noisy images containing a short vertical, horizontal or diagonal bar **at a random
position**, which an MLP would have to learn separately at every position.

```python run
import numpy as np
rng = np.random.default_rng(0)

def make_images(n, rng):
    """8x8 images of a short vertical (0), horizontal (1) or diagonal (2) bar at a random place, plus noise."""
    X = rng.normal(0, 0.3, size=(n, 8, 8)); y = rng.integers(0, 3, n)
    for i in range(n):
        r, c = rng.integers(1, 5, 2)
        for t in range(3):
            if y[i] == 0: X[i, r + t, c] += 1
            elif y[i] == 1: X[i, r, c + t] += 1
            else: X[i, r + t, c + t] += 1
    return X, y
Xtr, ytr = make_images(600, rng); Xte, yte = make_images(300, rng)

def im2col(X, k=3):                 # (N, H, W) -> (N, oh*ow, k*k): every 3x3 patch as a row
    N, H, W = X.shape; oh, ow = H - k + 1, W - k + 1
    i, j = np.meshgrid(np.arange(oh), np.arange(ow), indexing="ij")
    di, dj = np.meshgrid(np.arange(k), np.arange(k), indexing="ij")
    rows = i.reshape(-1, 1) + di.reshape(1, -1); cols = j.reshape(-1, 1) + dj.reshape(1, -1)
    return X[:, rows, cols]

F = 4                                                    # 4 learned 3x3 kernels
K = rng.normal(0, 0.3, size=(9, F)); bk = np.zeros(F)
Wd = rng.normal(0, 0.3, size=(F, 3)); bd = np.zeros(3)

def forward(X):
    P = im2col(X)                                        # (N, 36, 9)
    Z = P @ K + bk                                       # conv: (N, 36 positions, F channels)
    A = np.maximum(Z, 0)                                 # ReLU
    idx = A.argmax(1)                                    # global max pool over positions -> (N, F)
    G = np.take_along_axis(A, idx[:, None, :], 1)[:, 0]
    logits = G @ Wd + bd
    return P, Z, idx, G, logits

lr = 0.5
for epoch in range(31):
    for b in range(0, 600, 50):                          # mini-batches of 50
        Xb, yb = Xtr[b:b + 50], ytr[b:b + 50]; n = len(yb)
        P, Z, idx, G, logits = forward(Xb)
        p = np.exp(logits - logits.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
        dlog = p.copy(); dlog[np.arange(n), yb] -= 1; dlog /= n          # softmax + cross-entropy
        dWd = G.T @ dlog; dbd = dlog.sum(0); dG = dlog @ Wd.T
        dZ = np.zeros_like(Z)                            # max pool routes the gradient to the argmax position
        np.put_along_axis(dZ, idx[:, None, :], dG[:, None, :], 1)
        dZ *= Z > 0                                      # ReLU
        dK = np.einsum("npk,npf->kf", P, dZ); dbk = dZ.sum((0, 1))       # shared weights: sum over positions
        K -= lr * dK; bk -= lr * dbk; Wd -= lr * dWd; bd -= lr * dbd
    if epoch % 10 == 0:
        acc = lambda X, y: np.mean(forward(X)[4].argmax(1) == y)
        print(f"epoch {epoch:>2}  train acc {acc(Xtr, ytr):.3f}  test acc {acc(Xte, yte):.3f}")

print("parameters:", K.size + bk.size + Wd.size + bd.size, "(an MLP 64->3 alone has", 64 * 3 + 3, ")")
k = K[:, np.argmax(Wd[:, 0])].reshape(3, 3)              # the kernel the 'vertical' class relies on most
print("kernel most used for 'vertical' (rounded):\n", np.round(k / np.abs(k).max(), 1))
```

What to notice:

* It reaches about 99% test accuracy with **55 parameters**. A plain linear layer on the 64 pixels
  already needs 195, and it would have to learn each bar at every one of its 16 positions.
* The max pool's backward pass sends the gradient only to the winning position (`put_along_axis`), the
  same rule `nn.MaxPool2d` uses.
* The kernel the "vertical" class relies on has learned a vertical stripe (the column of 1s): a
  **learned edge or line detector**, which is what first-layer CNN filters look like on real images.
* Because the kernel is shared and the pool is global, the prediction does not depend on *where* the
  bar is: convolution is translation-**equivariant**, and the global pool makes it **invariant**.

## Exercise: the kernel gradient

For a valid convolution of `x` (3 x 3) with a 2 x 2 kernel, the upstream gradient is `dout` (2 x 2).
Compute `dK[a, b] = Σ_ij dout[i, j] · x[i + a, j + b]` and print it.

```python exercise id=convgrad
import numpy as np
x = np.arange(9, dtype=float).reshape(3, 3)
dout = np.array([[1.0, 0.0], [0.0, 1.0]])
dK = np.zeros((2, 2))
# TODO
print(dK)
```

```text expect id=convgrad
[[ 4.  6.]
 [10. 12.]]
```
```python solution id=convgrad
import numpy as np
x = np.arange(9, dtype=float).reshape(3, 3)
dout = np.array([[1.0, 0.0], [0.0, 1.0]])
dK = np.zeros((2, 2))
for a in range(2):
    for b in range(2):
        dK[a, b] = sum(dout[i, j] * x[i + a, j + b] for i in range(2) for j in range(2))
print(dK)
```

By hand: only `dout[0,0]` and `dout[1,1]` are non-zero, so `dK[a,b] = x[a,b] + x[a+1,b+1]`. That gives
`[[0+4, 1+5], [3+7, 4+8]]`. The kernel gradient is literally the input correlated with the error signal.

## A CNN in PyTorch (static)

```python
import torch.nn as nn
class SmallCNN(nn.Module):
    def __init__(self, n_classes=10):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 32, 3, padding=1), nn.BatchNorm2d(32), nn.ReLU(), nn.MaxPool2d(2),   # 28 -> 14
            nn.Conv2d(32, 64, 3, padding=1), nn.BatchNorm2d(64), nn.ReLU(), nn.MaxPool2d(2),  # 14 -> 7
        )
        self.head = nn.Sequential(nn.Flatten(), nn.Dropout(0.25), nn.Linear(64 * 7 * 7, n_classes))
    def forward(self, x):                 # x: (N, C, H, W)
        return self.head(self.features(x))
```

Landmarks: LeNet (1998), AlexNet (2012, ReLU + GPUs + dropout), VGG (stacks of 3 x 3), ResNet (2015,
residual connections, 152 layers), and Vision Transformers (2020) which split an image into patches and
use attention, the bridge to the next track.

## Exercise: a valid convolution

Implement a stride-1, no-padding 2-D convolution and print the result for the given input and kernel.

```python exercise id=conv
import numpy as np
x = np.arange(16, dtype=float).reshape(4, 4)
k = np.array([[1.0, 0.0], [0.0, -1.0]])
def conv2d(x, k):
    # TODO
    return np.zeros((3, 3))
print(conv2d(x, k))
```

```text expect id=conv
[[-5. -5. -5.]
 [-5. -5. -5.]
 [-5. -5. -5.]]
```
```python solution id=conv
import numpy as np
x = np.arange(16, dtype=float).reshape(4, 4)
k = np.array([[1.0, 0.0], [0.0, -1.0]])
def conv2d(x, k):
    kh, kw = k.shape
    oh, ow = x.shape[0] - kh + 1, x.shape[1] - kw + 1
    out = np.zeros((oh, ow))
    for i in range(oh):
        for j in range(ow):
            out[i, j] = (x[i:i + kh, j:j + kw] * k).sum()
    return out
print(conv2d(x, k))
```

Every output is `x[i, j] - x[i+1, j+1] = -5` because the input increases by 5 along the diagonal.

## Exercise: shape arithmetic

An input of 64 x 64 x 3 goes through conv(3→16, k=3, p=1, s=1), maxpool 2, conv(16→32, k=3, p=0, s=2).
Print the final spatial size and the total conv parameters.

```python exercise id=cnnshape
def out_size(n, k, s=1, p=0): return (n + 2 * p - k) // s + 1
# TODO
print(0, 0)
```

```text expect id=cnnshape
15 5088
```
```python solution id=cnnshape
def out_size(n, k, s=1, p=0): return (n + 2 * p - k) // s + 1
n = out_size(64, 3, 1, 1)     # 64
n = n // 2                    # 32
n = out_size(n, 3, 2, 0)      # 15
params = 16 * (3 * 9 + 1) + 32 * (16 * 9 + 1)
print(n, params)
```

## Interview check

**Q: Why are CNNs better than MLPs for images?**
> Local connectivity and parameter sharing exploit spatial structure: a few kernels are reused across all positions, cutting parameters by orders of magnitude and giving translation equivariance, so a pattern learned in one place is detected anywhere. Hierarchies of layers build edges into parts into objects.

**Q: How many parameters in Conv2d(64, 128, kernel_size=3)?**
> 128 × (64 × 3 × 3 + 1) = 73,856. It does not depend on the image size.

**Q: What is the receptive field and how do you grow it?**
> The region of the input that influences one output unit. It grows with depth (each 3 × 3 layer adds 2), with stride and pooling, and with dilated convolutions. Classification heads need receptive fields covering the object.

**Q: What does a 1 × 1 convolution do?**
> A per-pixel linear layer across channels: it mixes channels and changes their number cheaply (bottlenecks in ResNet/Inception) without looking at neighbours.

**Q: CNNs vs Vision Transformers?**
> CNNs have strong built-in inductive biases (locality, translation equivariance), so they are data-efficient. ViTs treat patches as tokens with global attention and fewer biases; they need more data or pretraining but scale better and now match or beat CNNs at large scale. Hybrids (ConvNeXt, conv stems) are common.
