"""Linear regression three ways: normal equation (numpy), gradient descent (numpy), PyTorch autograd."""
import numpy as np
import torch

rng = np.random.default_rng(0)
x = rng.uniform(-1, 1, (200, 1)); y = 3 * x + 2 + rng.normal(0, 0.1, (200, 1))
X = np.hstack([np.ones_like(x), x])
print("normal equation:", np.linalg.lstsq(X, y, rcond=None)[0].ravel())

w = np.zeros((2, 1))
for _ in range(500):
    w -= 0.5 * 2 / len(y) * X.T @ (X @ w - y)
print("numpy GD:       ", w.ravel())

torch.manual_seed(0)
xt, yt = torch.tensor(x, dtype=torch.float32), torch.tensor(y, dtype=torch.float32)
model = torch.nn.Linear(1, 1)
opt = torch.optim.SGD(model.parameters(), lr=0.5)
for _ in range(500):
    loss = torch.nn.functional.mse_loss(model(xt), yt)
    opt.zero_grad(); loss.backward(); opt.step()
print("torch:          ", model.bias.item(), model.weight.item())
