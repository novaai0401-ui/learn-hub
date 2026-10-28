"""Train an MLP on two spirals with PyTorch: DataLoader, AdamW, cosine schedule, clipping,
early stopping, full checkpoint and exact resume. Runs on CPU in a few seconds; uses CUDA if present."""
import math, os
import numpy as np
import torch, torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader

def make_spirals(n=1000, noise=0.15, seed=0):
    rng = np.random.default_rng(seed)
    t = np.sqrt(rng.uniform(0, 1, n)) * 3 * np.pi
    a = np.column_stack([t * np.cos(t), t * np.sin(t)]) / 10
    X = np.vstack([a, -a]) + rng.normal(0, noise * 0.3, (2 * n, 2))
    return X.astype(np.float32), np.r_[np.zeros(n), np.ones(n)].astype(np.int64)

torch.manual_seed(0)
device = "cuda" if torch.cuda.is_available() else "cpu"
X, y = make_spirals()
perm = np.random.default_rng(0).permutation(len(y)); tr, va = perm[:1600], perm[1600:]
g = torch.Generator().manual_seed(0)
train_dl = DataLoader(TensorDataset(torch.from_numpy(X[tr]), torch.from_numpy(y[tr])), batch_size=64, shuffle=True, generator=g)
X_va, y_va = torch.from_numpy(X[va]).to(device), torch.from_numpy(y[va]).to(device)

model = nn.Sequential(nn.Linear(2, 64), nn.ReLU(), nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 2)).to(device)
for m in model:
    if isinstance(m, nn.Linear):
        nn.init.kaiming_normal_(m.weight, nonlinearity="relu"); nn.init.zeros_(m.bias)
epochs = 60
opt = torch.optim.AdamW(model.parameters(), lr=1e-2, weight_decay=1e-4)
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs * len(train_dl))
loss_fn = nn.CrossEntropyLoss()
start, best, bad, patience = 0, math.inf, 0, 10
ckpt = "spirals_ckpt.pt"
if os.path.exists(ckpt):
    ck = torch.load(ckpt, weights_only=False)        # our own file; never load untrusted checkpoints like this
    model.load_state_dict(ck["model"]); opt.load_state_dict(ck["opt"]); sched.load_state_dict(ck["sched"])
    g.set_state(ck["gen"]); start, best = ck["epoch"] + 1, ck["best"]
    print("resumed from epoch", ck["epoch"])
for epoch in range(start, epochs):
    model.train()
    for xb, yb in train_dl:
        xb, yb = xb.to(device), yb.to(device)
        loss = loss_fn(model(xb), yb)
        opt.zero_grad(set_to_none=True); loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step(); sched.step()
    model.eval()
    with torch.no_grad():
        logits = model(X_va); vl = loss_fn(logits, y_va).item(); acc = (logits.argmax(1) == y_va).float().mean().item()
    print(f"epoch {epoch:2d} val_loss {vl:.4f} val_acc {acc:.3f} lr {sched.get_last_lr()[0]:.2e}")
    torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(),
                "gen": g.get_state(), "epoch": epoch, "best": min(best, vl)}, ckpt + ".tmp")
    os.replace(ckpt + ".tmp", ckpt)                   # atomic write
    if vl < best - 1e-4:
        best, bad = vl, 0; torch.save(model.state_dict(), "spirals_best.pt")
    else:
        bad += 1
        if bad >= patience:
            print("early stop"); break
