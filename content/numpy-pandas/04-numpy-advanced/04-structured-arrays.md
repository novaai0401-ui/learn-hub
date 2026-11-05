---
title: Structured arrays
description: Record dtypes with named fields, field access as views, sorting by fields, alignment and padding, reading binary records, and when to use pandas instead.
minutes: 11
objectives:
  - Define a structured dtype and access fields
  - Sort and filter records by field
  - Explain itemsize, offsets and align=True
---

## Explain it like I'm 10

A normal array is a row of identical cups. A **structured array** is a row of **lunch boxes**, each with the same compartments: a slot for a name, a slot for an age, a slot for a score. Every box has the same layout, so the computer still knows exactly where each compartment is.

Tiny example: `[("ana", 31), ("bo", 25)]` with fields `name` and `age`; `people["age"]` gives `[31, 25]`.

Words used below: **field** = one compartment; **record** = one lunch box; **itemsize** = bytes per box; **padding** = empty space added so compartments start at tidy positions (**alignment**).

## A C struct per element

A structured dtype packs several named fields into each element, like an array of C structs. It is the
natural way to read fixed-layout binary files or to talk to C code, and it is what `np.recarray` and
`np.loadtxt(dtype=...)` build on.

```python run
import numpy as np

dt = np.dtype([("name", "U8"), ("age", np.int32), ("score", np.float64)])
people = np.array([("ana", 31, 88.5), ("bo", 25, 92.0), ("cy", 40, 79.0)], dtype=dt)
print(dt.names, dt.itemsize)
print(people["age"], people[1]["name"])
older = people[people["age"] > 30]
print(older["name"].tolist())
print(np.sort(people, order="score")["name"].tolist())
people["score"] += 1               # field access is a view: this updates people
print(people["score"])
```

Field offsets: `U8` is 8 UTF-32 characters = 32 bytes, then int32 (4) and float64 (8): 44 bytes packed.
`np.dtype(..., align=True)` inserts padding so each field is aligned like a C compiler would do, giving 48.

```python run
import numpy as np

packed = np.dtype([("a", np.int8), ("b", np.float64)])
aligned = np.dtype([("a", np.int8), ("b", np.float64)], align=True)
print(packed.itemsize, aligned.itemsize, aligned.fields["b"][1])
raw = np.array([(1, 2.5), (3, 4.5)], dtype=packed).tobytes()
back = np.frombuffer(raw, dtype=packed)            # parse binary records
print(back["b"], len(raw))
```

## When to use structured arrays versus pandas

Structured arrays are good for binary I/O, memory-mapped record files and interop. For analysis, a pandas
DataFrame (columnar: each column is its own contiguous array) is almost always better: operations on one
field of a structured array stride over the other fields' bytes, which wastes cache bandwidth.

## Exercise: top scorer per team

Create a structured array with fields `team` (U4), `player` (U6) and `pts` (int64) from the rows given.
Print the player with the highest points for each team, teams in alphabetical order, as `team player` lines.

```python exercise id=struct
import numpy as np

rows = [("red", "amy", 12), ("blue", "ben", 20), ("red", "cal", 18), ("blue", "dee", 9), ("red", "eve", 18)]
# TODO
```

```text expect id=struct
blue ben
red cal
```

```python solution id=struct
import numpy as np

rows = [("red", "amy", 12), ("blue", "ben", 20), ("red", "cal", 18), ("blue", "dee", 9), ("red", "eve", 18)]
a = np.array(rows, dtype=[("team", "U4"), ("player", "U6"), ("pts", np.int64)])
for t in np.unique(a["team"]):
    sub = a[a["team"] == t]
    print(t, sub["player"][sub["pts"].argmax()])
```

`cal` and `eve` tie at 18; argmax returns the first, `cal`.

## Interview check

**Q: What is a structured array?**
> An array whose dtype has named fields, each element a packed record (like a C struct).

**Q: Is `arr["field"]` a copy?**
> A view with a stride equal to the record size; writing to it updates the records.

**Q: What does `align=True` do?**
> Adds padding so fields sit at offsets aligned like a C compiler's struct, needed for C interop.

**Q: Why prefer a DataFrame for analysis?**
> Columnar layout keeps each column contiguous; per-field operations on records stride over unrelated bytes.

**Q: How do you parse a binary file of fixed records?**
> `np.fromfile(path, dtype=record_dtype)` or `np.frombuffer(bytes, dtype)`, or `np.memmap` for big files;
> mind endianness with `<` / `>` prefixes.
