---
title: Structured LLM output with Pydantic
description: Turn free-form model text into typed objects, generate the JSON Schema an LLM needs, and retry with the validation errors as feedback.
minutes: 15
objectives:
  - Generate a tool or response schema with model_json_schema
  - Parse model output with model_validate_json and handle ValidationError
  - Build a validate-and-retry loop that feeds errors back to the model
---

## Explain it like I'm 10

**What it is for:** an LLM writes text, but your program needs neat, checked data. Pydantic is a checker that turns text into a filled-in form and refuses forms with missing or wrong boxes.

**Analogy:** a school trip permission slip. It has boxes: name, class, "yes or no". If a parent writes "maybe" in the yes/no box, the teacher hands it back and says exactly which box is wrong. Pydantic is that teacher, the slip's layout is the **schema** (a description of which boxes exist and what may go in them), and handing it back with a note is a **retry with feedback**.

**Tiny example:** you ask the model for `{"priority": "low" | "medium" | "high"}`. It replies `"urgent"`. Pydantic says "priority must be low, medium or high", you send that back, and the model fixes it.

Words: **validation** means checking data against the rules; a **model** in Pydantic means a class that describes the form (not an AI model).

> The Pydantic basics (fields, constraints, strict mode, validators, serialization, aliases) are taught in the FastAPI
> track: [Models, fields and constraints](/learn/fastapi/03-pydantic-v2/01-models-and-fields),
> [Validators](/learn/fastapi/03-pydantic-v2/02-validators),
> [Serialization, aliases and config](/learn/fastapi/03-pydantic-v2/03-serialization-aliases-config) and
> [Nested models, unions and settings](/learn/fastapi/03-pydantic-v2/04-nested-unions-and-settings).
> This module covers only what is specific to LLM work. Everything here runs on real Pydantic v2.

## The problem

An LLM returns **text**. Even when you ask for JSON, you can get a trailing comment, a missing field, `"high"` where
you wanted a number, or a fenced code block around it. Production code needs three things:

1. a **schema** to send to the model, so it knows the shape;
2. a **parser** that rejects anything off-contract with precise errors;
3. a **recovery path**: retry with the errors, repair, or fail loudly.

Pydantic gives you 1 and 2. You write 3, or use instructor (module 9), which is exactly that loop.

## The schema is the prompt

`model_json_schema()` produces JSON Schema (draft 2020-12). `Field(description=...)` text lands in the schema, and the
model reads it. Descriptions are prompt engineering.

```python run
import json
from typing import Literal
from pydantic import BaseModel, Field

class Ticket(BaseModel):
    """A support ticket extracted from an email."""
    title: str = Field(description="Short summary, at most 8 words", max_length=60)
    priority: Literal["low", "medium", "high"]
    product: str
    refund_requested: bool = False

schema = Ticket.model_json_schema()
print(schema["description"])
print(sorted(schema["properties"]))
print(schema["required"])
print(schema["properties"]["priority"])
```

That dict is what you pass as `input_schema` for an Anthropic tool, as `parameters` for an OpenAI function, or as
`response_format` / `text.format` for OpenAI structured outputs (both SDKs can also take the Pydantic class
directly; see module 9).

## Parsing what comes back

Use `model_validate_json` on the raw string. It parses JSON in Rust and validates in one pass. Real responses
often wrap JSON in a markdown fence, so strip that first.

```python run
import re
from typing import Literal
from pydantic import BaseModel, Field, ValidationError

class Ticket(BaseModel):
    title: str = Field(max_length=60)
    priority: Literal["low", "medium", "high"]
    product: str
    refund_requested: bool = False

def extract_json(text):
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.S)
    return m.group(1) if m else text.strip()

good = 'Sure!\n```json\n{"title": "Kettle leaks", "priority": "high", "product": "K-200"}\n```'
print(Ticket.model_validate_json(extract_json(good)))

bad = '{"title": "Kettle leaks", "priority": "urgent", "refund_requested": "maybe"}'
try:
    Ticket.model_validate_json(bad)
except ValidationError as e:
    for err in e.errors():
        print(err["loc"], err["type"])
```

## Validation errors are feedback

The errors are precise enough to send back to the model. This is the core of every structured-output library: call,
validate, and on failure re-prompt with the errors, up to N attempts.

```python run
from typing import Literal
from pydantic import BaseModel, ValidationError

class Ticket(BaseModel):
    title: str
    priority: Literal["low", "medium", "high"]

# a scripted fake LLM: wrong first, right after it sees the error
replies = iter(['{"title": "Login broken", "priority": "P1"}',
                '{"title": "Login broken", "priority": "high"}'])
def fake_llm(messages):
    return next(replies)

def structured_call(model_cls, prompt, max_retries=2):
    messages = [{"role": "user", "content": prompt}]
    for attempt in range(1, max_retries + 2):
        text = fake_llm(messages)
        try:
            return attempt, model_cls.model_validate_json(text)
        except ValidationError as e:
            messages += [{"role": "assistant", "content": text},
                         {"role": "user", "content": f"Fix these errors and reply with JSON only:\n{e}"}]
    raise RuntimeError("gave up")

attempt, t = structured_call(Ticket, "Extract a ticket from: 'I cannot log in!!'")
print(attempt, t.priority)
```

Simplification: the fake model is scripted. A real one is not guaranteed to fix the error, so cap retries and log
every failure. That data tells you whether your schema or prompt is unclear.

## Exercise: partial-credit extraction

Write `parse_all(texts)` that validates each string as an `Invoice` and returns `(ok, errors)`: `ok` is the list of
valid invoices' `number` fields, and `errors` is a list of `(index, sorted list of error locations as dotted strings)`.

```python exercise id=invoices
from pydantic import BaseModel, Field, ValidationError

class Line(BaseModel):
    sku: str
    qty: int = Field(gt=0)

class Invoice(BaseModel):
    number: str
    lines: list[Line]

def parse_all(texts):
    ok, errors = [], []
    # TODO
    return ok, errors

texts = [
    '{"number": "A1", "lines": [{"sku": "x", "qty": 2}]}',
    '{"number": "A2", "lines": [{"sku": "x", "qty": 0}, {"qty": 1}]}',
    '{"lines": []}',
]
print(parse_all(texts))
```

```text expect id=invoices
(['A1'], [(1, ['lines.0.qty', 'lines.1.sku']), (2, ['number'])])
```

```python solution id=invoices
from pydantic import BaseModel, Field, ValidationError

class Line(BaseModel):
    sku: str
    qty: int = Field(gt=0)

class Invoice(BaseModel):
    number: str
    lines: list[Line]

def parse_all(texts):
    ok, errors = [], []
    for i, t in enumerate(texts):
        try:
            ok.append(Invoice.model_validate_json(t).number)
        except ValidationError as e:
            errors.append((i, sorted(".".join(str(p) for p in err["loc"]) for err in e.errors())))
    return ok, errors

texts = [
    '{"number": "A1", "lines": [{"sku": "x", "qty": 2}]}',
    '{"number": "A2", "lines": [{"sku": "x", "qty": 0}, {"qty": 1}]}',
    '{"lines": []}',
]
print(parse_all(texts))
```

## Interview check

**Q: Why use `model_validate_json` rather than `json.loads` then `model_validate`?**
> It parses and validates in one pass in Rust, which is faster and gives JSON-aware errors. It also applies JSON-mode coercions, such as ISO strings to datetimes in strict mode. With `json.loads` first, you get a `JSONDecodeError` and a `ValidationError` as two different failure types.

**Q: How do field descriptions affect an LLM?**
> They are copied into the JSON Schema that the model sees as the tool or response definition, so they act as per-field instructions. Clear descriptions and `Literal` enums cut validation failures more than prompt text does.

**Q: The model returns valid JSON with a value outside your enum. What happens and what do you do?**
> Validation raises a `literal_error` at that location. Re-prompt with the error text (a bounded retry), or use provider-side structured outputs or constrained decoding so the token can never be generated. Log the failure rate either way.

**Q: When is a retry loop not enough?**
> When failures are semantic rather than syntactic, for example a valid but wrong amount. Validators can catch some of these (totals must add up), but you still need evals. Retries also cost latency and tokens, so for high-volume paths prefer constrained decoding or native structured outputs.

**Q: What is wrong with `class Answer(BaseModel): data: dict`?**
> It tells the model and the validator nothing, so any object passes. Schemas for LLMs should be as narrow as possible: explicit fields, `Literal`s for categories, constraints on numbers and lengths, and discriminated unions for alternatives.
