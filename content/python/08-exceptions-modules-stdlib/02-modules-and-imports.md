---
title: Modules, packages and imports
description: How import works (sys.modules, search path), __name__ == "__main__", packages, relative imports and circular imports.
minutes: 10
objectives:
  - Explain what happens on import and why modules run once
  - Use the __main__ guard
  - Diagnose circular imports
---

## Explain it like I'm 10

A module is a Python file you can borrow code from; a package is a folder of modules. Python loads each module only once and then reuses it, which matters more than you might think.

Think of a school library. The first time anyone asks for the big dictionary, the librarian fetches it from the store room and puts it on the front desk. After that, everyone gets the same copy from the desk. That desk is Python's module cache.

Tiny example: a module prints "executing mymod" when loaded. Import it twice and you see the message once, and both names point at the same module, so its counter goes 1 then 2. A file can ask "am I run directly, or borrowed?" and only start its main job when run directly. If two modules import each other at the top, one finds the other half loaded: a circular import.

Words to know:
- **import**: loads a module and names it.
- **Package**: a folder of modules, often with __init__.py.
- **sys.modules**: the cache of loaded modules.
- **sys.path**: folders Python searches.
- **__name__ == "__main__"**: true only when run directly.
- **Relative import**: a dot means "a neighbour in my package".
- **Circular import**: modules importing each other and getting stuck.
- **__all__**: what a star import brings in.

## What `import x` does

1. Look in `sys.modules` (the cache). If found, bind the name and stop.
2. Otherwise find it on `sys.path` (script dir, `PYTHONPATH`, stdlib, site-packages).
3. Create a module object, **insert it into `sys.modules`**, then execute its top-level code.
4. Bind the name in the importing namespace.

So module top-level code runs **once per process**; module-level objects act as singletons.

```python run
import sys, types

src = '''
print("executing mymod")
counter = 0
def bump():
    global counter
    counter += 1
    return counter
'''
mod = types.ModuleType("mymod")
exec(src, mod.__dict__)
sys.modules["mymod"] = mod            # what the import system does for you

import mymod
import mymod as again                 # cache hit: no second "executing"
print(mymod.bump(), again.bump(), mymod is again)
print("json" in sys.modules or "not yet", type(sys.path).__name__)
```

## Import forms

```python
import os.path                  # binds "os"
from collections import Counter # binds Counter only
from . import utils             # relative: sibling module in the same package
from .models import User        # relative imports only work inside packages
import numpy as np              # alias
from module import *            # avoid: pollutes namespace; respects __all__
```

A **package** is a directory with `__init__.py` (regular) or without it (namespace package).
`__init__.py` runs on first import of the package and defines what `import pkg` exposes.

## The `__main__` guard

When a file runs as a script its `__name__` is `"__main__"`; when imported it is the module
name. Guard script-only code so importing the module has no side effects (and so
`multiprocessing` can re-import it safely).

```python run
def main():
    print("running main, __name__ =", __name__)

if __name__ == "__main__":
    main()
```

## Circular imports

`a` imports `b`, `b` imports `a`: when `b` runs, `a` is in `sys.modules` but only **partially
initialized**, so `from a import thing` fails with `ImportError: cannot import name ...
(most likely due to a circular import)`. Fixes: move shared code to a third module, import
inside the function that needs it, or use `import a` and access `a.thing` lazily.

## Exercise 1: module attributes via getattr

Using `importlib.import_module`, import `math` and `string` by name, then print `math.sqrt(16)`
and the first 5 characters of `string.ascii_lowercase`.

```python exercise id=importlib
import importlib
# TODO
```

```text expect id=importlib
4.0
abcde
```

```python solution id=importlib
import importlib
math = importlib.import_module("math")
string = importlib.import_module("string")
print(math.sqrt(16))
print(string.ascii_lowercase[:5])
```

## Exercise 2: __all__ controls star-import

Build a module `shapes` (with `types.ModuleType` + `exec`, registered in `sys.modules`) that
defines `area`, `perimeter` and `_helper`, with `__all__ = ["area"]`. Show which names
`from shapes import *` brings in.

```python exercise id=all
import sys, types
src = '''
__all__ = ["area"]
def area(): return "area"
def perimeter(): return "perimeter"
def _helper(): return "helper"
'''
# TODO: create and register module, then star-import into ns
ns = {}
print(sorted(k for k in ns if not k.startswith("__")))
```

```text expect id=all
['area']
```

```python solution id=all
import sys, types
src = '''
__all__ = ["area"]
def area(): return "area"
def perimeter(): return "perimeter"
def _helper(): return "helper"
'''
mod = types.ModuleType("shapes")
exec(src, mod.__dict__)
sys.modules["shapes"] = mod
ns = {}
exec("from shapes import *", ns)
print(sorted(k for k in ns if not k.startswith("__")))
```

## Interview check

- **Why does a module's print run only once even if imported in ten files?**
  > After first import it's cached in `sys.modules`; later imports just bind the cached object.
- **What does `if __name__ == "__main__":` do?**
  > Runs code only when the file is executed directly, not when imported. Required for multiprocessing on spawn platforms.
- **How do you fix a circular import?**
  > Extract shared code into a third module, defer the import into a function, or import the module (not names) and access attributes at call time.
- **What does `__all__` affect?**
  > Only `from module import *` (and documentation tools); explicit imports of other names still work.
