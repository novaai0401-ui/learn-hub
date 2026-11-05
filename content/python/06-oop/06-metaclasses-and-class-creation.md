---
title: Metaclasses, __init_subclass__ and class creation
description: How a class statement runs, 3-argument type(), __init_subclass__ for registries, metaclasses (__new__, __call__) for singletons, __class_getitem__, and when not to use any of them.
minutes: 18
objectives:
  - Describe the steps of class creation and build a class with type(name, bases, ns)
  - Build a plugin registry with __init_subclass__
  - Know what a metaclass can do that __init_subclass__ cannot, and the simpler alternatives
---

## Explain it like I'm 10

Classes are objects too, and something has to build them. This lesson shows the steps Python takes for a class statement and the hooks to step in: one for "every time someone subclasses me", and metaclasses, the blueprints for classes.

Think of a toy factory. Toys are instances, the mould is the class, and a metaclass is the machine that makes moulds. Usually you only need a sign on the mould: "whenever someone copies this mould, write its name in the catalogue" (__init_subclass__). Only rarely do you rebuild the mould-making machine.

Tiny example: Csv and Json inherit from Plugin and land in a catalogue automatically, so you can look up "json-v2" and run it. A Singleton metaclass makes Config() always return the same object. type("Rect", ...) builds a class by hand, just as a class statement would.

Words to know:
- **Metaclass**: the class of a class; type is the default.
- **type(name, bases, namespace)**: builds a class directly.
- **Namespace**: the names defined in a class body.
- **__init_subclass__**: a base-class hook run for each new subclass.
- **Registry**: a catalogue of classes by name.
- **Metaclass __new__ / __call__**: shape the class / control instance creation.
- **Singleton**: a class with only one instance.
- **__class_getitem__**: makes list[int] work.
- **Class decorator**: changes one class after it is made.

## A class statement is a function call

`class Foo(Base): body` roughly does:

1. Pick the metaclass (`type` unless a base or `metaclass=` says otherwise).
2. `ns = metaclass.__prepare__(name, bases)` (a dict).
3. Execute the class body inside `ns`.
4. `cls = metaclass(name, bases, ns)`: calls `metaclass.__new__` then `__init__`. During this,
   `__set_name__` runs on descriptors and `Base.__init_subclass__` runs.

So classes are instances of their metaclass, and `type` is the default metaclass.

```python run
def area(self):
    return self.w * self.h

Rect = type("Rect", (object,), {"w": 2, "h": 3, "area": area})
r = Rect()
print(Rect.__name__, r.area(), type(Rect).__name__, type(type).__name__)
print(isinstance(Rect, type), isinstance(r, Rect))
```

## __init_subclass__: the 90% tool

`__init_subclass__` (3.6+) is a classmethod hook on a base class, called whenever it is
subclassed. It covers registries and subclass validation without a metaclass. Extra keyword
arguments from the class line are passed to it.

```python run
class Plugin:
    registry = {}
    def __init_subclass__(cls, /, name=None, **kwargs):
        super().__init_subclass__(**kwargs)
        if not hasattr(cls, "run"):
            raise TypeError(f"{cls.__name__} must define run()")
        Plugin.registry[name or cls.__name__.lower()] = cls

class Csv(Plugin):
    def run(self): return "csv"

class Json(Plugin, name="json-v2"):
    def run(self): return "json"

print(sorted(Plugin.registry))
print(Plugin.registry["json-v2"]().run())
try:
    class Broken(Plugin):
        pass
except TypeError as e:
    print(e)
```

## Metaclasses

A metaclass is a subclass of `type`. Override:

* `__new__(mcls, name, bases, ns)` to inspect or rewrite the namespace before the class exists.
* `__call__(cls, *args)` to control **instance creation** (singletons, caching, instance counting).
* `__prepare__` to supply a custom namespace mapping.

```python run
class Singleton(type):
    _instances = {}
    def __call__(cls, *args, **kwargs):
        if cls not in cls._instances:
            cls._instances[cls] = super().__call__(*args, **kwargs)
        return cls._instances[cls]

class Config(metaclass=Singleton):
    def __init__(self):
        print("init runs once")
        self.debug = False

a, b = Config(), Config()
a.debug = True
print(a is b, b.debug, type(Config).__name__)
```

Metaclass conflicts: a class whose bases have unrelated metaclasses raises `TypeError`
(e.g. mixing an ABC with a Django model needs a combined metaclass). That is one reason to
prefer `__init_subclass__` or decorators.

## __class_getitem__

`Cls[int]` on a class (not an instance) calls `Cls.__class_getitem__(int)`. That is how
`list[int]` works since 3.9 and how generic classes return a parameterized alias.

```python run
class Vector:
    def __class_getitem__(cls, item):
        return f"{cls.__name__} of {item.__name__}"

print(Vector[int], list[int], type(list[int]).__name__)
```

## Which tool?

| Need | Prefer |
|---|---|
| Modify one class | Class decorator |
| React to every subclass (registry, validation) | `__init_subclass__` |
| Per-attribute behavior | Descriptor with `__set_name__` |
| Control instantiation, custom namespace, change `isinstance` | Metaclass |
| Singleton | A module-level instance (modules are already singletons) |

## Exercise 1: registry via __init_subclass__

Make every subclass of `Shape` register itself in `Shape.kinds` under its `kind` class keyword,
then build shapes by name.

```python exercise id=shapes
class Shape:
    kinds = {}
    # TODO: __init_subclass__(cls, kind, **kw)

class Square(Shape, kind="square"):
    def __init__(self, s): self.s = s
    def area(self): return self.s ** 2

class Circle(Shape, kind="circle"):
    def __init__(self, r): self.r = r
    def area(self): return round(3.14159 * self.r ** 2, 2)

def make(kind, *args):
    return Shape.kinds[kind](*args)

print(sorted(Shape.kinds))
print(make("square", 3).area(), make("circle", 1).area())
```

```text expect id=shapes
['circle', 'square']
9 3.14
```

```python solution id=shapes
class Shape:
    kinds = {}
    def __init_subclass__(cls, kind, **kw):
        super().__init_subclass__(**kw)
        Shape.kinds[kind] = cls

class Square(Shape, kind="square"):
    def __init__(self, s): self.s = s
    def area(self): return self.s ** 2

class Circle(Shape, kind="circle"):
    def __init__(self, r): self.r = r
    def area(self): return round(3.14159 * self.r ** 2, 2)

def make(kind, *args):
    return Shape.kinds[kind](*args)

print(sorted(Shape.kinds))
print(make("square", 3).area(), make("circle", 1).area())
```

## Exercise 2: the same registry as a metaclass

Write `RegistryMeta.__new__` so every class created with it (except the base, which has no
`kind` in its namespace) is stored in `RegistryMeta.registry`. Also make it uppercase all
`kind` values.

```python exercise id=regmeta
class RegistryMeta(type):
    registry = {}
    # TODO: __new__(mcls, name, bases, ns)

class Handler(metaclass=RegistryMeta):
    pass

class Get(Handler):
    kind = "get"

class Post(Handler):
    kind = "post"

print(sorted(RegistryMeta.registry), Get.kind)
print(type(Post).__name__, RegistryMeta.registry["POST"] is Post)
```

```text expect id=regmeta
['GET', 'POST'] GET
RegistryMeta True
```

```python solution id=regmeta
class RegistryMeta(type):
    registry = {}
    def __new__(mcls, name, bases, ns):
        if "kind" in ns:
            ns["kind"] = ns["kind"].upper()
        cls = super().__new__(mcls, name, bases, ns)
        if "kind" in ns:
            mcls.registry[ns["kind"]] = cls
        return cls

class Handler(metaclass=RegistryMeta):
    pass

class Get(Handler):
    kind = "get"

class Post(Handler):
    kind = "post"

print(sorted(RegistryMeta.registry), Get.kind)
print(type(Post).__name__, RegistryMeta.registry["POST"] is Post)
```

## Exercise 3: a thread-safe singleton decorator

Write a `@singleton` class decorator. The first call builds the instance and later calls return
it, ignoring their arguments. Guard creation with a `threading.Lock` using double-checked
locking. Without the lock, two threads could both see `None` and build two instances. The check
runs single-threaded, so it tests the caching. The lock is there for the code review.

```python exercise id=singleton
import functools, threading

def singleton(cls):
    # TODO: cache one instance; guard creation with a threading.Lock
    # (double-checked locking) so two threads cannot both build it
    return cls

@singleton
class Settings:
    def __init__(self, env):
        print("building", env)
        self.env = env

a = Settings("prod")
b = Settings("test")
print(a is b, b.env, Settings.__name__)
```

```text expect id=singleton
building prod
True prod Settings
```

```python solution id=singleton
import functools, threading

def singleton(cls):
    instance = None
    lock = threading.Lock()
    @functools.wraps(cls)
    def get(*args, **kwargs):
        nonlocal instance
        if instance is None:
            with lock:
                if instance is None:
                    instance = cls(*args, **kwargs)
        return instance
    return get

@singleton
class Settings:
    def __init__(self, env):
        print("building", env)
        self.env = env

a = Settings("prod")
b = Settings("test")
print(a is b, b.env, Settings.__name__)
```

## Interview check

- **What is a metaclass?**
  > The class of a class. `type` is the default; a custom metaclass subclasses `type` and customizes class creation (`__new__`/`__init__`/`__prepare__`) or instance creation (`__call__`).
- **When would you use `__init_subclass__` instead?**
  > Almost always for registries and subclass validation: it is simpler, composes with other bases, and avoids metaclass conflicts. Reach for a metaclass only to control instantiation, the class namespace, or `isinstance`/`issubclass` behavior.
- **How do you make a singleton in Python?**
  > Idiomatically, a module-level instance (modules are imported once and cached in `sys.modules`). Alternatives: a metaclass overriding `__call__`, a decorator caching the instance, or overriding `__new__` (but `__init__` still reruns each call).
- **What does `type(name, bases, ns)` do?**
  > Creates a class dynamically; it is exactly what a class statement does after executing the body into `ns`.
- **Real metaclass examples?**
  > `abc.ABCMeta` (abstract method checks and `register`), `enum.EnumMeta`, Django and SQLAlchemy declarative models collecting field descriptors.
