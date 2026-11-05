---
title: Properties, classmethods and dataclasses
description: Computed and validated attributes with @property, alternate constructors, and @dataclass options (frozen, order, field, slots).
minutes: 14
objectives:
  - Validate attributes with @property setters
  - Choose between @staticmethod and @classmethod
  - Generate boilerplate with @dataclass and know its options
---

## Explain it like I'm 10

Three class helpers. A property looks like plain data but quietly runs a check or calculation when read or set. Class methods and static methods do not need a particular instance. A dataclass writes the boring setup code for classes that mostly hold data.

Think of a thermostat. You read "temperature" like a number, but behind the dial a guard refuses anything below absolute zero, and a second dial works out Fahrenheit for you. That is a property. A dataclass is a printed form: list the boxes and it comes with instructions for filling, showing and comparing.

Tiny example: 100 Celsius reads as 212 Fahrenheit; setting -300 is refused. Point.from_str("3,4") is another way to build a point. A frozen Version(1, 2) cannot change, and versions sort by major then minor.

Words to know:
- **Property**: a method used like a plain attribute.
- **Getter / setter**: runs on reading / changing it.
- **Validation**: checking a value before storing it.
- **classmethod**: receives the class; often an alternate constructor.
- **staticmethod**: a plain function kept in a class.
- **dataclass**: writes __init__, __repr__ and __eq__ from fields.
- **frozen**: unchangeable after creation.
- **default_factory**: a fresh default, like a new list, per instance.
- **__post_init__**: extra setup after the generated __init__.

## @property: attribute syntax, method behavior

Start with plain attributes. When you later need validation or a computed value, switch to a
property without changing callers. That is why Python has no getter/setter culture.

```python run
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius           # goes through the setter

    @property
    def celsius(self):
        return self._c

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("below absolute zero")
        self._c = value

    @property
    def fahrenheit(self):                # read-only computed
        return self._c * 9 / 5 + 32

t = Temperature(100)
print(t.celsius, t.fahrenheit)
t.celsius = 0
print(t.fahrenheit)
for bad in (lambda: setattr(t, "celsius", -300), lambda: setattr(t, "fahrenheit", 1)):
    try:
        bad()
    except (ValueError, AttributeError) as e:
        print(type(e).__name__)
```

## staticmethod vs classmethod

* `@classmethod` receives the class (`cls`): use for **alternate constructors** that respect subclasses.
* `@staticmethod` receives nothing: a plain function namespaced in the class.

```python run
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    @classmethod
    def from_str(cls, s):
        x, y = map(int, s.split(","))
        return cls(x, y)
    @staticmethod
    def dist(a, b):
        return abs(a.x - b.x) + abs(a.y - b.y)

class Point3(Point):
    pass

p = Point3.from_str("3,4")
print(type(p).__name__, p.x, p.y, Point.dist(p, Point(0, 0)))
```

## @dataclass

`@dataclass` generates `__init__`, `__repr__` and `__eq__` from annotated fields.

```python run
from dataclasses import dataclass, field, asdict, replace

@dataclass(order=True, frozen=True)
class Version:
    major: int
    minor: int = 0
    tags: tuple = ()

vs = [Version(1, 2), Version(1), Version(0, 9)]
print(sorted(vs))                       # order=True compares fields as tuples
print(Version(1) == Version(1, 0), hash(Version(1)) == hash(Version(1, 0)))
try:
    vs[0].major = 5
except Exception as e:
    print(type(e).__name__)              # FrozenInstanceError
print(replace(vs[0], minor=3), asdict(vs[1]))

@dataclass
class Cart:
    items: list = field(default_factory=list)   # never items: list = []
    total: float = field(init=False, default=0.0)
    def __post_init__(self):
        self.total = sum(self.items)

print(Cart([1.5, 2.5]), Cart().items is Cart().items)
```

| Option | Effect |
|---|---|
| `frozen=True` | Assignment raises; also generates `__hash__` |
| `order=True` | `<`, `<=`, ... comparing fields in order |
| `slots=True` (3.10+) | Generates `__slots__`: less memory, no new attributes |
| `kw_only=True` (3.10+) | Fields must be passed by keyword |
| `field(default_factory=...)` | Fresh mutable default per instance |

> A mutable default like `items: list = []` raises `ValueError` at class creation: dataclasses
> guard against the shared-mutable-default bug for you.

## Exercise 1: validated property

Make `Account.balance` a property whose setter raises `ValueError("negative")` for values below
zero. `deposit`/`withdraw` should go through it.

```python exercise id=account
class Account:
    def __init__(self, balance=0):
        self.balance = balance
    # TODO: balance property
    def deposit(self, amt):
        self.balance += amt
    def withdraw(self, amt):
        self.balance -= amt

a = Account(10)
a.deposit(5)
print(a.balance)
try:
    a.withdraw(100)
except ValueError as e:
    print(e, a.balance)
```

```text expect id=account
15
negative 15
```

```python solution id=account
class Account:
    def __init__(self, balance=0):
        self.balance = balance
    @property
    def balance(self):
        return self._balance
    @balance.setter
    def balance(self, value):
        if value < 0:
            raise ValueError("negative")
        self._balance = value
    def deposit(self, amt):
        self.balance += amt
    def withdraw(self, amt):
        self.balance -= amt

a = Account(10)
a.deposit(5)
print(a.balance)
try:
    a.withdraw(100)
except ValueError as e:
    print(e, a.balance)
```

## Exercise 2: sortable dataclass

Define a dataclass `Employee(name, salary)` so that sorting orders by salary descending then name
ascending, using `sorted` with a key (keep the dataclass default `order=False`).

```python exercise id=employee
from dataclasses import dataclass

# TODO: define Employee

staff = [Employee("cy", 100), Employee("al", 120), Employee("bo", 100)]
for e in sorted(staff):   # TODO: add a key
    print(e)
```

```text expect id=employee
Employee(name='al', salary=120)
Employee(name='bo', salary=100)
Employee(name='cy', salary=100)
```

```python solution id=employee
from dataclasses import dataclass

@dataclass
class Employee:
    name: str
    salary: int

staff = [Employee("cy", 100), Employee("al", 120), Employee("bo", 100)]
for e in sorted(staff, key=lambda e: (-e.salary, e.name)):
    print(e)
```

## Interview check

- **Why prefer properties over get_x/set_x methods?**
  > You can start with public attributes and add validation later without breaking the API; callers keep using `obj.x`.
- **classmethod vs staticmethod?**
  > classmethod gets `cls`, so alternate constructors return the right subclass; staticmethod gets neither `self` nor `cls`.
- **What does `frozen=True` give you, and is it truly immutable?**
  > Assignment raises `FrozenInstanceError` and a `__hash__` is generated. It is shallow: a list field can still be mutated, and `object.__setattr__` bypasses it.
- **Why `field(default_factory=list)`?**
  > Defaults are evaluated once; a shared list would leak state between instances. The factory creates a new one per instance.
- **dataclass vs namedtuple?**
  > namedtuple is an immutable tuple (indexable, unpackable, lightweight); dataclass is a regular class with optional mutability, defaults, methods, `__post_init__` and slots.
