---
title: Tool calls, discriminated unions and semantic validators
description: Define tools as Pydantic models, dispatch a model's tool call through a discriminated union, and enforce business rules with validators.
minutes: 15
objectives:
  - Generate tool definitions from Pydantic models
  - Dispatch tool calls safely with a discriminated union
  - Catch semantic errors with model validators
---

## Explain it like I'm 10

**What it is for:** an LLM can ask your program to do things ("check the weather", "refund an order"). Each such action is a **tool**. Pydantic describes what each tool needs and checks the request before you run it.

**Analogy:** a restaurant kitchen with order tickets. Each dish has its own ticket layout. The cook reads the dish name first, then checks the right ticket's boxes. An order for a dish not on the menu is refused. A **discriminated union** is "read the dish name first, then use that dish's form". A **validator** is an extra rule, like "a refund cannot be more than 500".

**Tiny example:** the model sends `{"name": "refund", "amount": 9000}`. The refund form says the amount must be at most 500, so the request is rejected before any money moves.

## Tools are schemas

An LLM tool is a name, a description and a JSON Schema for its input. Write each tool's input as a Pydantic model,
and generate the definitions instead of writing JSON by hand.

```python run
from pydantic import BaseModel, Field

class GetWeather(BaseModel):
    """Get the current weather for a city."""
    city: str = Field(description="City name, e.g. Pune")
    unit: str = Field(default="c", pattern="^[cf]$")

class SearchDocs(BaseModel):
    """Search the internal knowledge base."""
    query: str
    top_k: int = Field(default=3, ge=1, le=10)

def to_anthropic_tool(model):
    s = model.model_json_schema()
    return {"name": model.__name__, "description": s.pop("description"), "input_schema": s}

for t in [to_anthropic_tool(GetWeather), to_anthropic_tool(SearchDocs)]:
    print(t["name"], "|", t["description"], "|", t["input_schema"].get("required"))
```

The OpenAI form is the same schema under `{"type": "function", "name": ..., "parameters": ...}` (Responses API)
or nested under `"function"` (Chat Completions).

## Dispatch with a discriminated union

When the model calls a tool, you get `name` and `input`. A discriminated union validates the input against the right
model in one step. It looks only at the discriminator, so it does not try every member, and the error messages are clear.

```python run
from typing import Annotated, Literal, Union
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

class GetWeather(BaseModel):
    name: Literal["get_weather"]
    city: str

class Refund(BaseModel):
    name: Literal["refund"]
    order_id: str
    amount: float = Field(gt=0, le=500)

ToolCall = TypeAdapter(Annotated[Union[GetWeather, Refund], Field(discriminator="name")])

def handle(call):
    if isinstance(call, GetWeather):
        return f"weather in {call.city}: 31C"
    return f"refunded {call.amount:.2f} on {call.order_id}"

for raw in [{"name": "get_weather", "city": "Pune"},
            {"name": "refund", "order_id": "o-9", "amount": "20"},
            {"name": "refund", "order_id": "o-9", "amount": 9000},
            {"name": "delete_db"}]:
    try:
        print(handle(ToolCall.validate_python(raw)))
    except ValidationError as e:
        print("rejected:", e.errors()[0]["type"])
```

`delete_db` fails with `union_tag_invalid`. An LLM cannot invoke a tool you did not register, and an amount over
the limit never reaches your refund code. **Validation is a security boundary for agents.**

## Semantic validators

Types catch shape. Business rules need validators. An `after` model validator sees the whole object.

```python run
from pydantic import BaseModel, model_validator, ValidationError

class Item(BaseModel):
    name: str
    price: float
    qty: int

class Receipt(BaseModel):
    items: list[Item]
    total: float

    @model_validator(mode="after")
    def total_matches(self):
        s = round(sum(i.price * i.qty for i in self.items), 2)
        if abs(s - self.total) > 0.01:
            raise ValueError(f"total {self.total} != sum of items {s}")
        return self

try:
    Receipt.model_validate({"items": [{"name": "tea", "price": 2.5, "qty": 2}], "total": 6})
except ValidationError as e:
    print(e.errors()[0]["msg"])
print(Receipt.model_validate({"items": [{"name": "tea", "price": 2.5, "qty": 2}], "total": 5}).total)
```

That message is ideal retry feedback: the model sees exactly which arithmetic it got wrong.

## Exercise: a citation validator

RAG answers must cite only the sources they were given. Add a `field_validator` on `citations`, using
`ValidationInfo.context`, that rejects any citation id not in `context["allowed"]`. Print the result for each case.

```python exercise id=cites
from pydantic import BaseModel, ValidationError, field_validator, ValidationInfo

class Answer(BaseModel):
    text: str
    citations: list[str]

    # TODO: field_validator("citations") using info.context["allowed"]

ctx = {"allowed": {"doc1", "doc2"}}
for cites in [["doc1"], ["doc2", "doc9"], []]:
    try:
        a = Answer.model_validate({"text": "x", "citations": cites}, context=ctx)
        print("ok", a.citations)
    except ValidationError as e:
        print("bad", e.errors()[0]["msg"])
```

```text expect id=cites
ok ['doc1']
bad Value error, unknown citations: ['doc9']
ok []
```

```python solution id=cites
from pydantic import BaseModel, ValidationError, field_validator, ValidationInfo

class Answer(BaseModel):
    text: str
    citations: list[str]

    @field_validator("citations")
    @classmethod
    def known_sources(cls, v, info: ValidationInfo):
        allowed = (info.context or {}).get("allowed", set())
        unknown = sorted(c for c in v if c not in allowed)
        if unknown:
            raise ValueError(f"unknown citations: {unknown}")
        return v

ctx = {"allowed": {"doc1", "doc2"}}
for cites in [["doc1"], ["doc2", "doc9"], []]:
    try:
        a = Answer.model_validate({"text": "x", "citations": cites}, context=ctx)
        print("ok", a.citations)
    except ValidationError as e:
        print("bad", e.errors()[0]["msg"])
```

Should an empty citation list be allowed? Here it is. In a strict RAG product you might require at least one, or
require the answer to say "I don't know". That is a product decision. Make it explicit in the schema.

## Interview check

**Q: Why use a discriminated union for tool calls instead of a plain union?**
> A plain union tries each member in turn ("smart mode") and can match the wrong one, with confusing errors. A discriminator on `name` picks the model directly, rejects unknown names with `union_tag_invalid`, is faster, and produces a cleaner `oneOf` schema with a mapping.

**Q: How is validation a security control in an agent?**
> The model's output is untrusted input, since it can be steered by prompt injection. Validating tool arguments, such as allowed tool names, bounded amounts, id formats and allowed citations, means injected instructions cannot push arbitrary values into side-effecting code. Authorization checks still happen in the tool itself.

**Q: How do you pass request-specific data, such as the allowed document ids, into a validator?**
> Through `model_validate(..., context={...})` and `ValidationInfo.context` in the validator. That keeps validators pure and avoids globals.

**Q: Field validator or model validator?**
> Use a field validator for rules about one field, such as format or allowed values. Use an `after` model validator for cross-field rules, such as a total matching its lines or an end date after a start date. Use a `before` model validator to reshape raw input, such as accepting a legacy key.

**Q: What does a good validator error message look like for LLM retries?**
> It says what is wrong and what is expected, with the actual values: "total 6 != sum of items 5.0". Vague messages like "invalid" lead to blind retries.
