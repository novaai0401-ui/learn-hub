---
title: Serialization, aliases and model_config
description: model_dump modes and include/exclude, field and computed serializers, aliases and camelCase APIs, from_attributes for ORMs, and PATCH with exclude_unset.
minutes: 16
objectives:
  - Control output with model_dump options, serializers and computed fields
  - Expose camelCase JSON while keeping snake_case Python
  - Implement a correct PATCH using exclude_unset and model_copy
---

## Explain it like I'm 10

Serialization means turning a model back into plain data, like a dictionary or JSON. Pydantic lets you choose which fields to include, rename fields for the outside world, and add computed values.

Think of a pupil who has a full name at home ("Anastasia Lee") and a nickname at school ("Ana"). Aliases let one field have a Python name and a different name on the wire. You also choose what goes in the school bag each day (include or exclude).

Tiny example: field first_name with alias firstName. Incoming JSON uses firstName; Python code uses first_name. model_dump(exclude={"password"}) leaves the password out. For a PATCH, model_dump(exclude_unset=True) gives only the fields the client actually sent, so you do not wipe the others.

**Words to know**
- **Serialization**: converting an object into plain data or JSON.
- **model_dump / model_dump_json**: produce a dict or a JSON string.
- **include / exclude**: choose fields to keep or drop.
- **Alias**: an alternative external name for a field.
- **computed_field**: a value worked out from other fields and included in output.
- **from_attributes**: build a model from an object's attributes, like an ORM row.
- **PATCH**: an HTTP method for partial updates.

## `model_dump` and its knobs

```python run
from datetime import datetime, timezone
from decimal import Decimal
from pydantic import BaseModel

class Order(BaseModel):
    id: int
    total: Decimal
    placed_at: datetime
    note: str | None = None
    internal: str = "x"

o = Order(id=1, total="9.90", placed_at=datetime(2026, 1, 2, 3, 4, tzinfo=timezone.utc))
print(o.model_dump())                       # Python objects
print(o.model_dump(mode="json"))            # JSON-safe: str for Decimal and datetime
print(o.model_dump(exclude={"internal"}, exclude_none=True))
print(o.model_dump_json(include={"id", "total"}))
```

FastAPI's `jsonable_encoder` does a similar job for arbitrary objects (dataclasses, datetimes, nested
models). It is what you use before storing to a JSON column or a NoSQL store.

## Custom serialization and computed fields

```python run
from decimal import Decimal
from pydantic import BaseModel, computed_field, field_serializer

class LineItem(BaseModel):
    name: str
    unit_price: Decimal
    qty: int

    @computed_field
    @property
    def subtotal(self) -> Decimal:
        return self.unit_price * self.qty

    @field_serializer("unit_price", "subtotal")
    def money(self, v: Decimal) -> str:
        return f"{v:.2f}"

li = LineItem(name="Lamp", unit_price="19.5", qty=3)
print(li.model_dump())
print(LineItem.model_json_schema(mode="serialization")["properties"]["subtotal"]["type"])
```

Computed fields appear in output and in the **serialization** JSON schema, so the OpenAPI response
schema documents them.

## Aliases: camelCase on the wire, snake_case in Python

```python run
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

class Profile(ApiModel):
    first_name: str
    last_name: str
    is_admin: bool = Field(False, alias="admin")   # explicit alias wins

p = Profile.model_validate({"firstName": "Ada", "lastName": "L", "admin": True})
print(p.first_name, p.is_admin)
print(Profile(first_name="Bo", last_name="X").model_dump(by_alias=True))
```

| Knob | Meaning |
|---|---|
| `alias` | name for both validation and serialization |
| `validation_alias` / `serialization_alias` | separate in and out names. `AliasChoices("a", "b")` accepts several input names |
| `populate_by_name=True` | also accept the Python field name on input. Pydantic 2.11 added `validate_by_name` and `validate_by_alias` as finer-grained replacements |
| `by_alias=True` | use aliases when dumping. FastAPI's `response_model` dumps **by alias by default** |

## `model_config` options you will be asked about

| Option | Why |
|---|---|
| `extra="forbid"` | reject unknown fields: catches client typos and mass assignment |
| `from_attributes=True` | build from ORM objects (`Model.model_validate(orm_obj)`), formerly `orm_mode` |
| `frozen=True` | immutable and hashable |
| `validate_assignment=True` | re-validate on `obj.x = ...` |
| `str_strip_whitespace=True` | strip all str fields |
| `use_enum_values=True` | store `.value` instead of the enum member |

```python run
from pydantic import BaseModel, ConfigDict, ValidationError

class Row:                                  # pretend ORM object
    def __init__(self):
        self.id, self.email, self.password_hash = 7, "a@x.io", "$argon2..."

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    email: str

print(UserOut.model_validate(Row()).model_dump())
try:
    UserOut.model_validate({"id": 1, "email": "e", "role": "admin"})
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["type"])
```

## PATCH done right

The classic bug: a PATCH model with all-optional fields, then `model_dump()` writes `None` over
fields the client never sent. The fix is `exclude_unset=True`, which only includes what the client sent,
and merges it with `model_copy(update=...)`.

```python run
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    price: float
    description: str | None = None

class ItemPatch(BaseModel):
    name: str | None = None
    price: float | None = None
    description: str | None = None

DB = {1: Item(name="Lamp", price=20, description="warm light")}

@app.patch("/items/{i}", response_model=Item)
async def patch(i: int, p: ItemPatch):
    if i not in DB:
        raise HTTPException(404)
    changes = p.model_dump(exclude_unset=True)
    DB[i] = DB[i].model_copy(update=changes)
    return DB[i]

async def main():
    async with client(app) as c:
        print((await c.patch("/items/1", json={"price": 25})).json())
        print((await c.patch("/items/1", json={"description": None})).json())   # explicit null clears it

asyncio.run(main())
```

> `model_copy(update=...)` does **not** validate the update. For untrusted data, re-validate:
> `Item.model_validate({**DB[i].model_dump(), **changes})`. That also catches `{"name": null}`,
> which `ItemPatch` allows but `Item` does not.

## Exercise: safe PATCH with re-validation

Complete `apply_patch(current, patch)`. It must merge only the fields the client sent, then re-validate
as `Item`. Return the new `Item`, or the list of error types if the result is invalid.

```python exercise id=patch
from pydantic import BaseModel, ValidationError

class Item(BaseModel):
    name: str
    price: float
    description: str | None = None

class ItemPatch(BaseModel):
    name: str | None = None
    price: float | None = None
    description: str | None = None

def apply_patch(current: Item, patch: ItemPatch):
    # TODO: merge only set fields, then validate as Item
    return current

cur = Item(name="Lamp", price=20, description="warm")
print(apply_patch(cur, ItemPatch(price=30)))
print(apply_patch(cur, ItemPatch.model_validate({"description": None})))
print(apply_patch(cur, ItemPatch.model_validate({"name": None})))
```

```text expect id=patch
name='Lamp' price=30.0 description='warm'
name='Lamp' price=20.0 description=None
['string_type']
```

```python solution id=patch
from pydantic import BaseModel, ValidationError

class Item(BaseModel):
    name: str
    price: float
    description: str | None = None

class ItemPatch(BaseModel):
    name: str | None = None
    price: float | None = None
    description: str | None = None

def apply_patch(current: Item, patch: ItemPatch):
    merged = {**current.model_dump(), **patch.model_dump(exclude_unset=True)}
    try:
        return Item.model_validate(merged)
    except ValidationError as e:
        return [x["type"] for x in e.errors()]

cur = Item(name="Lamp", price=20, description="warm")
print(apply_patch(cur, ItemPatch(price=30)))
print(apply_patch(cur, ItemPatch.model_validate({"description": None})))
print(apply_patch(cur, ItemPatch.model_validate({"name": None})))
```

## Interview check

**Q: How do you implement PATCH so unsent fields are not overwritten?**
> Use an all-optional patch model, `patch.model_dump(exclude_unset=True)` to get only the fields the client sent, merge onto the stored object, and re-validate against the full model. `exclude_none` is wrong here because it cannot distinguish "not sent" from "explicitly null".

**Q: Your front-end wants camelCase but the Python team wants snake_case. How?**
> A base model with `alias_generator=to_camel` and `populate_by_name=True`. FastAPI serializes response models by alias by default, so the output is camelCase while the code stays snake_case. Inputs accept camelCase (and the Python names, if you allow it).

**Q: What is `from_attributes`?**
> It lets `model_validate` read attributes from arbitrary objects (ORM rows) instead of requiring a dict. It is the v2 name for `orm_mode`. FastAPI relies on it when a handler returns an ORM object with a response model.

**Q: `model_dump()` vs `model_dump(mode="json")` vs `jsonable_encoder`?**
> `model_dump()` returns Python objects (datetime, Decimal, UUID). `mode="json"` returns JSON-safe primitives. `jsonable_encoder` does the same for any object graph (dicts of models, dataclasses) and is what FastAPI uses for non-model returns.

**Q: Why `extra="forbid"` on input models?**
> Unknown fields become 422 errors, which catches client typos (`emial`) and attempts to set server-controlled fields. The default `ignore` silently drops them, so a client may believe it set something it did not.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
