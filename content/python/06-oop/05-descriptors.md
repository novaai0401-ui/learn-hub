---
title: "Descriptors: how properties and methods really work"
description: The descriptor protocol (__get__, __set__, __delete__, __set_name__), data vs non-data descriptors, attribute lookup order, and how property, methods, classmethod and staticmethod are built on it.
minutes: 18
objectives:
  - Implement __get__, __set__ and __set_name__
  - Explain data vs non-data descriptors and the attribute lookup order
  - Re-implement property and explain how functions become bound methods
---

## Explain it like I'm 10

A descriptor is the hidden machinery behind properties and methods: an object stored on a class that steps in whenever someone reads, sets or deletes a certain attribute on an instance.

Think of a receptionist in front of a special locker. Ask for "qty" on an order and the receptionist fetches it, checking the rules first, like "must be more than zero". One receptionist serves every order, so each order's value must go in that order's own locker, not the receptionist's pocket.

Tiny example: an Order with qty 3 and price 10 gives 30; setting qty to 0 is refused. Writing g.hello makes the function hand back a "bound method" with g filled in as self, so calling it with "ana" gives "hi ana". Lookup order: a receptionist that handles setting wins first, then the instance's own storage, then a read-only receptionist or plain class value.

Words to know:
- **Descriptor**: a class-level object controlling an attribute.
- **__get__ / __set__ / __delete__**: run on read / set / delete.
- **__set_name__**: tells it its attribute name at class creation.
- **Data descriptor**: has __set__ or __delete__; beats instance storage.
- **Non-data descriptor**: only __get__; instance storage can hide it.
- **Instance __dict__**: an object's own attribute storage.
- **Bound method**: a function with its object attached as self.
- **cached_property**: computes once, stores on the instance.

## The protocol

A **descriptor** is any object that defines `__get__`, `__set__` or `__delete__` and is stored as
a **class attribute**. When you access `obj.attr`, Python finds `attr` on the class and, if it is a
descriptor, calls its methods instead of returning it.

| Method | Called on |
|---|---|
| `__get__(self, obj, objtype)` | `obj.attr` (`obj` is `None` for `Class.attr`) |
| `__set__(self, obj, value)` | `obj.attr = value` |
| `__delete__(self, obj)` | `del obj.attr` |
| `__set_name__(self, owner, name)` | Once, at class creation; tells the descriptor its attribute name (3.6+) |

```python run
class Positive:
    def __set_name__(self, owner, name):
        self.public = name
        self.private = "_" + name

    def __get__(self, obj, objtype=None):
        if obj is None:
            return self                      # accessed on the class
        return getattr(obj, self.private)

    def __set__(self, obj, value):
        if value <= 0:
            raise ValueError(f"{self.public} must be > 0, got {value}")
        setattr(obj, self.private, value)

class Order:
    qty = Positive()
    price = Positive()
    def __init__(self, qty, price):
        self.qty = qty                       # calls Positive.__set__
        self.price = price

o = Order(3, 10)
print(o.qty * o.price, vars(o))
try:
    o.qty = 0
except ValueError as e:
    print(e)
print(type(Order.qty).__name__)
```

One descriptor instance is shared by all instances of the class, so per-instance values must
live on the instance (here in `_qty`), never on `self` of the descriptor.

## Data vs non-data descriptors and lookup order

* **Data descriptor**: defines `__set__` or `__delete__` (e.g. `property`).
* **Non-data descriptor**: only `__get__` (e.g. plain functions, `classmethod`, `staticmethod`).

`object.__getattribute__` resolves `obj.x` in this order:

1. A **data descriptor** found on `type(obj)` (via the MRO) wins.
2. Otherwise the instance `__dict__`.
3. Otherwise a **non-data descriptor** or plain class attribute.
4. Otherwise `__getattr__`, if defined, else `AttributeError`.

```python run
class NonData:
    def __get__(self, obj, objtype=None):
        return "from non-data descriptor"

class Data:
    def __get__(self, obj, objtype=None):
        return "from data descriptor"
    def __set__(self, obj, value):
        print("Data.__set__ intercepted", value)

class C:
    nd = NonData()
    d = Data()

c = C()
c.__dict__["nd"] = "from instance dict"
c.__dict__["d"] = "from instance dict"
print(c.nd)     # instance dict shadows non-data
print(c.d)      # data descriptor beats instance dict
c.d = 1
```

This is why caching a computed value in the instance dict works for a non-data descriptor
(`functools.cached_property` relies on it), but a `property` can never be shadowed.

## Functions are descriptors: bound methods

A function defined in a class is a non-data descriptor. `obj.method` calls
`function.__get__(obj, type(obj))`, which returns a **bound method** with `obj` pre-filled as `self`.

```python run
class Greeter:
    def hello(self, name):
        return f"hi {name}"

g = Greeter()
f = Greeter.__dict__["hello"]
print(type(f).__name__)
bound = f.__get__(g, Greeter)
print(type(bound).__name__, bound.__self__ is g, bound("ana"))
print(Greeter.hello is f)            # class access returns the plain function
print(g.hello == g.hello, g.hello is g.hello)   # equal, but a new object each time
```

`classmethod.__get__` binds the class instead of the instance; `staticmethod.__get__` returns
the function unchanged.

## Exercise 1: a typed field descriptor

Write `Typed(kind)`, a data descriptor that uses `__set_name__` to learn its name and raises
`TypeError("<name> must be <kind name>")` on a wrong type.

```python exercise id=typed
class Typed:
    def __init__(self, kind):
        self.kind = kind
    # TODO: __set_name__, __get__, __set__

class User:
    name = Typed(str)
    age = Typed(int)
    def __init__(self, name, age):
        self.name, self.age = name, age

u = User("ana", 30)
print(u.name, u.age)
try:
    u.age = "thirty"
except TypeError as e:
    print(e)
```

```text expect id=typed
ana 30
age must be int
```

```python solution id=typed
class Typed:
    def __init__(self, kind):
        self.kind = kind
    def __set_name__(self, owner, name):
        self.name = name
    def __get__(self, obj, objtype=None):
        if obj is None:
            return self
        return obj.__dict__[self.name]
    def __set__(self, obj, value):
        if not isinstance(value, self.kind):
            raise TypeError(f"{self.name} must be {self.kind.__name__}")
        obj.__dict__[self.name] = value

class User:
    name = Typed(str)
    age = Typed(int)
    def __init__(self, name, age):
        self.name, self.age = name, age

u = User("ana", 30)
print(u.name, u.age)
try:
    u.age = "thirty"
except TypeError as e:
    print(e)
```

Storing in `obj.__dict__` under the same name is safe here because a data descriptor always
wins over the instance dict.

## Exercise 2: re-implement property

Write `MyProperty` supporting a getter, a `.setter(fn)` decorator and read-only behavior
(`AttributeError("read-only")` when no setter).

```python exercise id=myprop
class MyProperty:
    def __init__(self, fget, fset=None):
        self.fget, self.fset = fget, fset
    # TODO: __get__, __set__, setter

class Box:
    def __init__(self, w):
        self._w = w
    @MyProperty
    def width(self):
        return self._w
    @width.setter
    def width(self, v):
        self._w = max(0, v)
    @MyProperty
    def area(self):
        return self._w * self._w

b = Box(3)
b.width = -5
print(b.width, b.area)
b.width = 4
print(b.area)
try:
    b.area = 1
except AttributeError as e:
    print(e)
```

```text expect id=myprop
0 0
16
read-only
```

```python solution id=myprop
class MyProperty:
    def __init__(self, fget, fset=None):
        self.fget, self.fset = fget, fset
    def __get__(self, obj, objtype=None):
        if obj is None:
            return self
        return self.fget(obj)
    def __set__(self, obj, value):
        if self.fset is None:
            raise AttributeError("read-only")
        self.fset(obj, value)
    def setter(self, fset):
        return type(self)(self.fget, fset)

class Box:
    def __init__(self, w):
        self._w = w
    @MyProperty
    def width(self):
        return self._w
    @width.setter
    def width(self, v):
        self._w = max(0, v)
    @MyProperty
    def area(self):
        return self._w * self._w

b = Box(3)
b.width = -5
print(b.width, b.area)
b.width = 4
print(b.area)
try:
    b.area = 1
except AttributeError as e:
    print(e)
```

Note `setter` returns a **new** descriptor; that is why the setter function must reuse the same
name (`width`), so the class attribute is replaced by the complete property.

## Interview check

- **What is a descriptor?**
  > An object stored as a class attribute that defines `__get__`, `__set__` or `__delete__`; attribute access on instances is routed through those methods. property, methods, classmethod, staticmethod, `__slots__` members and ORM fields are all descriptors.
- **Data vs non-data descriptor, and why does it matter?**
  > Data descriptors define `__set__`/`__delete__` and take precedence over the instance `__dict__`; non-data descriptors (only `__get__`) are shadowed by it. That is why you cannot override a property per instance but `cached_property` can store its result in the instance dict.
- **How does `obj.method()` get `self`?**
  > Functions are non-data descriptors; `function.__get__(obj, cls)` returns a bound method object holding `__self__` and `__func__`, which prepends `obj` when called.
- **What does `__set_name__` solve?**
  > Before 3.6 a descriptor did not know the attribute name it was assigned to, so you repeated it (`name = Field("name")`) or needed a metaclass. `__set_name__(owner, name)` is called at class creation.
- **Where should a descriptor store per-instance data?**
  > On the instance (its `__dict__` or a private attribute), or in a `WeakKeyDictionary`. Storing on the descriptor itself shares one value across all instances.
