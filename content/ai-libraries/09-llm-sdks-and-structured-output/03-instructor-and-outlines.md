---
title: "Structured-output libraries: instructor and outlines"
description: instructor's validate-and-retry loop over provider SDKs, and outlines' constrained decoding with regex and JSON-schema finite-state machines, rebuilt in small runnable form.
minutes: 16
objectives:
  - Use instructor with a Pydantic response_model and max_retries
  - Explain how constrained decoding masks tokens with a finite-state machine
  - Choose between retries, native structured outputs and constrained decoding
---

## Explain it like I'm 10

**What it is for:** making an AI's answer always fit a form.

There are two ways, and the analogy makes the difference clear:

* **instructor** is a teacher who marks your answer sheet after you hand it in. If a box is wrong, it returns the sheet
  with a note ("priority must be low, medium or high") and you try again. This works with any AI service.
* **outlines** is a stencil laid over the page while you write. You physically cannot write outside the allowed
  shapes. It works by hiding the words the model is not allowed to say next (**constrained decoding**), so it needs
  access to the model's word scores, which means models you run yourself.

**Words:** a **regex** (regular expression) is a pattern like "three digits then a dash". A **finite-state machine** is
a map of "where you are in the pattern" and "which characters may come next".

**Tiny example:** for the pattern "yes or no", after the model writes "y" the stencil only allows "e", then "s".

## instructor

```python
import instructor
from pydantic import BaseModel, Field

class Ticket(BaseModel):
    title: str = Field(max_length=60)
    priority: str = Field(pattern="^(low|medium|high)$")

client = instructor.from_provider("anthropic/claude-sonnet-5-5")     # or "openai/gpt-6-luna", "ollama/qwen2.5"
ticket = client.chat.completions.create(
    response_model=Ticket,
    messages=[{"role": "user", "content": "Extract a ticket: 'checkout page 500s, losing sales!'"}],
    max_retries=3,                        # on ValidationError: re-ask with the errors appended
    max_tokens=512,
)
print(ticket.priority)

# streaming partial objects for live UIs
for partial in client.chat.completions.create_partial(response_model=Ticket, messages=[...], max_tokens=512):
    print(partial)                        # fields fill in as tokens arrive
```

Older code uses `instructor.from_openai(OpenAI())` or `instructor.from_anthropic(Anthropic())`; `from_provider` is the
unified entry point. Under the hood instructor turns the model into a tool or JSON-mode schema (selectable with
`mode=`), parses the reply with Pydantic, and on failure re-prompts with the validation error. That is the loop you
built in module 2.

## outlines: constrained decoding

```python
import outlines
from transformers import AutoModelForCausalLM, AutoTokenizer
from typing import Literal

model = outlines.from_transformers(AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct"),
                                   AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct"))
label = model("Is this review positive? 'Loved it'", Literal["positive", "negative"])
ticket_json = model("Extract a ticket ...", Ticket)              # JSON guaranteed to match the schema
phone = model("Phone number:", outlines.types.Regex(r"\d{3}-\d{4}"))

# reusable generator (outlines 1.x): compile the output type once, call many times
from outlines import Generator
gen = Generator(model, Ticket)                 # Generator(model, output_type=None, backend=None)
raw = gen("Extract a ticket ...")              # returns a JSON string
ticket = Ticket.model_validate_json(raw)
```

`Generator` replaces the 0.x constructors (`outlines.generate.json`, `generate.regex`, `generate.text`). Output is a
string that matches the type, so you still parse it with Pydantic. Hosted models are wrapped too
(`outlines.from_openai(client, "<model id>")`), but there the provider's own structured-output feature does the
constraining, not outlines' token masks.

At each step the model produces logits for the whole vocabulary. outlines compiles the regex or schema into a
finite-state machine over **tokens**, and sets the logit of every token that would leave the allowed language to
minus infinity. The output is valid by construction. vLLM, SGLang, llama.cpp (grammars), and the providers' native
structured outputs all use the same idea (engines such as XGrammar and llguidance).

## Runnable: a token mask from a tiny state machine

```python run
import numpy as np

vocab = ["y", "e", "s", "n", "o", "yes", "no", "!", " ", "maybe"]
allowed_strings = ["yes", "no"]

def allowed_tokens(prefix):
    """tokens t such that prefix + t is still a prefix of some allowed string"""
    return [i for i, t in enumerate(vocab) if any(s.startswith(prefix + t) for s in allowed_strings)]

def is_complete(prefix):
    return prefix in allowed_strings

# a "model" that badly wants to say "maybe!"
logits = np.array([0.1, 0.0, 0.0, 0.2, 0.0, 0.3, 0.1, 2.0, 0.5, 3.0])
out = ""
while not is_complete(out):
    mask = np.full(len(vocab), -np.inf)
    mask[allowed_tokens(out)] = 0.0
    pick = int(np.argmax(logits + mask))
    print(f"prefix={out!r:6} allowed={[vocab[i] for i in allowed_tokens(out)]} pick={vocab[pick]!r}")
    out += vocab[pick]
print("final:", out)
```

Unconstrained greedy decoding would pick `"maybe"`. With the mask, the best allowed token is `"yes"` (logit 0.3).
Simplification: real libraries precompute the state machine once per schema and index it by token, so the mask is a
lookup, not a scan of the whole vocabulary on every step.

## Choosing

| Approach | Works with | Guarantees | Cost |
|---|---|---|---|
| Prompt + Pydantic validation + retries (instructor) | any API | valid after retries, or an error | extra calls on failure |
| Native structured outputs (OpenAI strict, Anthropic structured outputs, Gemini) | that provider | schema-valid JSON | schema feature limits |
| Constrained decoding (outlines, vLLM, llama.cpp grammars, Ollama `format`) | models you host | valid by construction | needs logit access |

Two caveats for all of them. A schema guarantees shape, not truth, so semantic validators and evals still matter.
And forcing a format can lower answer quality if the model must answer before it reasons; put a `reasoning` field
**before** the answer field, so the model writes its reasoning first.

## Exercise: a digit-pattern mask

Write `allowed(prefix)` for the pattern "exactly three digits, a dash, then two digits" (like `123-45`), over the
vocabulary below (single characters plus multi-character tokens). A token is allowed if `prefix + token` is still a
valid prefix of the pattern. Print the allowed tokens for three prefixes.

```python exercise id=mask
import re

vocab = ["1", "2", "3", "-", "12", "3-", "-4", "45", "a"]
FULL = re.compile(r"\d{3}-\d{2}")

def valid_prefix(s):
    # TODO: True if s can still be extended to match FULL
    return True

def allowed(prefix):
    return [t for t in vocab if valid_prefix(prefix + t)]

print(allowed(""))
print(allowed("12"))
print(allowed("123-4"))
```

```text expect id=mask
['1', '2', '3', '12', '45']
['1', '2', '3', '3-']
['1', '2', '3']
```

```python solution id=mask
import re

vocab = ["1", "2", "3", "-", "12", "3-", "-4", "45", "a"]
FULL = re.compile(r"\d{3}-\d{2}")

def valid_prefix(s):
    if len(s) > 6:
        return False
    for i, ch in enumerate(s):
        if i == 3:
            if ch != "-":
                return False
        elif not ch.isdigit():
            return False
    return True

def allowed(prefix):
    return [t for t in vocab if valid_prefix(prefix + t)]

print(allowed(""))
print(allowed("12"))
print(allowed("123-4"))
```

## Interview check

**Q: How does instructor make output reliable?**
> It converts a Pydantic model into the provider's tool or JSON schema, parses the reply with Pydantic, and when validation fails it re-asks with the error messages appended, up to `max_retries`. Validators (including semantic ones) become the retry signal.

**Q: How does constrained decoding work?**
> The grammar or schema is compiled into a state machine over the tokenizer's vocabulary. At each generation step, tokens that cannot lead to a valid string get their logits set to minus infinity, so the sampler can only choose valid continuations. Output always parses.

**Q: Why can't you use outlines with a hosted API?**
> It needs the logits at every step, which hosted APIs do not expose. For hosted models, use the provider's native structured outputs (which do constrained decoding on their side) or a validate-and-retry library like instructor.

**Q: Can strict schemas reduce answer quality?**
> Yes. If the answer field comes first, the model must commit before reasoning, and very tight formats can push it off its natural distribution. Put a reasoning or evidence field first, keep schemas reasonably simple, and measure with evals.

**Q: What are the limits of provider strict modes?**
> They support a subset of JSON Schema: for example all fields required (optional ones as nullable), `additionalProperties: false`, limits on nesting depth and enum size, and some keywords unsupported. Check the provider's list before designing a complex schema.
