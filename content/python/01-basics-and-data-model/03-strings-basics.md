---
title: "Strings: immutable sequences of text"
description: Indexing, slicing, immutability, concatenation cost and the str/bytes boundary.
minutes: 12
objectives:
  - Index and slice strings with [start:stop:step]
  - Explain why strings are immutable and what that implies for building them
  - Distinguish str (text) from bytes (encoded data)
---

## Explain it like I'm 10

A string is a piece of text. Python keeps it as a row of characters you can count, pick from and cut up, but never change in place.

Imagine a word spelled with letter beads glued onto a stick. You can point at a bead, count beads, or copy a stretch of beads onto a new stick. You cannot pull a bead off; to "change" the word you make a new stick.

Tiny example: in "interview", bead 0 is "i", the last bead is "w", and beads 0 to 4 give "inter". Backwards it reads "weivretni". To build a long sentence, collect short pieces in a pile and glue them once. Text also has a byte form for saving: "café" is 4 letters but 5 bytes.

Words to know:
- **String (str)**: text.
- **Index**: a position number, starting at 0; -1 is the last.
- **Slice**: a copied stretch, written start:stop:step.
- **Immutable**: cannot be changed after it is made.
- **join**: glues a list of strings with a separator.
- **bytes**: text turned into raw numbers.
- **Encoding (UTF-8)**: the rulebook from letters to bytes and back.
- **Escape sequence**: a code like \n for "new line".
- **Raw string**: text where backslashes stay as they are.

## Strings are sequences

A `str` is an immutable sequence of Unicode code points. Everything you can do with a sequence
(index, slice, iterate, `len`, `in`) works on strings.

```python run
s = "interview"
print(len(s), s[0], s[-1])
print(s[0:5], s[5:], s[:5])
print(s[::2])      # every second character
print(s[::-1])     # reversed
print("view" in s, "x" in s)
for ch in "abc":
    print(ch, end=" ")
print()
```

Slicing never raises on out-of-range bounds; indexing does.

```python run
s = "abc"
print(s[1:100])
print(s[5:])          # empty string
try:
    s[5]
except IndexError as e:
    print("IndexError:", e)
```

## Immutability

You cannot change a character in place. Every "modification" creates a new string.

```python run
s = "hello"
try:
    s[0] = "H"
except TypeError as e:
    print("TypeError:", e)
t = "H" + s[1:]
print(s, t)
print(s.upper(), s)   # the original is untouched
```

Because of this, building a long string with `+=` in a loop is O(n²) in principle. The idiom is
to collect parts in a list and `"".join(...)` once.

```python run
parts = []
for i in range(5):
    parts.append(str(i))
print("-".join(parts))
print(",".join(["a", "b", "c"]))
print(" ".join(str(n) for n in range(3)))
```

## str vs bytes

`str` is text; `bytes` is raw encoded data. You move between them with `.encode()` / `.decode()`.
Mixing them is a `TypeError`, which is the main source of Python 2 → 3 migration pain.

```python run
text = "café"
data = text.encode("utf-8")
print(data, len(text), len(data))     # 5 bytes for 4 characters
print(data.decode("utf-8"))
print("é".encode("latin-1"), "é".encode("utf-8"))
```

## Escape sequences and raw strings

```python run
print("tab\tseparated")
print("line1\nline2")
print(r"C:\new\table")   # raw: backslashes are literal
print("""multi
line""")
print('single "quotes" inside', "double 'quotes' inside")
```

## Exercise 1: palindrome check with slicing

Return `True` if `s` reads the same backwards, ignoring case. Use slicing, not a loop.

```python exercise id=palindrome
def is_palindrome(s):
    # TODO
    return False

print(is_palindrome("Level"))
print(is_palindrome("python"))
print(is_palindrome(""))
```

```text expect id=palindrome
True
False
True
```

```python solution id=palindrome
def is_palindrome(s):
    s = s.lower()
    return s == s[::-1]

print(is_palindrome("Level"))
print(is_palindrome("python"))
print(is_palindrome(""))
```

## Exercise 2: byte length vs character length

For each word, print `chars bytes` where bytes is the UTF-8 encoded length. (We print only the
numbers so the output is terminal-encoding independent.)

```python exercise id=bytelen
words = ["abc", "naïve", "日本"]
for w in words:
    # TODO: print len in characters, len in UTF-8 bytes
    pass
```

```text expect id=bytelen
3 3
5 6
2 6
```

```python solution id=bytelen
words = ["abc", "naïve", "日本"]
for w in words:
    print(len(w), len(w.encode("utf-8")))
```

## Interview check

- **Why are strings immutable in Python?**
  > Immutability makes strings hashable (usable as dict keys), safe to share between threads and callers, and allows interning. The trade-off is that every modification allocates a new object.
- **What is wrong with `s += piece` in a loop?**
  > Each `+=` copies the whole accumulated string, giving quadratic behaviour in the worst case. Use a list and `"".join`, or `io.StringIO`. (CPython has an optimisation that sometimes makes `+=` linear, but you should not rely on it.)
- **What is the difference between `str` and `bytes`?**
  > `str` is a sequence of Unicode code points (text). `bytes` is a sequence of integers 0–255 (encoded data). You convert with an explicit encoding; there is no implicit coercion.
- **What does `s[::-1]` do and what is its complexity?**
  > Creates a reversed copy. O(n) time and space; it does not reverse in place because strings are immutable.
- **Does slicing out of range raise?**
  > No, slices are clamped; `"abc"[1:100]` is `"bc"`. Indexing out of range raises `IndexError`.
