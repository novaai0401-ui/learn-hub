---
title: Dataset formats and validation
description: JSONL with messages, prompt-completion and preference rows, tool-calling rows, splits, and a validator that rejects malformed examples before you pay for a GPU.
minutes: 13
objectives:
  - Write the standard SFT, preference and tool-calling row formats
  - Validate a JSONL file for structure and role order
  - Build train, validation and test splits without leakage
---

## Explain it like I'm 10

Before training, your examples must be written down in a shape the training tool understands, and checked for mistakes. A broken example found three hours into an expensive GPU job wastes real money, so we check everything first.

Think of filling in forms at a post office. Every form has the same boxes in the same order. A clerk checks each form at the counter: name filled in, address present, signature at the bottom. A form with missing boxes is handed back before it goes in the van.

Tiny example: one line of a training file says, in plain terms, "messages: user says Hi, assistant says Hello". A checker makes sure the roles take turns (user, assistant, user...) and that the last message is the assistant's. Then we keep some examples aside for testing, keeping all messages of the same conversation together so the test is fair.

Words to know:
- **JSONL**: a text file with one structured record (a JSON object) per line.
- **Messages format**: a list of role-and-text pairs that make up a chat.
- **Preference row**: a prompt with a chosen (better) and rejected (worse) answer.
- **Validation set**: held-out examples used to pick the best checkpoint.
- **Test set**: held-out examples used once at the very end.
- **Leakage**: when near-copies of test examples sneak into training, making scores look too good.
- **Hash**: a fixed number computed from text, used here to assign groups to splits repeatably.

## The formats

Almost every trainer and hosted API reads **JSONL**: one JSON object per line. The shapes TRL documents:

```python
# language modeling (continued pretraining or plain SFT on text)
{"text": "The sky is blue."}

# conversational language modeling (the most common SFT format)
{"messages": [{"role": "system", "content": "You are terse."},
              {"role": "user", "content": "What color is the sky?"},
              {"role": "assistant", "content": "Blue."}]}

# prompt-completion (loss on the completion by default)
{"prompt": [{"role": "user", "content": "What color is the sky?"}],
 "completion": [{"role": "assistant", "content": "Blue."}]}

# preference (DPO, ORPO, SimPO, reward modelling)
{"prompt": [{"role": "user", "content": "What color is the sky?"}],
 "chosen": [{"role": "assistant", "content": "Blue."}],
 "rejected": [{"role": "assistant", "content": "Green."}]}

# unpaired preference (KTO)
{"prompt": [...], "completion": [...], "label": True}

# tool calling: assistant messages carry tool_calls, tool results use role "tool", schemas in a tools column
{"messages": [{"role": "user", "content": "Weather in Paris?"},
              {"role": "assistant", "tool_calls": [{"type": "function", "function": {"name": "get_weather", "arguments": {"city": "Paris"}}}]},
              {"role": "tool", "name": "get_weather", "content": "18C, cloudy"},
              {"role": "assistant", "content": "18°C and cloudy."}],
 "tools": [{"type": "function", "function": {"name": "get_weather", "parameters": {"type": "object", "properties": {"city": {"type": "string"}}}}}]}
```

OpenAI's supervised fine-tuning API uses the same `messages` JSONL shape; its DPO method uses
`input` / `preferred_output` / `non_preferred_output` (OpenAI is winding its fine-tuning API down, with no new jobs after
6 January 2027, but other hosted APIs use near-identical shapes). Always check the exact schema of the provider you use.

## Validate before you train

A malformed row discovered at hour 3 of a GPU job is expensive. Typical checks: valid JSON, known keys,
roles from an allowed set, user and assistant turns alternate (after an optional system turn), the last
turn is the assistant's, no empty content, token length under `max_length`.

```python run
import json

ALLOWED = {"system", "user", "assistant"}

def validate(line):
    try:
        row = json.loads(line)
    except json.JSONDecodeError:
        return "invalid json"
    msgs = row.get("messages")
    if not isinstance(msgs, list) or not msgs:
        return "missing messages"
    roles = [m.get("role") for m in msgs]
    if any(r not in ALLOWED for r in roles):
        return "unknown role"
    if any(not str(m.get("content", "")).strip() for m in msgs):
        return "empty content"
    body = roles[1:] if roles[0] == "system" else roles
    if any(r == "system" for r in body):
        return "system not first"
    expected = ["user", "assistant"] * len(body)
    if body != expected[:len(body)]:
        return "roles do not alternate"
    if body[-1] != "assistant":
        return "last turn not assistant"
    return "ok"

lines = [
    '{"messages": [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]}',
    '{"messages": [{"role": "user", "content": "hi"}]}',
    '{"messages": [{"role": "user", "content": "a"}, {"role": "user", "content": "b"}, {"role": "assistant", "content": "c"}]}',
    '{"messages": [{"role": "system", "content": "s"}, {"role": "user", "content": "q"}, {"role": "assistant", "content": " "}]}',
    '{"messages": [{"role": "bot", "content": "x"}]}',
    '{"messages": [{"role": "user", "content": "q"}, {"role": "assistant", "content": "a"}',
]
for i, l in enumerate(lines):
    print(i, validate(l))
```

## Splits without leakage

* Hold out a **validation** set (for checkpoint selection) and a **test** set (touched once, at the end).
* Split by **group**, not by row, when rows are related: all turns of one conversation, all paraphrases of one
  question, all tickets from one customer go to the same split. Otherwise near-duplicates leak and the eval
  is optimistic.
* Deduplicate **before** splitting (next lesson).
* Keep a frozen, versioned copy of each split (a dataset hash or a commit in a data registry).

## Exercise: group-aware split

Assign each row to `"val"` if `zlib.crc32(group_id.encode()) % 10 == 0`, else `"train"`. This is deterministic and
keeps every group in a single split. Print the count per split and confirm no group appears in both.

```python exercise id=split
import zlib
rows = [{"group": f"conv{i // 3}", "text": f"turn {i}"} for i in range(60)]   # 20 conversations x 3 turns

def split_of(group_id):
    # TODO
    return "train"

splits = {"train": set(), "val": set()}
counts = {"train": 0, "val": 0}
for r in rows:
    s = split_of(r["group"])
    splits[s].add(r["group"]); counts[s] += 1
print(counts, "overlap:", len(splits["train"] & splits["val"]))
```

```text expect id=split
{'train': 51, 'val': 9} overlap: 0
```

```python solution id=split
import zlib
rows = [{"group": f"conv{i // 3}", "text": f"turn {i}"} for i in range(60)]   # 20 conversations x 3 turns

def split_of(group_id):
    return "val" if zlib.crc32(group_id.encode()) % 10 == 0 else "train"

splits = {"train": set(), "val": set()}
counts = {"train": 0, "val": 0}
for r in rows:
    s = split_of(r["group"])
    splits[s].add(r["group"]); counts[s] += 1
print(counts, "overlap:", len(splits["train"] & splits["val"]))
```

## Interview check

**Q: What format would you store SFT data in?**
> JSONL with a `messages` list of role/content dicts (plus `tools` for tool calling). It is what TRL, Axolotl, Unsloth and the hosted APIs consume, and it keeps formatting separate from the chat template, which the trainer applies.

**Q: Why split by conversation or customer, not by row?**
> Related rows are near-duplicates. If they straddle train and test, the test set measures memorisation and over-estimates quality. Group-level splits give honest estimates of generalisation to new conversations or customers.

**Q: What would you validate in a fine-tuning dataset?**
> JSON validity, schema keys, allowed roles and order, final assistant turn, non-empty content, token length versus max_length, tool-call arguments parse as JSON and match the schema, no PII or secrets, no exact duplicates, and label balance for classification-style tasks.

**Q: Why use a hash for split assignment instead of random.shuffle?**
> It is deterministic and stable when the dataset grows: an existing group never moves between splits when new rows are added, so evaluations stay comparable across dataset versions.

**Q: How is a preference row different from an SFT row?**
> It has a prompt and two responses, chosen and rejected, for the same prompt. The loss compares their likelihoods instead of maximizing one target. KTO is the exception: unpaired rows with a binary desirable/undesirable label.
