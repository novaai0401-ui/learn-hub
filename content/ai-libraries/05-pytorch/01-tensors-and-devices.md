---
title: Tensors, dtypes and devices
description: What a torch.Tensor is, how it differs from a numpy array, moving data between CPU and GPU, and the device bugs everyone hits.
minutes: 14
objectives:
  - Create tensors and convert to and from numpy
  - Move models and data to a device consistently
  - Explain synchronization and why .item() in a loop is slow
---

## Explain it like I'm 10

**What it is for:** PyTorch is a library for building and training neural networks (programs that learn patterns by
adjusting millions of numbers). Its basic object is the **tensor**: a grid of numbers, like a numpy array, that can
also live on a GPU and remember how it was calculated.

**Analogy:** the CPU is a careful chef who cooks one complicated dish at a time. The GPU is a hall of 5,000 kitchen
helpers who can each chop one carrot at the same moment. A **device** is which kitchen your ingredients are in. You
cannot chop a carrot that is in the other kitchen: you must carry it over first (`.to("cuda")`), and carrying takes
time.

**Tiny example:** `torch.tensor([1., 2.]).to("cuda") * 2` doubles two numbers on the GPU.

## The real API

```python
import torch

x = torch.tensor([[1.0, 2.0], [3.0, 4.0]])          # float32 by default
z = torch.zeros(2, 3, dtype=torch.bfloat16)
r = torch.randn(4, 8, generator=torch.Generator().manual_seed(0))
print(x.shape, x.dtype, x.device)                     # torch.Size([2, 2]) torch.float32 cpu

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
x = x.to(device)                                      # returns a new tensor; tensors are not moved in place
model = torch.nn.Linear(2, 1).to(device)              # modules ARE moved in place (and returned)

a = x.cpu().numpy()                                   # shares memory with the CPU tensor
t = torch.from_numpy(a)                               # shares memory with the array
t2 = torch.as_tensor(a, device=device)                # copies if the device differs

# the classic bug
# RuntimeError: Expected all tensors to be on the same device, but found at least two devices, cuda:0 and cpu!
y = model(torch.randn(3, 2))                          # input left on CPU while the model is on GPU
```

Key differences from numpy:

* Tensors carry `device` and `requires_grad`. numpy arrays have neither.
* The default float is float32 (numpy's is float64). Mixing them silently up-casts in numpy, but in PyTorch
  `torch.from_numpy(np_float64_array)` gives a float64 tensor, and a float32 model then raises a dtype error.
* **GPU work is asynchronous.** A CUDA call queues a kernel and returns. Calls that need the value on the CPU, such as
  `.item()`, `.cpu()`, `print(t)` or `if t > 0:`, wait for the queue to finish. Doing that every step stalls the
  pipeline.

## Runnable: a tiny tensor with a device tag

This re-implementation shows the device rule in plain numpy: operations between tensors on different devices fail,
and `.to()` returns a copy.

```python run
import numpy as np

class Tensor:
    def __init__(self, data, device="cpu"):
        self.data = np.asarray(data, dtype=np.float32)
        self.device = device
    def to(self, device):
        return self if device == self.device else Tensor(self.data.copy(), device)
    def __matmul__(self, other):
        if self.device != other.device:
            raise RuntimeError(f"Expected all tensors to be on the same device, found {self.device} and {other.device}")
        return Tensor(self.data @ other.data, self.device)
    def __repr__(self):
        return f"tensor({np.round(self.data, 4).tolist()}, device='{self.device}')"

W = Tensor([[1.0, 0.0], [0.0, 2.0]]).to("cuda:0")
x = Tensor([[3.0, 4.0]])
try:
    x @ W
except RuntimeError as e:
    print("error:", e)
print(x.to("cuda:0") @ W)
print(x.to("cpu") is x, x.data.dtype)
```

Simplification: real CUDA tensors live in GPU memory and the matmul runs as a kernel. Only the bookkeeping is shown.

## Exercise: memory planning

A parameter needs bytes per element by dtype: float32 4, bf16 2, int8 1, int4 0.5. Training with AdamW in mixed
precision typically holds: bf16 weights (2) + fp32 master weights (4) + fp32 gradients (4) + two fp32 Adam moments
(8) = 18 bytes per parameter, before activations. Write `gb(params, bytes_per)` (1 GB = 1e9 bytes, rounded to 1 decimal)
and print inference memory in bf16, int4, and training memory with 18 bytes, for a 7 billion parameter model.

```python exercise id=mem
def gb(params, bytes_per):
    # TODO
    return 0

p = 7e9
print(gb(p, 2), gb(p, 0.5), gb(p, 18))
```

```text expect id=mem
14.0 3.5 126.0
```

```python solution id=mem
def gb(params, bytes_per):
    return round(params * bytes_per / 1e9, 1)

p = 7e9
print(gb(p, 2), gb(p, 0.5), gb(p, 18))
```

This arithmetic is why a 7B model runs in bf16 on a 16 GB GPU, but full fine-tuning needs several 80 GB GPUs (or
ZeRO/FSDP sharding), and why LoRA (module 7) exists.

## Interview check

**Q: Why is calling `loss.item()` every step slow on GPU?**
> `.item()` copies a value to the CPU, which forces the CPU to wait until every queued kernel has finished. That removes the overlap between Python and GPU work. Accumulate losses on the device and sync every N steps.

**Q: `tensor.to(device)` versus `module.to(device)`?**
> For a tensor, `.to` returns a new tensor and leaves the original where it was, so you must reassign. For an `nn.Module`, `.to` moves the parameters and buffers in place and returns the same module.

**Q: How do you write device-agnostic code?**
> Pick the device once (`cuda`, `mps` or `cpu`), move the model once, and move each batch in the loop. Create new tensors with `device=` or `torch.zeros_like(x)`, which inherit the device, instead of creating on CPU and moving.

**Q: Does `torch.from_numpy` copy?**
> No. It shares memory, so changing one changes the other. `torch.tensor(a)` always copies. Moving to the GPU always copies.

**Q: What does `pin_memory` do?**
> Page-locked (pinned) host memory can be copied to the GPU asynchronously with DMA. With `DataLoader(pin_memory=True)` and `.to(device, non_blocking=True)`, the next batch's copy overlaps with the current step's compute.
