---
title: Chat templates and special tokens
description: How a list of messages becomes one token sequence, ChatML and Llama 3 formats, generation prompts, EOS handling, and the template bugs that silently ruin fine-tunes.
minutes: 15
objectives:
  - Render a conversation in ChatML and Llama 3 format by hand
  - Explain add_generation_prompt, BOS/EOS and end-of-turn tokens
  - Avoid train/inference template mismatches
---

## Explain it like I'm 10

A chat app shows separate bubbles for you and the assistant, but the model never sees bubbles. It sees one long string of text. A chat template is the rule that glues the bubbles together, with special marker tokens saying "the user speaks now", "the assistant speaks now" and "this turn is over".

Think of a play script. Each line starts with the speaker's name in capitals and ends with a full stop before the next speaker. An actor trained on scripts written one way will be confused by scripts written another way, and an actor who never learned where his line ends will keep talking.

Tiny example: the messages "user: Hi" and "assistant: Hello!" become one string like: start-marker, user, Hi, end-marker, start-marker, assistant, Hello!, end-marker. At answer time we stop right after "start-marker, assistant" so the model fills in the rest.

Words to know:
- **Token**: a small piece of text (a word or part of one) the model reads as a single unit.
- **Special token**: a reserved token used as a control marker, not ordinary text.
- **Chat template**: the recipe that turns a list of messages into one token string.
- **EOS / end-of-turn token**: the marker that tells the model to stop writing.
- **BOS**: the marker placed at the very beginning of the text.
- **Generation prompt**: the assistant header added at the end so the model knows it is its turn.

## A model only sees one string

Chat APIs take a list of `{"role", "content"}` messages, but the model consumes one token sequence. The
**chat template** (a Jinja template stored in `tokenizer_config.json` or `chat_template.jinja`) serialises
messages with **special tokens** marking where each turn starts and ends. The model learns during SFT that
after `<|im_start|>assistant\n` it should speak, and that emitting `<|im_end|>` ends its turn. Decoding stops
when that token is produced, because it is configured as an end-of-sequence token for generation.

Two common families:

```text
ChatML (Qwen, many open models)
<|im_start|>system
You are helpful.<|im_end|>
<|im_start|>user
Hi<|im_end|>
<|im_start|>assistant
Hello!<|im_end|>

Llama 3
<|begin_of_text|><|start_header_id|>system<|end_header_id|>

You are helpful.<|eot_id|><|start_header_id|>user<|end_header_id|>

Hi<|eot_id|><|start_header_id|>assistant<|end_header_id|>

Hello!<|eot_id|>
```

Special tokens are single vocabulary entries, not the literal characters: `<|im_end|>` is one token id. If user
text contains the string `<|im_end|>`, a correct tokenizer does **not** turn it into the control token
(otherwise users could inject turns).

## A from-scratch renderer

```python run
def chatml(messages, add_generation_prompt=False):
    out = ""
    for m in messages:
        out += f"<|im_start|>{m['role']}\n{m['content']}<|im_end|>\n"
    if add_generation_prompt:
        out += "<|im_start|>assistant\n"      # cue the model to answer; nothing after it
    return out

conv = [{"role": "system", "content": "Answer in one word."},
        {"role": "user", "content": "Capital of France?"}]
print(chatml(conv, add_generation_prompt=True))
print("---- training example (with the answer) ----")
print(chatml(conv + [{"role": "assistant", "content": "Paris"}]))
```

`add_generation_prompt=True` is for **inference**: it appends the assistant header so the model writes the
answer. For **training** you render the full conversation including the assistant turn and its end token.

## The real code

```python
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("Qwen/Qwen3-0.6B")
messages = [{"role": "user", "content": "Capital of France?"}]

text = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt")

# Assistant-token mask (needs {% generation %} ... {% endgeneration %} markers in the template):
out = tok.apply_chat_template(messages + [{"role": "assistant", "content": "Paris"}],
                              return_assistant_tokens_mask=True, return_dict=True)
```

`SFTTrainer` applies the template automatically to `messages` datasets; `chat_template_path` in `SFTConfig`
sets a template on a base model that has none, and `eos_token` aligns the stop token with it (for example
`eos_token="<|im_end|>"` for a Qwen2.5 base).

## Template bugs that ruin fine-tunes

| Bug | Symptom |
|---|---|
| Training with one template, serving with another | model ignores instructions, leaks role headers into output |
| End-of-turn token not in the labels | model never stops generating at inference |
| EOS id at inference differs from the end-of-turn token trained on | runs until `max_tokens` |
| Double BOS (template adds `<|begin_of_text|>` and tokenizer adds it again) | subtle quality drop |
| `pad_token = eos_token` *and* pad positions masked out of loss | the model never learns to emit EOS (only an issue if EOS is masked as padding) |
| New special tokens added without resizing embeddings | index errors, or random untrained embeddings |

## Exercise: Llama 3 format

Implement `llama3(messages, add_generation_prompt)` producing the format shown above: start with
`<|begin_of_text|>`, then for each message `<|start_header_id|>{role}<|end_header_id|>\n\n{content}<|eot_id|>`,
and if `add_generation_prompt` append `<|start_header_id|>assistant<|end_header_id|>\n\n`.

```python exercise id=llama3
def llama3(messages, add_generation_prompt=False):
    # TODO
    return ""

conv = [{"role": "user", "content": "Hi"}]
print(repr(llama3(conv, True)))
print(repr(llama3(conv + [{"role": "assistant", "content": "Hello!"}])))
```

```text expect id=llama3
'<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\nHi<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n'
'<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\nHi<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\nHello!<|eot_id|>'
```

```python solution id=llama3
def llama3(messages, add_generation_prompt=False):
    out = "<|begin_of_text|>"
    for m in messages:
        out += f"<|start_header_id|>{m['role']}<|end_header_id|>\n\n{m['content']}<|eot_id|>"
    if add_generation_prompt:
        out += "<|start_header_id|>assistant<|end_header_id|>\n\n"
    return out

conv = [{"role": "user", "content": "Hi"}]
print(repr(llama3(conv, True)))
print(repr(llama3(conv + [{"role": "assistant", "content": "Hello!"}])))
```

## Interview check

**Q: What is a chat template and where does it live?**
> A Jinja template, shipped with the tokenizer (`chat_template` in `tokenizer_config.json` or a `chat_template.jinja` file), that serialises a list of role/content messages into the exact string, with special tokens, the model was trained on. `tokenizer.apply_chat_template` renders it.

**Q: What does add_generation_prompt do, and when must it be False?**
> It appends the assistant header (for example `<|im_start|>assistant\n`) so generation begins as the assistant. It must be False when rendering complete training examples, otherwise you add an empty extra assistant turn.

**Q: The fine-tuned model never stops talking. Most likely cause?**
> The end-of-turn token was not trained on (masked out or missing from the template output), or the generation config's EOS id differs from the token the template emits. Check the rendered training text and labels, and set the `eos_token` / `generation_config.eos_token_id` to the end-of-turn token.

**Q: You fine-tune a base model that has no chat template. What do you do?**
> Pick a template (often copy one from an instruct model, for example via `chat_template_path`), add any new special tokens to the tokenizer, resize the embedding matrix, make sure those new embeddings (and usually `lm_head`) are trainable, and use the same template at inference.

**Q: Why are special tokens not just strings?**
> They are reserved single ids the tokenizer never produces from ordinary text, so user content cannot forge a role boundary (a basic prompt-injection defence), and the model gets an unambiguous, one-token signal for turn boundaries.
