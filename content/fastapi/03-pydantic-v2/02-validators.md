---
title: Validators
description: field_validator and model_validator in before, after, wrap and plain modes, Annotated validators, ValidationInfo, and how errors surface as 422.
minutes: 15
objectives:
  - Write field and model validators in the right mode
  - Do cross-field validation with model_validator(mode="after")
  - Know how validator errors appear in FastAPI responses
---

## Explain it like I'm 10

Validators are your own checking rules for a model, beyond simple types. They can run before or after Pydantic's normal checks, on one field or on the whole model.

Think of a school trip permission slip. The office checks each box is filled correctly (normal checks). Then a teacher reads the whole slip to make sure the pickup time is after the trip ends (a cross-field rule).

Tiny example: a field_validator refuses the username "admin" after the string check, and a "before" one turns the text "a, b,,c" into the list ["a", "b", "c"]. A model_validator checks that check_out is after check_in. If a rule fails, FastAPI sends a 422 error that names the field and the reason.

**Words to know**
- **Validator**: a function that checks or changes a value.
- **field_validator**: a validator for one field.
- **model_validator**: a validator for the whole model, good for rules between fields.
- **before / after**: run before Pydantic's checks, or after.
- **wrap / plain**: run around Pydantic's own check, or replace it entirely.
- **ValidationInfo**: extra information, like values of fields already checked.
- **422**: the status code FastAPI uses for invalid input.

## The modes

| Mode | Runs | Receives | Use for |
|---|---|---|---|
| `before` | before Pydantic's own parsing | raw input (any type) | normalising input: split a CSV string, strip, map legacy names |
| `after` (default) | after parsing | the typed value | business rules on clean data |
| `wrap` | around parsing | value plus a `handler` you call | fallbacks, or catching and rewriting errors |
| `plain` | instead of parsing | raw input | full custom parsing (rare) |

Raise `ValueError` (or `PydanticCustomError` for a custom `type`) inside a validator. Pydantic converts
it into a `value_error` entry with your message. Don't raise `ValidationError` yourself.

```python run
from pydantic import BaseModel, field_validator, ValidationError

class Signup(BaseModel):
    username: str
    tags: list[str] = []

    @field_validator("username", mode="after")
    @classmethod
    def no_admin(cls, v: str) -> str:
        if v.lower() == "admin":
            raise ValueError("reserved username")
        return v

    @field_validator("tags", mode="before")
    @classmethod
    def split_csv(cls, v):
        if isinstance(v, str):
            return [t.strip() for t in v.split(",") if t.strip()]
        return v

print(Signup(username="ada", tags="a, b,,c").model_dump())
try:
    Signup(username="Admin")
except ValidationError as e:
    err = e.errors()[0]
    print(err["loc"], err["type"], err["msg"])
```

## Cross-field rules: `model_validator`

An `after` model validator receives the constructed instance (`self`) and must return it. A `before`
model validator receives the raw dict, which suits renaming keys or applying defaults that depend on
other keys.

```python run
from datetime import date
from typing import Any
from pydantic import BaseModel, model_validator, ValidationError

class Booking(BaseModel):
    check_in: date
    check_out: date
    guests: int = 1

    @model_validator(mode="before")
    @classmethod
    def legacy_names(cls, data: Any) -> Any:
        if isinstance(data, dict) and "from" in data:
            data = dict(data)                 # never mutate the caller's dict
            data["check_in"] = data.pop("from")
        return data

    @model_validator(mode="after")
    def order(self) -> "Booking":
        if self.check_out <= self.check_in:
            raise ValueError("check_out must be after check_in")
        return self

print(Booking(**{"from": "2026-01-01", "check_out": "2026-01-03"}).model_dump(mode="json"))
try:
    Booking(check_in="2026-01-05", check_out="2026-01-05")
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["type"], e.errors()[0]["msg"])
```

A model-level error has `loc == ()`. In FastAPI it shows up as `["body"]`, which is less helpful to a
front-end trying to highlight a field. For field-highlighting UIs, prefer field validators that use
`info.data`, or raise errors with custom locations in a handler.

## Using other fields: `ValidationInfo`

Field validators run in **field definition order**. `info.data` holds the fields that have already
validated successfully, so a field can only depend on fields declared above it.

```python run
from pydantic import BaseModel, field_validator, ValidationInfo, ValidationError

class PasswordChange(BaseModel):
    password: str
    confirm: str

    @field_validator("confirm")
    @classmethod
    def match(cls, v: str, info: ValidationInfo) -> str:
        if "password" in info.data and v != info.data["password"]:
            raise ValueError("passwords do not match")
        return v

try:
    PasswordChange(password="abc12345", confirm="abc")
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["msg"])
```

## Annotated validators: reusable rules

```python run
from typing import Annotated
from pydantic import AfterValidator, BeforeValidator, BaseModel, ValidationError

def even(v: int) -> int:
    if v % 2:
        raise ValueError("must be even")
    return v

EvenInt = Annotated[int, AfterValidator(even)]
Trimmed = Annotated[str, BeforeValidator(lambda v: v.strip() if isinstance(v, str) else v)]

class Grid(BaseModel):
    width: EvenInt
    label: Trimmed

print(Grid(width="4", label="  hi ").model_dump())
try:
    Grid(width=3, label="x")
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["msg"])
```

## In FastAPI

```python run
from fastapi import FastAPI
from pydantic import BaseModel, field_validator

app = FastAPI()

class Coupon(BaseModel):
    code: str

    @field_validator("code")
    @classmethod
    def upper_and_prefix(cls, v: str) -> str:
        v = v.upper()
        if not v.startswith("SAVE"):
            raise ValueError("unknown coupon prefix")
        return v

@app.post("/coupons")
async def apply(c: Coupon):
    return {"code": c.code}

async def main():
    async with client(app) as cl:
        print((await cl.post("/coupons", json={"code": "save10"})).json())
        r = await cl.post("/coupons", json={"code": "free"})
        e = r.json()["detail"][0]
        print(r.status_code, e["type"], e["loc"], e["msg"])

asyncio.run(main())
```

## Exercise: a date-range filter

Write `Range` with `start: int` and `end: int`, both from 0 to 100 via `Field`. Add:
* a `before` field validator on both fields that turns the string `"max"` into `100`
* an `after` model validator raising `ValueError("start must be <= end")` when start is greater than end

```python exercise id=range
from pydantic import BaseModel, Field, field_validator, model_validator, ValidationError

class Range(BaseModel):
    start: int = Field(ge=0, le=100)
    end: int = Field(ge=0, le=100)
    # TODO: validators

for data in [{"start": 5, "end": "max"}, {"start": 50, "end": 10}, {"start": -1, "end": 3}]:
    try:
        print(Range(**data).model_dump())
    except ValidationError as e:
        print([(x["loc"], x["type"]) for x in e.errors()])
```

```text expect id=range
{'start': 5, 'end': 100}
[((), 'value_error')]
[(('start',), 'greater_than_equal')]
```

```python solution id=range
from pydantic import BaseModel, Field, field_validator, model_validator, ValidationError

class Range(BaseModel):
    start: int = Field(ge=0, le=100)
    end: int = Field(ge=0, le=100)

    @field_validator("start", "end", mode="before")
    @classmethod
    def max_alias(cls, v):
        return 100 if v == "max" else v

    @model_validator(mode="after")
    def ordered(self):
        if self.start > self.end:
            raise ValueError("start must be <= end")
        return self

for data in [{"start": 5, "end": "max"}, {"start": 50, "end": 10}, {"start": -1, "end": 3}]:
    try:
        print(Range(**data).model_dump())
    except ValidationError as e:
        print([(x["loc"], x["type"]) for x in e.errors()])
```

## Interview check

**Q: Before vs after validators: which do you default to?**
> After, because the value is already parsed into the declared type and the rule is easier to write and reason about. Use before only to reshape raw input that would otherwise fail parsing, such as a CSV string into a list or legacy key names.

**Q: Why did the model validator not run when a field was invalid?**
> An `after` model validator only runs when all fields validated. If any field failed, construction stops and the field errors are reported. A `before` model validator always runs first.

**Q: How do you validate that `confirm` equals `password`?**
> Either use a field validator on `confirm` reading `info.data["password"]` (which requires `password` to be declared first and to have validated), or use an after model validator. The field version gives a better `loc` for UIs.

**Q: What should a validator raise?**
> `ValueError` or `AssertionError` (assertions are skipped under `python -O`, so prefer `ValueError`), or `PydanticCustomError("my_type", "message")` for a custom error type. Pydantic collects these into a `ValidationError`, and FastAPI turns that into a 422.

**Q: What replaced `@root_validator(pre=True)` and `@validator(each_item=True)`?**
> `@model_validator(mode="before")`, and validators attached to the inner type, for example `list[Annotated[int, AfterValidator(f)]]`. Validators must be classmethods (except after model validators, which are instance methods), and `@validator(always=True)` became `validate_default=True` on the field.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
