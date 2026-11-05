---
title: Convolution and LeNet (1989 to 1998)
description: From Hubel and Wiesel and the Neocognitron to LeCun's LeNet reading cheques, with a convolution and an edge detector run by hand.
minutes: 13
objectives:
  - Trace the lineage of convolutional networks
  - Implement 2D convolution in numpy
  - Explain weight sharing and translation equivariance
---

## Explain it like I'm 10

Imagine looking for Waldo with a small cardboard window. You slide the window across the page and at
each spot you ask "is there a red-and-white stripe here?" The same question at every spot. That sliding window is a
**convolution**, and the question it asks is the **kernel** (also called a filter).

**Example:** a kernel that subtracts the left pixels from the right pixels gives a big number only where dark meets bright,
so it finds edges.

A **convolutional neural network** (CNN) stacks many of these windows: the first find edges, later ones find shapes, the last
find whole digits or faces. Yann LeCun's **LeNet** used this in the 1990s to read handwritten numbers on bank cheques.

Now the full adult version.

## Lineage

| Year | Work | Idea |
|---|---|---|
| 1959 to 1962 | Hubel and Wiesel | Cat visual cortex has cells responding to local edges at set orientations |
| 1980 | Fukushima, Neocognitron | Layers of local feature detectors with pooling, no backprop |
| 1989 | LeCun et al. (Bell Labs) | Convolutional net trained with backprop on handwritten zip codes |
| 1998 | LeCun, Bottou, Bengio, Haffner, LeNet-5 | Gradient-based learning for document recognition; deployed to read a large share of US cheques |

CNNs worked in the 1990s, but only on small images. Scaling them to natural photos had to wait for ImageNet and GPUs
(module 06).

## Convolution by hand

A convolution slides a small kernel over the image and takes a dot product at each position. The same kernel (shared
weights) is used everywhere, so a cat detector learned in one corner works in every corner.

```python run
import numpy as np

img = np.zeros((6, 6))
img[:, 3:] = 1.0                      # dark left half, bright right half
kernel = np.array([[-1, 0, 1]] * 3)   # vertical-edge detector (Sobel-like)

def conv2d(x, k):
    kh, kw = k.shape
    out = np.zeros((x.shape[0] - kh + 1, x.shape[1] - kw + 1))
    for i in range(out.shape[0]):
        for j in range(out.shape[1]):
            out[i, j] = np.sum(x[i:i + kh, j:j + kw] * k)
    return out

print(conv2d(img, kernel).astype(int))
```

The response is large only where the edge is. In a CNN, kernels like this are **learned**, not designed.

## Why it matters

| Property | Fully connected on 28x28 | Conv 5x5 layer with 6 filters |
|---|---|---|
| Weights to the first layer of 6 maps | 784 x (6 x 24 x 24) = 2.7M | 6 x 25 + 6 = 156 |
| Translation | Must relearn per position | Equivariant by construction |

That is an **inductive bias**: built-in assumptions about the data. Part of the history of AI is the swing between strong
biases (CNNs, RNNs) and weak biases with more data (Transformers, module 07). Vision Transformers (2020) showed that with
enough data you can drop the convolution prior. Deeper version: [CNNs](/learn/ml-foundations/11-architectures/01-cnns).

## Exercise: horizontal edges

Make an image whose top 3 rows are 0 and bottom 3 rows are 1, and detect the horizontal edge with the transposed kernel.
Print the integer output.

```python exercise id=hedge
import numpy as np
def conv2d(x, k):
    kh, kw = k.shape
    out = np.zeros((x.shape[0] - kh + 1, x.shape[1] - kw + 1))
    for i in range(out.shape[0]):
        for j in range(out.shape[1]):
            out[i, j] = np.sum(x[i:i + kh, j:j + kw] * k)
    return out
img = np.zeros((6, 6))
# TODO: set the bottom 3 rows to 1
kernel = np.array([[-1, 0, 1]] * 3)   # TODO: transpose it
print(conv2d(img, kernel).astype(int))
```

```python solution id=hedge
import numpy as np
def conv2d(x, k):
    kh, kw = k.shape
    out = np.zeros((x.shape[0] - kh + 1, x.shape[1] - kw + 1))
    for i in range(out.shape[0]):
        for j in range(out.shape[1]):
            out[i, j] = np.sum(x[i:i + kh, j:j + kw] * k)
    return out
img = np.zeros((6, 6))
img[3:, :] = 1.0
kernel = np.array([[-1, 0, 1]] * 3).T
print(conv2d(img, kernel).astype(int))
```

```text expect id=hedge
[[0 0 0 0]
 [3 3 3 3]
 [3 3 3 3]
 [0 0 0 0]]
```

## Interview check

**Q: What is weight sharing and why does it help?**
> One kernel is applied at every position, so parameters drop from millions to dozens and a feature learned anywhere is detected everywhere (translation equivariance).

**Q: Who built the first backprop-trained CNN?**
> Yann LeCun and colleagues at Bell Labs in 1989, for zip codes. LeNet-5 (1998) was deployed to read cheques. Fukushima's 1980 Neocognitron had the architecture without backprop.

**Q: Equivariance vs invariance?**
> Convolution is equivariant: shift the input and the feature map shifts. Pooling adds some local invariance, so small shifts do not change the output.

**Q: Why did CNNs not dominate in the 1990s?**
> Small data and slow hardware limited them to small images like digits; on natural images hand-designed features plus SVMs were competitive until 2012.

**Q: What replaced the CNN's inductive bias?**
> Vision Transformers (Dosovitskiy et al., 2020) split images into patches and use attention, matching or beating CNNs when pretrained on very large datasets.
