---
title: Vision transformers and multimodal LLMs
description: Turn an image into a sequence of patch tokens, embed them like words, and see how CLIP and LLaVA-style models connect a vision encoder to a language model.
minutes: 15
objectives:
  - Implement ViT patchification and patch embedding in numpy
  - Compute how many tokens an image costs at different resolutions
  - Explain CLIP contrastive training and the vision-encoder-plus-projector design
---

## Explain it like I'm 10

Transformers read sequences of tokens, so to read a picture we turn it into tokens too. A Vision Transformer cuts the image into a grid of small square patches, flattens each patch into a list of numbers, and treats each patch like a word.

Picture a jigsaw puzzle laid out in rows. Each piece is described by a list of its colours, and the model reads the pieces in order, with a note of where each one sat.

Tiny example: a 224 by 224 picture cut into 16 by 16 patches gives 14 rows of 14, so 196 tokens. Double the width and height and you get four times as many tokens, which costs four times as much.

To connect pictures with words:
- **CLIP** trains a picture reader and a text reader so a photo and its matching caption end up with similar number codes.
- **Chat models that see** usually take a picture reader's patch codes, pass them through a small translator layer, and slot them into the text as "image tokens".

Words to know:
- **Patch**: a small square piece of the image.
- **Patch embedding**: turning a flattened patch into a list of numbers the model uses.
- **ViT (Vision Transformer)**: a transformer that reads image patches.
- **Contrastive learning**: training matching pairs to be similar and mismatched pairs to differ.
- **Projector**: a small layer mapping image features into the language model's number space.
- **Multimodal**: handling more than one kind of input, such as text and images.

## An image is a sequence of patches

The Vision Transformer (Dosovitskiy et al. 2020, "An Image is Worth 16x16 Words") cuts an H x W x C image into
non-overlapping P x P patches, flattens each to a vector of P*P*C numbers, and applies one linear projection to
width d: these are the "tokens". Add learned position embeddings, optionally prepend a `[CLS]` token, and run a
standard (bidirectional) transformer encoder. A 224 x 224 image with P = 16 becomes 14 x 14 = 196 tokens.

```python run
import numpy as np
rng = np.random.default_rng(0)
H = W = 32; C = 3; P = 8; d = 16
img = rng.random((H, W, C))
patches = img.reshape(H // P, P, W // P, P, C).transpose(0, 2, 1, 3, 4).reshape(-1, P * P * C)
print("patches:", patches.shape)                                   # (16, 192)
assert np.allclose(patches[1], img[0:P, P:2 * P].reshape(-1))      # patch 1 = top row, second column
W_embed = rng.normal(0, 0.02, (P * P * C, d)); pos = rng.normal(0, 0.02, (patches.shape[0] + 1, d))
cls = np.zeros((1, d))
tokens = np.concatenate([cls, patches @ W_embed], 0) + pos
print("token sequence for the encoder:", tokens.shape)
```

The patch embedding is equivalent to a convolution with kernel size P and stride P, which is how it is coded in
practice (`nn.Conv2d(3, d, kernel_size=16, stride=16)`).

## CLIP: aligning images and text

CLIP (Radford et al. 2021) trains an image encoder and a text encoder so that matching image-caption pairs have
high cosine similarity. A batch of N pairs gives an N x N similarity matrix; the loss is cross-entropy along rows
and columns with the diagonal as the correct class (a symmetric InfoNCE loss, with a learned temperature). The
result: zero-shot classification ("a photo of a {label}") and image embeddings that LLMs can use. SigLIP replaces
the softmax with a per-pair sigmoid loss.

```python run
import numpy as np
rng = np.random.default_rng(0)
N, d = 4, 8
img_emb = rng.normal(size=(N, d)); txt_emb = img_emb + 0.3 * rng.normal(size=(N, d))   # matched pairs are similar
norm = lambda z: z / np.linalg.norm(z, axis=1, keepdims=True)
logits = norm(img_emb) @ norm(txt_emb).T / 0.07                 # temperature 0.07
def ce(lg):                                                     # cross-entropy with targets on the diagonal
    lp = lg - lg.max(1, keepdims=True); lp = lp - np.log(np.exp(lp).sum(1, keepdims=True))
    return -np.mean(np.diag(lp))
print("CLIP loss:", round(float((ce(logits) + ce(logits.T)) / 2), 4), "| predicted matches:", logits.argmax(1).tolist())
```

## How images get into an LLM

* **Encoder + projector** (LLaVA, Qwen-VL, many open VLMs): a pretrained ViT (CLIP or SigLIP) encodes the image to
  patch features; a small MLP projects them into the LLM's embedding space; they are inserted into the token
  sequence as "image tokens". Train the projector first, then fine-tune on visual instruction data.
* **Cross-attention** (Flamingo, Llama 3.2 Vision): LLM layers cross-attend to image features.
* **Early fusion** (Chameleon, many frontier models): images are tokenized into discrete codes (VQ) or patches
  and trained jointly with text from the start.
* Resolution handling: tile high-resolution images into crops (LLaVA-NeXT "AnyRes"), or use native dynamic
  resolution with 2-D RoPE (Qwen2-VL). Token count, and so cost, grows with pixels.
* Audio follows the same pattern: Whisper-style encoder on log-mel spectrogram frames, then a projector.

## Exercise: image token budget

For P = 14 (common for SigLIP/CLIP-L/14) and a 2x2 pixel-merge (4 patches merged into 1 token, as Qwen2-VL does),
print the tokens for square images of 224, 448 and 896 pixels, without and with merging.

```python exercise id=imgtokens
P = 14
for side in (224, 448, 896):
    # TODO
    print(side, 0, 0)
```

```text expect id=imgtokens
224 256 64
448 1024 256
896 4096 1024
```

```python solution id=imgtokens
P = 14
for side in (224, 448, 896):
    n = (side // P) ** 2
    print(side, n, n // 4)
```

Doubling resolution quadruples tokens: a 896 x 896 image costs 4,096 patch tokens before merging.

## Exercise: unpatchify

Write `unpatchify(patches, H, W, P, C)`, the inverse of the patchify reshape, and verify it reconstructs the image
exactly. Print the result of `np.array_equal`.

```python exercise id=unpatch
import numpy as np
img = np.arange(8 * 8 * 2).reshape(8, 8, 2)
P = 4
patches = img.reshape(2, P, 2, P, 2).transpose(0, 2, 1, 3, 4).reshape(-1, P * P * 2)
def unpatchify(patches, H, W, P, C):
    # TODO
    return np.zeros((H, W, C))
print(np.array_equal(unpatchify(patches, 8, 8, P, 2), img))
```

```text expect id=unpatch
True
```

```python solution id=unpatch
import numpy as np
img = np.arange(8 * 8 * 2).reshape(8, 8, 2)
P = 4
patches = img.reshape(2, P, 2, P, 2).transpose(0, 2, 1, 3, 4).reshape(-1, P * P * 2)
def unpatchify(patches, H, W, P, C):
    return patches.reshape(H // P, W // P, P, P, C).transpose(0, 2, 1, 3, 4).reshape(H, W, C)
print(np.array_equal(unpatchify(patches, 8, 8, P, 2), img))
```

## Interview check

**Q: How does a Vision Transformer tokenize an image?**
> It splits the image into fixed P x P patches, flattens each, linearly projects it to the model width (a stride-P convolution), adds position embeddings and optionally a [CLS] token, then runs a transformer encoder over the patch sequence.

**Q: How does CLIP train?**
> Contrastively: an image encoder and a text encoder embed a batch of matched pairs; the N x N cosine-similarity matrix (scaled by a learned temperature) is trained with cross-entropy so each image picks its own caption and vice versa.

**Q: How does a LLaVA-style model work?**
> A frozen pretrained vision encoder produces patch features, an MLP projector maps them into the LLM's embedding space, and they are spliced into the prompt as image tokens; the projector and then the LLM are trained on image-text instruction data.

**Q: Why are high-resolution images expensive in VLMs?**
> Tokens grow with the number of patches, quadratically with side length, so prefill cost, KV cache and attention cost all grow. Systems tile, downsample, or merge neighbouring patches to control it.

**Q: ViT vs CNN inductive biases?**
> CNNs build in locality and translation equivariance; ViTs only have the patch grid and learn spatial structure from data, so they need more data or pretraining but scale better and share the transformer machinery with language models.
