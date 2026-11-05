---
title: Models, fields and constraints
description: Pydantic v2 BaseModel, Field constraints, defaults and default_factory, lax vs strict mode, reusable Annotated types and the v1 to v2 changes.
minutes: 15
objectives:
  - Define models with constrained fields and safe defaults
  - Explain lax vs strict coercion and when to use strict
  - Build reusable constrained types with Annotated
---

## Explain it like I'm 10

Pydantic is a library that checks data against a description you write as a Python class. If the data fits, you get a tidy object. If not, you get clear error messages.

Think of a cookie cutter. Dough that fits the shape becomes a perfect cookie. Dough that does not fit gets sent back. Field rules are the edges of the cutter: "at least 1", "no longer than 50 letters".

Tiny example: class Pet(BaseModel) with name: str and age: int = Field(ge=0). Pet(name="Rex", age="3") works because "3" is converted to 3 in lax mode. In strict mode, "3" is refused. age=-1 fails the ge=0 rule. default_factory=list gives each pet a fresh empty list.

**Words to know**
- **BaseModel**: the class you inherit from to define a Pydantic model.
- **Field**: adds rules or defaults to one attribute.
- **Constraint**: a rule like ge (greater or equal) or max_length.
- **default_factory**: a function that creates a fresh default value.
- **Lax mode**: converts compatible values, like "3" to 3.
- **Strict mode**: accepts only the exact type.
- **v1 vs v2**: the older and newer Pydantic versions, with renamed methods.

## The core idea

A Pydantic model **parses** input into a typed object. It does not merely check types. In the default
**lax mode** it coerces where unambiguous: `"42"` becomes `42`, and `"true"` becomes `True`. Since v2 the
validation core is written in Rust (`pydantic-core`), typically 5 to 50 times faster than v1.

```python run
from pydantic import BaseModel, Field, ValidationError

class Product(BaseModel):
    sku: str = Field(pattern=r"^[A-Z]{3}-\d{3}$")
    name: str = Field(min_length=1, max_length=40)
    price: float = Field(gt=0)
    qty: int = Field(default=0, ge=0)
    tags: list[str] = Field(default_factory=list)

p = Product(sku="LMP-001", name="Lamp", price="19.99", qty="3")
print(p.model_dump())

try:
    Product(sku="bad", name="", price=-1, qty=1.5)
except ValidationError as e:
    print(e.error_count())
    for err in e.errors():
        print(err["loc"], err["type"])
```

Note that `qty=1.5` fails (`int_from_float`). Lax mode will not silently truncate a float with a
fractional part, though `2.0` would be accepted.

## Strict mode

Strict mode refuses coercion. You can turn it on per field (`Field(strict=True)` or the `StrictInt`
type), per model (`model_config = ConfigDict(strict=True)`) or per call
(`Model.model_validate(data, strict=True)`).

```python run
from pydantic import BaseModel, ConfigDict, Field, ValidationError

class Lax(BaseModel):
    n: int
    flag: bool

class Strict(BaseModel):
    model_config = ConfigDict(strict=True)
    n: int
    flag: bool

print(Lax(n="5", flag="yes").model_dump())
try:
    Strict(n="5", flag="yes")
except ValidationError as e:
    print([(x["loc"], x["type"]) for x in e.errors()])

# JSON input in strict mode still accepts JSON-native forms, e.g. ISO strings for datetimes
print(Strict.model_validate_json('{"n": 5, "flag": true}').model_dump())
```

**When to use strict:** money and identifiers where `"1e3"` becoming `1000` would be a bug, and internal
service-to-service contracts. For public HTTP query parameters, lax is what you want, because everything
arrives as a string.

## Reusable constrained types

```python run
from typing import Annotated
from pydantic import BaseModel, Field, StringConstraints, TypeAdapter, ValidationError

Username = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=3, max_length=20)]
Cents = Annotated[int, Field(ge=0, le=10_000_00)]

class Signup(BaseModel):
    username: Username
    credit: Cents = 0

print(Signup(username="  AdaL ").model_dump())

# TypeAdapter validates any type, not just models
ints = TypeAdapter(list[Cents])
print(ints.validate_python(["5", 10]))
try:
    ints.validate_python([1, -2])
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["type"])
```

## v1 to v2 cheat sheet

| v1 | v2 |
|---|---|
| `.dict()`, `.json()` | `.model_dump()`, `.model_dump_json()` |
| `parse_obj`, `parse_raw` | `model_validate`, `model_validate_json` |
| `class Config: orm_mode = True` | `model_config = ConfigDict(from_attributes=True)` |
| `@validator`, `@root_validator` | `@field_validator`, `@model_validator` |
| `Optional[X]` meant "not required" | `Optional[X]` without a default is **required** (it may be None) |
| `const=True`, `regex=` | `Literal[...]`, `pattern=` |
| `__fields__` | `model_fields` (class attribute) |
| `BaseSettings` in pydantic | separate `pydantic-settings` package |

> FastAPI 0.100 added Pydantic v2 support. FastAPI 0.126 (late 2025) requires Pydantic 2.7 or later,
> and the temporary compatibility layer that still accepted `pydantic.v1` models was removed in 0.128.
> On a legacy codebase, check both versions before planning a migration.

## Exercise: an address model

Create `Address` with:
* `street`: 1 to 100 characters
* `zip`: exactly 5 digits (pattern `^\d{5}$`)
* `country`: a 2-letter code that is upper-cased automatically (use `StringConstraints(to_upper=True, min_length=2, max_length=2)`)
* `unit`: `int | None`, default None, and at least 1 when given

Print the dump of a valid address and the `(loc, type)` pairs of the invalid one.

```python exercise id=address
from typing import Annotated
from pydantic import BaseModel, Field, StringConstraints, ValidationError

class Address(BaseModel):
    street: str
    zip: str
    country: str
    unit: int | None = None
    # TODO: add the constraints

print(Address(street="1 Main St", zip="12345", country="us", unit="2").model_dump())
try:
    Address(street="", zip="1234", country="USA", unit=0)
except ValidationError as e:
    print([(x["loc"], x["type"]) for x in e.errors()])
```

```text expect id=address
{'street': '1 Main St', 'zip': '12345', 'country': 'US', 'unit': 2}
[(('street',), 'string_too_short'), (('zip',), 'string_pattern_mismatch'), (('country',), 'string_too_long'), (('unit',), 'greater_than_equal')]
```

```python solution id=address
from typing import Annotated
from pydantic import BaseModel, Field, StringConstraints, ValidationError

Country = Annotated[str, StringConstraints(to_upper=True, min_length=2, max_length=2)]

class Address(BaseModel):
    street: str = Field(min_length=1, max_length=100)
    zip: str = Field(pattern=r"^\d{5}$")
    country: Country
    unit: int | None = Field(default=None, ge=1)

print(Address(street="1 Main St", zip="12345", country="us", unit="2").model_dump())
try:
    Address(street="", zip="1234", country="USA", unit=0)
except ValidationError as e:
    print([(x["loc"], x["type"]) for x in e.errors()])
```

## Interview check

**Q: Is Pydantic a type checker?**
> No. It is a parsing and validation library. In lax mode it coerces compatible input (`"5"` to `5`) and returns an instance of the declared types. It does not stop you assigning wrong types later unless you enable `validate_assignment`. Static checking is mypy's or pyright's job.

**Q: What changed in Pydantic v2 that matters for performance?**
> The validation and serialization core was rewritten in Rust (`pydantic-core`), and schemas are compiled once per model. Validation is several times faster, and `model_validate_json` parses JSON directly in Rust without going through `json.loads`.

**Q: In v2, is `x: Optional[int]` required?**
> Yes. Without a default, `Optional[int]` (or `int | None`) means "required, but None is allowed". Write `x: int | None = None` for an optional field. This is a common migration bug.

**Q: When would you use strict mode?**
> For contracts where coercion hides bugs, such as amounts, identifiers or booleans from internal services. You can enable it per field, per model or per validation call. For public query strings, lax is needed because everything is a string.

**Q: What is `TypeAdapter` for?**
> Validating and serializing types that are not models, such as `list[Item]`, `dict[str, int]`, unions or `Annotated` types, with the same engine and JSON schema generation. Build it once at module level, because constructing one compiles a schema.
