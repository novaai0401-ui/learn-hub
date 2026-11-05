---
title: String methods you actually use
description: split/join/strip/replace/find, case methods, predicates, partition, and translate.
minutes: 10
objectives:
  - Split, join, strip and replace text correctly, including the edge cases
  - Use predicates (isdigit, isalpha, startswith...) and find vs index
  - Reach for partition, removeprefix and translate when they fit
---

## Explain it like I'm 10

Text comes with built-in tools for everyday jobs: chopping a sentence into words, gluing words together, trimming spaces, swapping parts, changing capitals, and asking "is this all digits?".

Think of a craft table. Split is scissors: cut "alpha, beta, gamma" at each comma. Join is glue: stick x, y, z together with ", " between. Strip trims the ragged edges off a strip of paper.

Tiny example: "  alpha, beta ,gamma  " cut at commas and trimmed gives alpha, beta, gamma. "timeout=30" split at the first equals sign gives "timeout" and "30". Looking for "an" in "banana" finds position 1; looking for "x" gives -1 with find but an error with index.

Where the picture stops working: strip("abc") does not cut off the word "abc"; it trims any of a, b or c from both ends. Use removeprefix or removesuffix for a whole word.

Words to know:
- **split / join**: text to list / list to text.
- **strip**: remove spaces or chosen characters from the ends.
- **replace**: swap one piece of text for another.
- **find / index**: locate text; -1 versus an error when missing.
- **Predicate**: a yes-or-no question like isdigit.
- **partition**: split once into before, separator, after.
- **casefold**: a stronger lowercase for comparisons.
- **translate**: swap or delete many characters via a table.

## split and join

```python run
line = "  alpha, beta ,gamma  "
print(line.split(","))                       # keeps surrounding spaces
print([p.strip() for p in line.split(",")])
print("a  b   c".split())                    # no arg: any whitespace, drops empties
print("a  b   c".split(" "))                 # explicit sep: keeps empties
print("k=v=w".split("=", 1))                 # maxsplit
print("k=v=w".rsplit("=", 1))
print("line1\nline2\r\nline3".splitlines())
print(", ".join(["x", "y", "z"]))
```

## strip, replace, case

```python run
s = "xxhello worldxx"
print(s.strip("x"), s.lstrip("x"), s.rstrip("x"))   # strips a SET of chars
print("www.site.com".removeprefix("www."), "file.py".removesuffix(".py"))
print("a-b-c".replace("-", "+"), "a-b-c".replace("-", "+", 1))
print("Hello World".lower(), "hello".upper(), "hello world".title(), "Hello".swapcase())
print("hello world".capitalize(), "straße".casefold() == "STRASSE".casefold())
```

> **Pitfall:** `strip("abc")` removes any of the characters a, b, c from the ends, not the
> substring "abc". Use `removeprefix`/`removesuffix` for substrings.

## Searching

```python run
s = "banana"
print(s.find("an"), s.rfind("an"), s.find("x"))      # -1 when missing
print(s.index("an"))
try:
    s.index("x")
except ValueError as e:
    print("ValueError:", e)
print(s.count("a"), s.startswith("ba"), s.endswith(("na", "xx")))   # tuple of options
print("an" in s)
```

## Predicates and padding

```python run
print("123".isdigit(), "12.3".isdigit(), "abc".isalpha(), "a1".isalnum(), "  ".isspace())
print("Hello".istitle(), "hello".islower())
print("42".zfill(5), "hi".center(8, "*"), "hi".ljust(5, "."), "hi".rjust(5))
```

## partition and translate

```python run
key, sep, value = "timeout=30".partition("=")
print(key, sep, value)
print("novalue".partition("="))           # always a 3-tuple
table = str.maketrans("aeiou", "AEIOU", "xyz")   # map vowels, delete xyz
print("hexagonal xyz".translate(table))
```

## Exercise 1: slugify

Lowercase, replace spaces and underscores with hyphens, drop characters that are not alphanumeric
or hyphen, and collapse repeated hyphens.

```python exercise id=slug
def slugify(title):
    # TODO
    return title

print(slugify("Hello World"))
print(slugify("  Python__3.12: What's New?  "))
```

```text expect id=slug
hello-world
python-312-whats-new
```

```python solution id=slug
def slugify(title):
    s = title.strip().lower().replace(" ", "-").replace("_", "-")
    s = "".join(ch for ch in s if ch.isalnum() or ch == "-")
    while "--" in s:
        s = s.replace("--", "-")
    return s.strip("-")

print(slugify("Hello World"))
print(slugify("  Python__3.12: What's New?  "))
```

## Exercise 2: parse key=value pairs

Parse `"a=1; b = two ;c=3=4"` into a dict, trimming whitespace and splitting on the **first**
`=` only. Print keys sorted.

```python exercise id=kv
def parse(s):
    # TODO
    return {}

d = parse("a=1; b = two ;c=3=4")
for k in sorted(d):
    print(k, repr(d[k]))
```

```text expect id=kv
a '1'
b 'two'
c '3=4'
```

```python solution id=kv
def parse(s):
    out = {}
    for pair in s.split(";"):
        k, _, v = pair.partition("=")
        out[k.strip()] = v.strip()
    return out

d = parse("a=1; b = two ;c=3=4")
for k in sorted(d):
    print(k, repr(d[k]))
```

## Interview check

- **What is the difference between `split()` and `split(" ")`?**
  > With no argument it splits on runs of any whitespace and drops empty strings; with an explicit separator it splits on every occurrence and keeps empties.
- **`find` vs `index`?**
  > Both return the first position; `find` returns `-1` when missing, `index` raises `ValueError`.
- **What does `"abc".strip("cb")` return?**
  > `"a"`. The argument is a set of characters to remove from both ends, not a substring.
- **Why is `str.join` a method on the separator?**
  > It accepts any iterable of strings, so putting it on the separator avoids adding `join` to every iterable type. It is also O(n) total, unlike repeated `+`.
- **How do you compare strings case-insensitively and Unicode-correctly?**
  > Use `casefold()` rather than `lower()`; it handles cases like German ß → ss.
