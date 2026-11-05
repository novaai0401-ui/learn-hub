---
title: Inheritance, super() and the MRO
description: Overriding, cooperative super(), multiple inheritance, C3 linearization and mixins.
minutes: 13
objectives:
  - Override methods and call the parent with super()
  - Read a class's MRO and predict method resolution
  - Use mixins and cooperative multiple inheritance safely
---

## Explain it like I'm 10

Inheritance lets a new class start from an existing one and then change or add things: a Dog keeps everything an Animal does and adds a bark. With several parents, Python follows a fixed line-up to choose whose method runs.

Think of inheriting Grandma's recipe book, crossing some recipes out and writing your own versions. To build on hers, you say "do what the next book in line says, then add my twist" (super). With two parents' books, Python lines them all up in one queue, children before parents, and always passes along that queue.

Tiny example: Animal says "Rex makes a sound"; Dog adds " (woof)". For C(A, B), where A and B both come from Base, the line-up is C, A, B, Base, so A's "next in line" is B.

Where the picture stops working: super does not mean "my parent". It means "the next class in this object's line-up", which can be a sibling.

Words to know:
- **Inheritance**: building a class on another.
- **Subclass / base class**: child / parent.
- **Override**: replace a parent's method.
- **super()**: call the next class's version.
- **MRO**: the line-up Python searches.
- **C3 linearization**: the rule that builds it.
- **Mixin**: a small class adding one ability.
- **Composition**: holding an object instead of inheriting.

## Overriding and super()

```python run
class Animal:
    def __init__(self, name):
        self.name = name
    def speak(self):
        return f"{self.name} makes a sound"

class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)          # don't forget, or self.name never exists
        self.breed = breed
    def speak(self):
        return super().speak() + " (woof)"

d = Dog("Rex", "lab")
print(d.speak())
print(isinstance(d, Animal), issubclass(Dog, Animal), type(d) is Animal)
```

## The MRO (method resolution order)

With multiple inheritance Python linearizes the class graph with the **C3 algorithm**:
children before parents, and left-to-right order of bases preserved. `super()` means "next
class in the MRO of `type(self)`", **not** "my parent".

```python run
class Base:
    def hello(self):
        return ["Base"]
class A(Base):
    def hello(self):
        return ["A"] + super().hello()
class B(Base):
    def hello(self):
        return ["B"] + super().hello()
class C(A, B):
    def hello(self):
        return ["C"] + super().hello()

print([k.__name__ for k in C.__mro__])
print(C().hello())     # A's super() goes to B, not Base!
```

That diamond shows why `super()` is **cooperative**: each class calls `super()` once and every
class in the chain runs exactly once. If `A` had called `Base.hello(self)` directly, `B` would
be skipped.

```python run
class X: pass
class Y: pass
try:
    class Child(X, Y): pass
    class Broken(X, Child): pass  # X listed before its own subclass Child: impossible
except TypeError as e:
    print("TypeError:", str(e).split("\n")[0])
```

## Mixins

A mixin is a small class that adds one behavior and expects to be combined. Put mixins **left**
of the main base so their methods win.

```python run
import json

class JsonMixin:
    def to_json(self):
        return json.dumps(vars(self), sort_keys=True)

class ReprMixin:
    def __repr__(self):
        args = ", ".join(f"{k}={v!r}" for k, v in vars(self).items())
        return f"{type(self).__name__}({args})"

class User(JsonMixin, ReprMixin):
    def __init__(self, name, age):
        self.name, self.age = name, age

u = User("ann", 30)
print(u, u.to_json())
```

## Composition over inheritance

Inheritance is an "is-a" relationship and couples you to the parent's internals. When you only
need some behavior, hold an object instead ("has-a").

## Exercise 1: predict the MRO

Define classes so that `D.__mro__` names are `['D', 'B', 'C', 'A', 'object']` and calling
`D().who()` prints the cooperative chain `D B C A`.

```python exercise id=mro
class A:
    def who(self):
        return ["A"]
# TODO: B, C, D

print([k.__name__ for k in D.__mro__])
print(" ".join(D().who()))
```

```text expect id=mro
['D', 'B', 'C', 'A', 'object']
D B C A
```

```python solution id=mro
class A:
    def who(self):
        return ["A"]
class B(A):
    def who(self):
        return ["B"] + super().who()
class C(A):
    def who(self):
        return ["C"] + super().who()
class D(B, C):
    def who(self):
        return ["D"] + super().who()

print([k.__name__ for k in D.__mro__])
print(" ".join(D().who()))
```

## Exercise 2: cooperative __init__ with kwargs

Each class should take its own keyword and forward the rest with `super().__init__(**kw)` so
`Widget(name="w", color="red", size=3)` sets all three.

```python exercise id=coop
class Base:
    def __init__(self, **kw):
        super().__init__(**kw)
class Named(Base):
    def __init__(self, name, **kw):
        self.name = name
        # TODO
class Colored(Base):
    def __init__(self, color, **kw):
        self.color = color
        # TODO
class Widget(Named, Colored):
    def __init__(self, size, **kw):
        self.size = size
        # TODO

w = Widget(name="w", color="red", size=3)
print(w.name, w.color, w.size)
```

```text expect id=coop
w red 3
```

```python solution id=coop
class Base:
    def __init__(self, **kw):
        super().__init__(**kw)
class Named(Base):
    def __init__(self, name, **kw):
        self.name = name
        super().__init__(**kw)
class Colored(Base):
    def __init__(self, color, **kw):
        self.color = color
        super().__init__(**kw)
class Widget(Named, Colored):
    def __init__(self, size, **kw):
        self.size = size
        super().__init__(**kw)

w = Widget(name="w", color="red", size=3)
print(w.name, w.color, w.size)
```

## Interview check

- **What does `super()` actually return?**
  > A proxy that looks up the next class after the current one in `type(self).__mro__`. In a diamond that may be a sibling, not the parent.
- **What is C3 linearization?**
  > The algorithm computing the MRO: a class precedes its bases, base order is preserved, and it fails with `TypeError` when no consistent order exists.
- **Why call `super().__init__` rather than `Parent.__init__(self)`?**
  > Hard-coding the parent breaks cooperative multiple inheritance: some classes get skipped or run twice.
- **When choose composition over inheritance?**
  > When the relationship is "has-a" or you only need part of a class's behavior; it reduces coupling and fragile-base-class problems.
