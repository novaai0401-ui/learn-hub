---
title: Fourier transforms and convolution
description: Signals as sums of sinusoids, the discrete Fourier transform and FFT, the convolution theorem, CNN "convolution" (cross-correlation), output-size arithmetic, sinusoidal position encodings and RoPE as rotations, and FFT-based long convolutions.
minutes: 17
objectives:
  - Compute a DFT and interpret frequencies
  - Prove and use the convolution theorem
  - Do CNN output-size arithmetic and relate Fourier features to positional encodings
---

## Explain it like I'm 10

Any sound, even a messy one, can be built by adding together pure notes of different pitches and loudness, like a choir
where each singer holds one note. The **Fourier transform** is the ear that listens to the noise and tells you which notes
are in it and how loud each one is.

**Convolution** is sliding a little stencil along a list and, at each spot, multiplying and adding. Slide `[1/3, 1/3, 1/3]`
along a bumpy list and you get a smoothed list (a moving average). Slide `[−1, 1]` and you get "how much did it change": an edge detector.
Image AI (CNNs) learns its own stencils.

The magic link: sliding a stencil in normal space is the same as simply multiplying note loudnesses in "Fourier space".

## Formal statements

* **DFT** of `x ∈ ℂ^N`: `X_k = Σ_{n=0}^{N−1} x_n e^{−2πi kn/N}`; inverse `x_n = (1/N) Σ_k X_k e^{2πi kn/N}`. As a matrix `X = Fx` with `F` unitary up to `1/√N`.
* **FFT** computes it in `O(N log N)` instead of `O(N²)` (Cooley-Tukey divide and conquer).
* **Convolution** `(x * h)_n = Σ_m x_m h_{n−m}`. **Convolution theorem**: `DFT(x ⊛ h) = DFT(x) · DFT(h)` for circular convolution
  (zero-pad to length `≥ N + M − 1` for linear convolution). Long convolutions cost `O(N log N)` via FFT.
* Deep-learning "convolution" is **cross-correlation** `Σ_m x_{n+m} h_m` (no kernel flip); since kernels are learned, the difference is irrelevant.
* Output size: `out = ⌊(in + 2·pad − dilation·(k − 1) − 1)/stride⌋ + 1`. Receptive field grows with depth, stride and dilation.
* Convolution is **translation equivariant** (shift input ⇒ shift output) and uses weight sharing: a conv layer is a sparse, banded (Toeplitz) matrix.
* **Sinusoidal positions**: `PE(pos, 2i) = sin(pos/10000^{2i/d})`, `PE(pos, 2i+1) = cos(...)`: a Fourier feature basis where shifts are rotations. **RoPE** rotates `q, k` pairs by angle `pos·θ_i`, so `q_m·k_n` depends only on `m − n`.

## Worked example by hand

`x = (1, 2, 3, 4)`, `h = (1, 1)/2`: linear convolution `(0.5, 1.5, 2.5, 3.5, 2)`. DFT of `x`: `X_0 = 10` (the sum, the "DC" term);
`X_2 = 1 − 2 + 3 − 4 = −2` (alternating signs pick out the highest frequency).

Conv output size: input 32, kernel 3, pad 1, stride 2: `⌊(32 + 2 − 2 − 1)/2⌋ + 1 = 16`.

```python run
import numpy as np
x = np.array([1.0, 2, 3, 4]); h = np.array([0.5, 0.5])
print("np.convolve:", np.convolve(x, h).tolist())
N = len(x) + len(h) - 1
via_fft = np.fft.ifft(np.fft.fft(x, N) * np.fft.fft(h, N)).real
print("via FFT    :", (np.round(via_fft, 4) + 0.0).tolist())
X = np.fft.fft(x)
print("DFT of x, real parts:", (np.round(X.real, 4) + 0.0).tolist(), " imag parts:", (np.round(X.imag, 4) + 0.0).tolist())
# frequency detection
t = np.arange(256) / 256
signal = np.sin(2 * np.pi * 5 * t) + 0.5 * np.sin(2 * np.pi * 40 * t)
mag = np.abs(np.fft.rfft(signal))
print("dominant frequencies:", sorted(np.argsort(mag)[-2:].tolist()))
# translation equivariance of convolution
k = np.array([1.0, -1.0])
s = np.zeros(10); s[3] = 1
print("edge filter response peaks follow the shift:", np.argmax(np.convolve(s, k)), np.argmax(np.convolve(np.roll(s, 2), k)))
out = lambda n, k, p, s, d=1: (n + 2 * p - d * (k - 1) - 1) // s + 1
print("conv output size 32,k3,p1,s2:", out(32, 3, 1, 2), "  224,k7,p3,s2:", out(224, 7, 3, 2))
# RoPE: dot product depends only on relative position
def rope(v, pos, theta=0.1):
    c, s_ = np.cos(pos * theta), np.sin(pos * theta)
    return np.array([v[0] * c - v[1] * s_, v[0] * s_ + v[1] * c])
q, kk = np.array([1.0, 2.0]), np.array([0.5, -1.0])
print("RoPE q.k at (5,3) and (12,10):", round(float(rope(q, 5) @ rope(kk, 3)), 6), round(float(rope(q, 12) @ rope(kk, 10)), 6))
```

## Where it is used in ML/AI

* CNNs for vision and audio; depthwise and dilated convolutions; WaveNet-style causal convolutions.
* Positional encodings: sinusoidal, RoPE and its frequency-scaling extensions for long context ([RoPE and ALiBi](/learn/llm-internals/03-embeddings-and-positions/02-rope-and-alibi)).
* Long-convolution sequence models (S4, Hyena) apply length-`N` kernels via FFT in `O(N log N)`.
* Spectrograms (short-time Fourier transform) are the input to speech models; Fourier features help MLPs learn high frequencies (NeRF).

## Exercise: moving average via the convolution theorem

Smooth `x` with the kernel `[1/3, 1/3, 1/3]` using FFT (zero-padded to the full linear length), and print the result rounded to 4 decimals as a list.

```python exercise id=fft-conv
import numpy as np
x = np.array([3.0, 0, 3, 6, 3])
h = np.ones(3) / 3
# TODO
print(0)
```

```text expect id=fft-conv
[1.0, 1.0, 2.0, 3.0, 4.0, 3.0, 1.0]
```

```python solution id=fft-conv
import numpy as np
x = np.array([3.0, 0, 3, 6, 3])
h = np.ones(3) / 3
N = len(x) + len(h) - 1
y = np.fft.ifft(np.fft.fft(x, N) * np.fft.fft(h, N)).real
print((np.round(y, 4) + 0.0).tolist())
```

By hand the full convolution is `(1, 1, 2, 3, 4, 3, 1)`.

## Interview check

**Q: State the convolution theorem.**
> The Fourier transform of a convolution is the pointwise product of the transforms (circular for the DFT); so convolution can be done in `O(N log N)` with FFTs.

**Q: Is a CNN layer a true convolution?**
> It computes cross-correlation (no kernel flip); since kernels are learned the distinction does not matter.

**Q: What symmetry does convolution encode?**
> Translation equivariance with shared weights; pooling or global averaging adds approximate invariance.

**Q: How do you compute the output size of a conv layer?**
> `⌊(n + 2p − d(k−1) − 1)/s⌋ + 1`.

**Q: Why do sinusoidal encodings and RoPE handle relative position?**
> A shift by `Δ` is a fixed rotation of each sin/cos pair, so dot products between rotated vectors depend only on `Δ`.
