---
title: Regular expressions with re
description: match vs search vs fullmatch vs findall, character classes, quantifiers, anchors, raw strings and compile.
minutes: 13
objectives:
  - Choose between re.match, re.search, re.fullmatch, re.findall and re.finditer
  - Write patterns with classes, quantifiers and anchors, including non-greedy forms
  - Use raw strings and flags correctly
---

## Explain it like I'm 10

A regular expression (regex) is a tiny pattern language describing what text should look like: "some digits", "a word starting with a capital", "a hashtag". Python's re module uses patterns to find, check or pull out text.

Think of a treasure-hunt clue: "a word that starts with c, has some letters, and ends in t". You describe a shape, not one word, and cat, coat and comet all fit. Regex patterns are those clues in short code.

Tiny example: in "order 42 and order 7", "one or more digits" finds 42 first, and finding all gives 42 and 7. "Does it start with digits?" says no, because it starts with "o". The identifier pattern accepts "_x1" and rejects "1abc". A greedy pattern grabs as much as it can; a lazy one as little.

Words to know:
- **Regular expression**: a pattern for a shape of text.
- **match / search / fullmatch**: check at the start / anywhere / the whole text.
- **findall / finditer**: all matches as a list / one at a time.
- **Character class**: allowed characters, like [aeiou] or \d.
- **Quantifier**: how many, like + or ?.
- **Anchor**: a position, like ^ (start) or $ (end).
- **Greedy / lazy**: longest / shortest match.
- **Raw string**: r"..." keeps backslashes.
- **Flag / compile**: a matching switch / a reusable pattern object.

## The four ways to ask

| Function | Matches | Returns |
|---|---|---|
| `re.match(p, s)` | at the **start** of `s` | Match or `None` |
| `re.search(p, s)` | **anywhere** (first) | Match or `None` |
| `re.fullmatch(p, s)` | the **entire** string | Match or `None` |
| `re.findall(p, s)` | all non-overlapping | list of strings (or tuples if groups) |
| `re.finditer(p, s)` | all non-overlapping | iterator of Match objects |

```python run
import re

s = "order 42 and order 7"
print(re.match(r"\d+", s))            # None: string starts with 'o'
print(re.search(r"\d+", s).group())   # '42'
print(re.fullmatch(r"\d+", "123") is not None, re.fullmatch(r"\d+", "123a") is not None)
print(re.findall(r"\d+", s))
for m in re.finditer(r"\d+", s):
    print(m.group(), m.start(), m.end(), m.span())
```

Always use raw strings (`r"..."`) so backslashes reach the regex engine untouched.

## Character classes and quantifiers

```python run
import re
print(re.findall(r"[aeiou]", "regular expressions"))
print(re.findall(r"[^a-z ]", "Hello World 42!"))     # negated class
print(re.findall(r"\w+", "snake_case and camelCase, 3rd"))   # \w = [A-Za-z0-9_]
print(re.findall(r"\s+", "a  b\tc\n"))
print(re.findall(r"\bcat\b", "cat concat cat."))     # word boundaries
print(re.findall(r"a{2,3}", "a aa aaa aaaa"))
print(re.findall(r"colou?r", "color colour"))
print(re.findall(r"\d+\.?\d*", "1.5, 22, 3."))
```

## Greedy vs non-greedy

`*`, `+`, `?`, `{m,n}` are greedy: they match as much as possible, then backtrack. Add `?` to
make them lazy.

```python run
import re
html = "<b>bold</b> and <i>italic</i>"
print(re.findall(r"<.*>", html))       # greedy: one giant match
print(re.findall(r"<.*?>", html))      # lazy: each tag
print(re.findall(r"<[^>]*>", html))    # negated class: usually faster and clearer
```

## Anchors and flags

```python run
import re
text = "first line\nSecond line\nthird"
print(re.findall(r"^\w+", text))                    # only start of string
print(re.findall(r"^\w+", text, re.MULTILINE))      # start of every line
print(re.findall(r"line$", text, re.M))
print(re.findall(r"second", text, re.IGNORECASE))
print(re.search(r"a.b", "a\nb") is None, re.search(r"a.b", "a\nb", re.DOTALL) is not None)
pat = re.compile(r"""
    (\d{3})   # area
    -(\d{4})  # number
""", re.VERBOSE)
print(pat.findall("555-1234 and 777-9999"))
```

## Compile when reusing

`re.compile` returns a pattern object with the same methods; the module functions also cache
recent patterns, so compiling mainly buys clarity and the ability to pass `pos`/`endpos`.

```python run
import re
WORD = re.compile(r"[A-Za-z]+")
print(WORD.findall("It's 9 o'clock"))
print(WORD.search("123 abc", 0).group(), WORD.match("abc", 1).group())
print(WORD.pattern, WORD.flags & re.IGNORECASE)
```

## Exercise 1: validate identifiers

Return `True` if `s` is a valid Python-style identifier: starts with a letter or underscore,
followed by letters, digits or underscores, and must match the entire string.

```python exercise id=ident
import re

def is_identifier(s):
    # TODO
    return False

for s in ["name", "_x1", "1abc", "has space", "ok_", ""]:
    print(s.ljust(9), is_identifier(s))
```

```text expect id=ident
name      True
_x1       True
1abc      False
has space False
ok_       True
          False
```

```python solution id=ident
import re

def is_identifier(s):
    return re.fullmatch(r"[A-Za-z_]\w*", s) is not None

for s in ["name", "_x1", "1abc", "has space", "ok_", ""]:
    print(s.ljust(9), is_identifier(s))
```

## Exercise 2: extract hashtags

Return all hashtags (`#` followed by word characters) in lowercase, de-duplicated, in first-seen
order.

```python exercise id=hashtags
import re

def hashtags(text):
    # TODO
    return []

print(hashtags("Love #Python and #python3! #AI #ai #Python"))
```

```text expect id=hashtags
['#python', '#python3', '#ai']
```

```python solution id=hashtags
import re

def hashtags(text):
    tags = (t.lower() for t in re.findall(r"#\w+", text))
    return list(dict.fromkeys(tags))

print(hashtags("Love #Python and #python3! #AI #ai #Python"))
```

## Interview check

- **`re.match` vs `re.search`?**
  > `match` anchors at the start of the string only; `search` scans for the first occurrence anywhere. `fullmatch` requires the entire string to match.
- **Why use raw strings for regex?**
  > So `\d`, `\b` and `\\` are passed literally to the regex engine; in a normal string `"\b"` is a backspace character.
- **What does greedy mean, and how do you make a quantifier lazy?**
  > Greedy quantifiers take the longest match possible and backtrack if needed; appending `?` (`.*?`) makes them take the shortest. A negated character class is often clearer and faster than lazy `.*?`.
- **What does `re.findall` return when the pattern has groups?**
  > A list of group tuples (or just the group string with exactly one group) instead of full matches. Use `finditer` if you need the whole match plus groups.
- **Does `re.compile` make matching faster?**
  > Marginally; the `re` module caches compiled patterns anyway. Compile for readability, reuse across modules, and access to `pos`/`endpos`.
