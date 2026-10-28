"""DPO with a LoRA adapter on top of an instruct model (the reference is the base with the adapter disabled).

    python dpo_lora.py --max-steps 100
"""
import argparse

import torch
from datasets import load_dataset
from peft import LoraConfig
from trl import DPOConfig, DPOTrainer

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="Qwen/Qwen2.5-0.5B-Instruct")
ap.add_argument("--max-steps", type=int, default=100)
ap.add_argument("--beta", type=float, default=0.1)
args = ap.parse_args()

bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported()
data = load_dataset("trl-lib/ultrafeedback_binarized", split="train[:2000]")   # prompt / chosen / rejected

trainer = DPOTrainer(
    model=args.model,
    train_dataset=data,
    peft_config=LoraConfig(r=16, lora_alpha=32, target_modules="all-linear", task_type="CAUSAL_LM"),
    args=DPOConfig(
        output_dir="out-dpo",
        beta=args.beta,
        learning_rate=5e-6,
        max_steps=args.max_steps,
        per_device_train_batch_size=2,
        gradient_accumulation_steps=8,
        max_length=1024,
        bf16=bf16,
        fp16=not bf16,
        logging_steps=10,            # watch rewards/chosen, rewards/rejected, rewards/margins, rewards/accuracies
        report_to="none",
    ),
)
trainer.train()
trainer.save_model("out-dpo")
