"""A nanoGPT-style character GPT in PyTorch: the same architecture as the numpy model in
content/llm-internals/06-train-tiny-gpt, scaled up and trained with autograd.

    python -m venv .venv && .venv/Scripts/activate   (or source .venv/bin/activate)
    pip install -r requirements.txt
    python train_gpt.py                     # trains on input.txt if present, else a built-in corpus
    python train_gpt.py --steps 5000 --d 384 --layers 6 --heads 6 --block 256   # "baby GPT" on Tiny Shakespeare

Put any text file at ./input.txt (e.g. Tiny Shakespeare) to train on it. Runs on CPU, CUDA or Apple MPS.
The built-in corpus is one paragraph repeated 50 times, so its "val" split is a copy of training text and val
loss tracks train loss: it is a smoke test only. Use a real input.txt to see generalisation and overfitting.

Audited 2026-10-27: ran 20 CPU steps with torch 2.11, with and without --grad_accum 2 (train loss 2.89 -> 1.57).
"""
import argparse
import math
import os

import torch
import torch.nn as nn
import torch.nn.functional as F

p = argparse.ArgumentParser()
p.add_argument("--steps", type=int, default=2000)
p.add_argument("--batch", type=int, default=32)
p.add_argument("--block", type=int, default=64)
p.add_argument("--d", type=int, default=128)
p.add_argument("--layers", type=int, default=4)
p.add_argument("--heads", type=int, default=4)
p.add_argument("--lr", type=float, default=1e-3)
p.add_argument("--warmup", type=int, default=100)
p.add_argument("--dropout", type=float, default=0.1)
p.add_argument("--eval_every", type=int, default=200)
p.add_argument("--seed", type=int, default=0)
p.add_argument("--grad_accum", type=int, default=1, help="micro-batches per optimiser step")
p.add_argument("--compile", action="store_true", help="wrap the model in torch.compile (PyTorch 2.x)")
args = p.parse_args()

torch.manual_seed(args.seed)
device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")

if os.path.exists("input.txt"):
    text = open("input.txt", encoding="utf-8").read()
else:
    text = ("the cat sat on the mat. the dog sat on the log. the cat saw the dog. "
            "the dog saw the cat. a cat and a dog sat on a mat and a log. ") * 50
chars = sorted(set(text)); V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}; itos = {i: c for c, i in stoi.items()}
data = torch.tensor([stoi[c] for c in text], dtype=torch.long)
n = int(0.9 * len(data)); train_data, val_data = data[:n], data[n:]


def get_batch(split):
    d = train_data if split == "train" else val_data
    ix = torch.randint(len(d) - args.block - 1, (args.batch,))
    x = torch.stack([d[i:i + args.block] for i in ix]); y = torch.stack([d[i + 1:i + args.block + 1] for i in ix])
    return x.to(device), y.to(device)


class CausalSelfAttention(nn.Module):
    def __init__(self, d, H, dropout):
        super().__init__()
        self.H, self.dropout = H, dropout
        self.qkv = nn.Linear(d, 3 * d)
        self.proj = nn.Linear(d, d)
        self.resid_drop = nn.Dropout(dropout)

    def forward(self, x):
        B, T, d = x.shape
        q, k, v = self.qkv(x).split(d, dim=2)
        q, k, v = (t.view(B, T, self.H, d // self.H).transpose(1, 2) for t in (q, k, v))
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True,
                                           dropout_p=self.dropout if self.training else 0.0)
        return self.resid_drop(self.proj(y.transpose(1, 2).contiguous().view(B, T, d)))


class Block(nn.Module):
    def __init__(self, d, H, dropout):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.attn = CausalSelfAttention(d, H, dropout)
        self.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(approximate="tanh"), nn.Linear(4 * d, d), nn.Dropout(dropout))

    def forward(self, x):
        x = x + self.attn(self.ln1(x))      # pre-norm residual blocks
        return x + self.mlp(self.ln2(x))


class GPT(nn.Module):
    def __init__(self):
        super().__init__()
        self.wte = nn.Embedding(V, args.d); self.wpe = nn.Embedding(args.block, args.d)
        self.drop = nn.Dropout(args.dropout)
        self.blocks = nn.ModuleList([Block(args.d, args.heads, args.dropout) for _ in range(args.layers)])
        self.ln_f = nn.LayerNorm(args.d)
        self.head = nn.Linear(args.d, V, bias=False)
        self.head.weight = self.wte.weight  # weight tying
        self.apply(self._init)
        for name, prm in self.named_parameters():   # GPT-2: scale residual projections by 1/sqrt(2L)
            if name.endswith("proj.weight") or name.endswith("mlp.2.weight"):
                nn.init.normal_(prm, 0.0, 0.02 / math.sqrt(2 * args.layers))

    @staticmethod
    def _init(m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, 0.0, 0.02)
        if isinstance(m, nn.Linear) and m.bias is not None:
            nn.init.zeros_(m.bias)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        x = self.drop(self.wte(idx) + self.wpe(torch.arange(T, device=idx.device)))
        for b in self.blocks:
            x = b(x)
        logits = self.head(self.ln_f(x))
        loss = None if targets is None else F.cross_entropy(logits.view(-1, V), targets.view(-1))
        return logits, loss

    @torch.no_grad()
    def generate(self, idx, n, temperature=0.8, top_k=None):
        for _ in range(n):
            logits, _ = self(idx[:, -args.block:])
            logits = logits[:, -1] / temperature
            if top_k:
                kth = torch.topk(logits, top_k).values[:, -1:]
                logits = logits.masked_fill(logits < kth, float("-inf"))
            idx = torch.cat([idx, torch.multinomial(F.softmax(logits, -1), 1)], 1)
        return idx


model = GPT().to(device)
if not os.path.exists("input.txt"):
    print("note: built-in repeated corpus, so val loss is not a held-out measurement")
print(f"device {device} | vocab {V} | params {sum(p.numel() for p in model.parameters()):,} | init loss should be ~{math.log(V):.2f}")

decay = [p for p in model.parameters() if p.dim() >= 2]
no_decay = [p for p in model.parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1}, {"params": no_decay, "weight_decay": 0.0}],
                        lr=args.lr, betas=(0.9, 0.95))


def lr_at(step):
    if step < args.warmup:
        return args.lr * (step + 1) / args.warmup
    prog = (step - args.warmup) / max(1, args.steps - args.warmup)
    return 0.1 * args.lr + 0.9 * args.lr * 0.5 * (1 + math.cos(math.pi * prog))


@torch.no_grad()
def estimate_loss(iters=20):
    model.eval(); out = {}
    for split in ("train", "val"):
        out[split] = torch.stack([model(*get_batch(split))[1] for _ in range(iters)]).mean().item()
    model.train(); return out


fwd = torch.compile(model) if args.compile else model
opt.zero_grad(set_to_none=True)
amp = torch.autocast(device_type="cuda", dtype=torch.bfloat16) if device == "cuda" else torch.autocast("cpu", enabled=False)
for step in range(args.steps):
    for g in opt.param_groups:
        g["lr"] = lr_at(step)
    for _ in range(args.grad_accum):                 # gradient accumulation: one step, several micro-batches
        x, y = get_batch("train")
        with amp:
            _, loss = fwd(x, y)
        (loss / args.grad_accum).backward()
    norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step(); opt.zero_grad(set_to_none=True)
    if step % args.eval_every == 0 or step == args.steps - 1:
        l = estimate_loss()
        print(f"step {step:5d} | lr {lr_at(step):.2e} | grad norm {norm:.2f} | train {l['train']:.3f} | val {l['val']:.3f}")

start = torch.tensor([[stoi[text[0]]]], device=device)
print("".join(itos[i] for i in model.generate(start, 300, top_k=10)[0].tolist()))
