"""GRPO with a verifiable reward on maths problems. Needs a GPU; vLLM optional (pip install vllm, then --vllm).

    accelerate launch grpo_math.py --max-steps 50
"""
import argparse
import re

from datasets import load_dataset
from trl import GRPOConfig, GRPOTrainer

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="Qwen/Qwen2.5-0.5B-Instruct")
ap.add_argument("--max-steps", type=int, default=50)
ap.add_argument("--vllm", action="store_true")
args = ap.parse_args()

def _text(c):
    return c[0]["content"] if isinstance(c, list) else c

def accuracy(completions, solution, **kwargs):
    out = []
    for c, sol in zip(completions, solution):
        m = re.search(r"\boxed\{(.*?)\}", _text(c))
        out.append(1.0 if m and m.group(1).strip() == str(sol).strip() else 0.0)
    return out

def boxed_format(completions, **kwargs):
    return [0.2 if re.search(r"\boxed\{.*?\}", _text(c)) else 0.0 for c in completions]

data = load_dataset("trl-lib/DeepMath-103K", split="train[:2000]")

trainer = GRPOTrainer(
    model=args.model,
    reward_funcs=[accuracy, boxed_format],
    train_dataset=data,
    args=GRPOConfig(
        output_dir="out-grpo",
        max_steps=args.max_steps,
        num_generations=8,
        per_device_train_batch_size=8,
        max_completion_length=512,
        learning_rate=1e-6,
        beta=0.0,
        use_vllm=args.vllm,
        logging_steps=5,
        report_to="none",
    ),
)
trainer.train()
