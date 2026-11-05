---
title: "CPython internals: objects, memory, bytecode and the GIL"
description: PyObject and refcounts, the cyclic GC, interning, dis and the eval loop, the specializing interpreter, pymalloc, dict and list internals, the GIL, and the 3.13 JIT and free-threading.
minutes: 15
objectives:
  - Describe PyObject, reference counting and the generational cycle collector
  - Read bytecode with dis and explain code objects, frames and the eval loop
  - Explain the 3.11+ specializing adaptive interpreter
  - Explain pymalloc, compact dicts, key-sharing dicts and list over-allocation
  - Explain when the GIL is released and what 3.13 free-threading and the JIT change
---

## Explain it like I'm 10

CPython is the main program that runs Python. This lesson looks under the bonnet: how values are stored, counted and freed, how code becomes small instructions, how frequent instructions get faster, how dicts and lists are laid out, and when the GIL lets other threads run.

Think of a library where every book has a spine sticker showing how many people are borrowing it and what kind of book it is. When nobody borrows it, it goes straight back to storage; a cleaner finds books that only reference each other. Your code becomes a list of tiny steps for a robot librarian (bytecode), and if the robot keeps fetching the same kind of book from the same shelf, it learns a shortcut for that step.

Tiny example: numbers -5 to 256 are ready-made, so two 256s are one object but two 257s may not be; compare numbers with ==, never is. A list appended to 100 times reallocates far fewer than 100 times, because it keeps spare room.

Words to know:
- **PyObject**: every value's base, with a refcount and type.
- **Reference counting**: free when nothing points to it.
- **Generational GC**: checks new objects often, old ones rarely.
- **Interning**: one shared copy of common strings.
- **Code object / frame**: compiled bytecode / one running call.
- **Evaluation loop**: runs bytecode step by step.
- **Specializing interpreter**: swaps in faster type-specific steps.
- **pymalloc**: CPython's small-object allocator.
- **JIT**: compiles hot code while running; experimental.

## The object model: everything is a `PyObject`

In C, every Python object starts with the same header:

```c
typedef struct _object {
    Py_ssize_t ob_refcnt;      /* reference count */
    PyTypeObject *ob_type;     /* pointer to the type object */
} PyObject;
```

Variable-sized objects (`list`, `tuple`, `int`) use `PyVarObject`, which adds `ob_size`. A name in
Python is just a pointer to a `PyObject`. The **type pointer** is how CPython dispatches every
operation: `a + b` looks up `type(a)`'s `nb_add` slot. Types are objects too, so `type(type) is type`.

```python run
import sys

x = object()
print(type(x) is object, type(type) is type, type(int) is type)

before = sys.getrefcount(x)        # getrefcount itself adds one temporary reference
holder = [x, x]                     # two more references from the list
print(sys.getrefcount(x) - before)  # relative difference is deterministic
del holder
print(sys.getrefcount(x) == before)
```

Use `sys.getrefcount` only as a relative comparison: the absolute number includes temporaries, and
3.12+ makes some objects **immortal** (`None`, small ints) with a fixed, huge refcount.

## Reference counting plus a generational cycle collector

`Py_INCREF`/`Py_DECREF` run on every assignment, call and container insert. When the count hits zero
the object is freed **immediately** (deterministic `__del__`, files closed promptly). Cycles never hit
zero, so the `gc` module tracks **container** objects (lists, dicts, instances, not ints or strs)
in **generations**. New objects start young; survivors are promoted. Collection traverses the
tracked objects, subtracts internal references, and whatever has no external references is garbage.

```python run
import gc

print(len(gc.get_threshold()) == 3)          # (gen0, gen1, gen2) thresholds
print(gc.is_tracked([]), gc.is_tracked(42), gc.is_tracked("s"))

class Node:
    pass

gc.disable()                                  # make the demo deterministic
a, b = Node(), Node()
a.peer, b.peer = b, a                         # a reference cycle
del a, b                                      # refcounts stay at 1: not freed yet
print("cycle freed by gc:", gc.collect() >= 2)
gc.enable()
```

**Version note.** 3.14.0 shipped an incremental collector that had only two generations (young and
old) and spread the old-generation work over many small steps. It never went through a PEP. Some
production services saw peak memory rise sharply, so **3.14.5 (May 2026) reverted it** to the
three-generation collector from 3.13, and 3.15 was reverted too. A 3.16 return would need a PEP.
Do not claim "3.14 has an incremental GC" without naming the patch release.

`gc.freeze()` (used by forking servers) moves all objects to a permanent generation so
copy-on-write pages are not dirtied by the collector. `gc.disable()` is safe only if you create no cycles.

## Small-int cache and string interning

CPython preallocates ints from **-5 to 256**: every `256` is the same object. Strings that look like
identifiers, and all names used in code, are **interned** (one shared copy) so attribute and dict
lookups can compare pointers first. `sys.intern` interns any string on demand.

```python run
import sys

print(int("256") is int("256"))    # cached small int
print(int("257") is int("257"))    # fresh objects each time
s1 = "".join(["hello ", "world!"])  # built at run time: not interned
s2 = "hello world!"
print(s1 == s2, s1 is s2)
print(sys.intern(s1) is sys.intern(s2))
```

This is why `is` must never compare numbers or strings: the result depends on caching details.

## Compiler, code objects, frames and the evaluation loop

Source goes through tokenizer, parser (PEG, 3.9+), AST, compiler, then a **code object**
(`fn.__code__`): bytecode plus constants, names, local variable names and stack size. Calling a
function creates a **frame** (locals, value stack, instruction pointer) and runs it in the
**evaluation loop** (`_PyEval_EvalFrameDefault` in `ceval.c`), a giant `switch` over opcodes on a
stack machine. In 3.11 frames became cheap C structs, only materialized as Python objects when
inspected.

```python run
import dis

def add(a, b):
    total = a + b
    return total

code = add.__code__
print(code.co_argcount, code.co_varnames)
ops = [i.opname for i in dis.get_instructions(add)]
print("LOAD_FAST" in ops, "BINARY_OP" in ops, "STORE_FAST" in ops)
print(ops[-1] in ("RETURN_VALUE", "RETURN_CONST"))
```

Locals are `LOAD_FAST` (an array index); globals are `LOAD_GLOBAL` (dict lookups). That is why
binding a global to a local inside a hot loop used to be a classic optimization.

## The specializing adaptive interpreter (3.11+, PEP 659)

After a few executions an instruction is **quickened**: a generic opcode is replaced in place by a
specialized one based on the types it actually saw, for example `BINARY_OP` becomes
`BINARY_OP_ADD_INT`, `LOAD_ATTR` becomes `LOAD_ATTR_INSTANCE_VALUE`, `LOAD_GLOBAL` becomes
`LOAD_GLOBAL_MODULE`. Inline caches next to the instruction store type versions and offsets. If a
guard fails (a different type shows up), it **deoptimizes** back to the generic form and may
re-specialize later. This is why 3.11 was 10-60% faster with no code changes, and why
**monomorphic** code (same types at a site) is fastest.

```python run
import dis, inspect

def hot(xs):
    t = 0
    for x in xs:
        t = t + x
    return t

for _ in range(50):
    hot(range(10))                     # warm up so the site specializes
# dis.dis(hot, adaptive=True) shows e.g. BINARY_OP_ADD_INT; the exact names vary by version,
# so here we only check the feature exists.
print("adaptive" in inspect.signature(dis.dis).parameters)
print(hot(range(10)))
```

## The memory allocator: pymalloc

Objects of 512 bytes or less come from **pymalloc**, not `malloc`:

| Level | Size | Role |
|---|---|---|
| Arena | 1 MiB (256 KiB before 3.10) | Obtained from the OS with mmap; freed only when entirely empty |
| Pool | 16 KiB (4 KiB before 3.10) | Holds blocks of one **size class** |
| Block | 16-byte multiples up to 512 on 64-bit builds (8-byte before 3.8) | One object |

Freed blocks go on the pool's free list for reuse, so memory often does not return to the OS
("my process never shrinks"): one live object pins its arena. Bigger objects go to the system
allocator. Free lists for floats, tuples and frames add another layer of reuse.
`PYTHONMALLOC=malloc` disables pymalloc for tools like Valgrind; `tracemalloc` traces allocations.

## Dict internals

Since 3.6 a dict is **compact**: a sparse **index table** of small ints points into a dense
**entries array** of `(hash, key, value)` in insertion order. That gives ordering for free (guaranteed
from 3.7) and uses less memory. Lookup: `hash(key)` picks a slot; on a collision CPython **probes**
using a perturbation of the hash (`i = 5*i + 1 + perturb; perturb >>= 5`) so all hash bits take
part. A slot match still needs `is` or `==` on the key. Deletion leaves a **dummy** so probe chains
stay intact. The table resizes when two thirds full.

**Key-sharing dicts** (PEP 412): instances of one class share a single keys table and each stores
only its values. 3.11+ goes further and stores instance values inline in the object, creating a real
`__dict__` only on demand. Adding attributes in a different order or outside `__init__` can defeat
the sharing.

```python run
d = {"b": 1, "a": 2, "c": 3}
del d["a"]
d["a"] = 4                              # re-insert goes to the end
print(list(d))

class BadHash:
    def __hash__(self): return 1        # every key collides: probing degrades to O(n)
    def __eq__(self, other): return self is other

keys = [BadHash() for _ in range(5)]
table = {k: i for i, k in enumerate(keys)}
print(table[keys[3]], len(table))
```

## List over-allocation

A list is a `PyVarObject` with a pointer to an array of `PyObject*` and an **allocated** capacity
larger than `len`. `append` grows the array by about 1.125x plus a constant, so most appends just write
a pointer: amortized O(1). `getsizeof` only changes when it reallocates:

```python run
import sys

xs, sizes = [], set()
for i in range(100):
    xs.append(i)
    sizes.add(sys.getsizeof(xs))
print(len(sizes) < 100)                 # far fewer reallocations than appends
print(sys.getsizeof([0] * 100) <= sys.getsizeof(xs))  # exact-size literal vs grown list
```

## How the GIL is released

The GIL protects refcounts and interpreter state. A thread gives it up when:

- It **blocks on I/O or sleeps**: C code wraps the call in `Py_BEGIN_ALLOW_THREADS` / `Py_END_ALLOW_THREADS`.
- A C extension releases it around heavy pure-C work (NumPy, hashlib on big buffers, zlib).
- The **switch interval** expires (`sys.getswitchinterval()`, 5 ms by default): another waiting
  thread sets a drop request and the eval loop checks it between instructions.

```python run
import sys
print(sys.getswitchinterval() == 0.005)
```

So threads help I/O-bound code, while CPU-bound pure Python needs processes, C extensions, or
3.13's free-threaded build.

## 3.13: the JIT and free-threading (high level)

- **Free-threading (PEP 703)**: an optional `python3.13t` build without the GIL. It uses biased
  reference counting (cheap for the owning thread, atomic for others), immortal objects, per-object
  locks in containers, and the mimalloc allocator. Single-thread code is somewhat slower and C
  extensions must declare support. Check with `sys._is_gil_enabled()`.
- **Experimental JIT (PEP 744)**: a "copy-and-patch" JIT, off by default (`--enable-experimental-jit`).
  From 3.14 the official Windows and macOS installers include it, but it stays off unless
  `PYTHON_JIT=1` is set. It is still experimental, and the free-threaded build does not support it.
  Hot specialized bytecode is turned into micro-ops (tier 2), then stitched from prebuilt machine-code
  templates. Gains are modest so far; it builds on the specializing interpreter.

## Exercise 1: compare two functions with `dis`

Write `uses_global(fn)` that returns `True` if the function's bytecode contains a `LOAD_GLOBAL`.
`slow` reads the global `LIMIT` every iteration; `fast` binds it to a local first.

```python exercise id=dis-global
import dis

LIMIT = 10

def slow():
    return [i for i in range(5) if i < LIMIT]

def fast(limit=LIMIT):
    out = []
    for i in range(5):
        if i < limit:
            out.append(i)
    return out

def uses_global(fn):
    # TODO: inspect dis.get_instructions(fn)
    return None

def reads_name(fn, name):
    # TODO: True if any LOAD_GLOBAL instruction loads `name`
    return None

print(uses_global(slow), reads_name(slow, "LIMIT"), reads_name(fast, "LIMIT"))
print(slow() == fast())
```

```text expect id=dis-global
True True False
True
```

```python solution id=dis-global
import dis

LIMIT = 10

def slow():
    return [i for i in range(5) if i < LIMIT]

def fast(limit=LIMIT):
    out = []
    for i in range(5):
        if i < limit:
            out.append(i)
    return out

def _all_instructions(code):
    for ins in dis.get_instructions(code):
        yield ins
    for const in code.co_consts:          # 3.11 compiles comprehensions as nested code objects
        if hasattr(const, "co_code"):
            yield from _all_instructions(const)

def uses_global(fn):
    return any(i.opname == "LOAD_GLOBAL" for i in _all_instructions(fn.__code__))

def reads_name(fn, name):
    return any(i.opname == "LOAD_GLOBAL" and i.argval == name
               for i in _all_instructions(fn.__code__))

print(uses_global(slow), reads_name(slow, "LIMIT"), reads_name(fast, "LIMIT"))
print(slow() == fast())
```

## Exercise 2: a toy open-addressing hash table

Model the index table: `size` slots, start at `h % size`, and on a collision probe linearly
(`(i + 1) % size`). `insert` returns the slot used. Print the slots for the given hashes.

```python exercise id=probe
def insert(table, h):
    # TODO: find the first free slot starting at h % len(table)
    return -1

table = [None] * 8
print([insert(table, h) for h in [3, 11, 19, 4, 7, 15]])
print(table)
```

```text expect id=probe
[3, 4, 5, 6, 7, 0]
[15, None, None, 3, 11, 19, 4, 7]
```

```python solution id=probe
def insert(table, h):
    i = h % len(table)
    while table[i] is not None:
        i = (i + 1) % len(table)
    table[i] = h
    return i

table = [None] * 8
print([insert(table, h) for h in [3, 11, 19, 4, 7, 15]])
print(table)
```

Note how the 3, 11, 19 cluster pushes 4 and 7 out of their home slots: that **primary clustering**
is why CPython perturbs with the high hash bits instead of probing linearly.

## Interview check

- **What is in every CPython object header?**
  > `ob_refcnt` and `ob_type`, plus `ob_size` for variable-size objects. The type pointer drives all dispatch through type slots.
- **If refcounting frees objects immediately, why does Python need `gc`?**
  > Reference cycles never reach zero. The generational collector tracks container objects, finds groups reachable only from each other and frees them. Survivors are promoted to older, less often scanned generations.
- **Why is `a is b` True for 256 but maybe False for 257?**
  > CPython caches ints -5..256 as singletons; larger ints are new objects (unless the compiler folds identical constants). Identity of values is an implementation detail: use `==`.
- **What did the 3.11 specializing interpreter change?**
  > Hot bytecode is rewritten in place into type-specialized instructions with inline caches (e.g. `BINARY_OP_ADD_INT`), guarded and deoptimized if types change. Monomorphic code benefits most.
- **When is the GIL released, and what does 3.13 change?**
  > Around blocking I/O and long C calls (`Py_BEGIN_ALLOW_THREADS`), and every switch interval (5 ms) when another thread asks. 3.13 adds an optional free-threaded build with no GIL (biased refcounting, per-object locks) and an experimental copy-and-patch JIT.
