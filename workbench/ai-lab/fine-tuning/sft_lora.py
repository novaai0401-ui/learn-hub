"""LoRA (or QLoRA) SFT of a small open model with TRL.

    pip install -r requirements.txt
    python sft_lora.py                      # LoRA on Qwen/Qwen3-0.6B, 200 steps
    python sft_lora.py --qlora              # 4-bit NF4 base + LoRA
    python sft_lora.py --max-steps 50 --model Qwen/Qwen2.5-0.5B-Instruct

Saves the adapter to ./out-sft, then reloads it, prints a sample generation and merges it into a bf16 copy.
"""
import argparse

import torch
from datasets import load_dataset
from peft import LoraConfig, PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from trl import SFTConfig, SFTTrainer

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="Qwen/Qwen3-0.6B")
ap.add_argument("--dataset", default="trl-lib/Capybara")
ap.add_argument("--max-steps", type=int, default=200)
ap.add_argument("--qlora", action="store_true")
ap.add_argument("--out", default="out-sft")
args = ap.parse_args()

bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported()
dtype = torch.bfloat16 if bf16 else torch.float16

quant = None
if args.qlora:
    quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                               bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=dtype)

train = load_dataset(args.dataset, split="train[:2000]")
evals = load_dataset(args.dataset, split="train[2000:2100]")

trainer = SFTTrainer(
    model=args.model,
    train_dataset=train,
    eval_dataset=evals,
    peft_config=LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear", task_type="CAUSAL_LM"),
    quantization_config=quant,
    args=SFTConfig(
        output_dir=args.out,
        max_steps=args.max_steps,
        learning_rate=2e-4,
        lr_scheduler_type="cosine",
        warmup_steps=0.03,
        per_device_train_batch_size=4,
        gradient_accumulation_steps=4,
        max_length=1024,
        packing=False,
        bf16=bf16,
        fp16=not bf16,
        optim="paged_adamw_8bit" if args.qlora else "adamw_torch",
        logging_steps=10,
        eval_strategy="steps",
        eval_steps=50,
        model_init_kwargs={"dtype": dtype},
        report_to="none",
    ),
)
trainer.model.print_trainable_parameters()
trainer.train()
print("eval:", trainer.evaluate())
trainer.save_model(args.out)

# reload: base + adapter, generate, merge into a bf16/fp16 copy
tok = AutoTokenizer.from_pretrained(args.model)
base = AutoModelForCausalLM.from_pretrained(args.model, dtype=dtype, device_map="auto")
model = PeftModel.from_pretrained(base, args.out)
msgs = [{"role": "user", "content": "Explain LoRA in two sentences."}]
ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt").to(model.device)
out = model.generate(ids, max_new_tokens=120, do_sample=False)
print(tok.decode(out[0][ids.shape[1]:], skip_special_tokens=True))
merged = model.merge_and_unload()
merged.save_pretrained(args.out + "-merged")
tok.save_pretrained(args.out + "-merged")
