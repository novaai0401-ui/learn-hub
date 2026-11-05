---
title: Regex groups, named captures and substitution
description: Capturing and non-capturing groups, named groups, backreferences, re.sub with functions, and re.split.
minutes: 12
objectives:
  - Capture with (...), name with (?P<name>...), and skip with (?:...)
  - Use re.sub with backreferences and callables
  - Split text with re.split and keep delimiters
---

## Explain it like I'm 10

Once a regex finds something, you often want only certain parts, like the year from a date, or you want to swap matches for something else. Groups mark the parts to keep; substitution rewrites text using them.

Think of a stencil "____-__-__" that matches a date, with brackets round each blank meaning "remember what was here". Then you write a new sentence from what you remembered, in any order, turning "2024-03-09" into "09/03/2024".

Tiny example: from "due 2024-03-09", group 1 is 2024, group 2 is 03, group 3 is 09; named groups let you ask for "year". Replacing each number in "3 apples, 10 pears" with double itself gives "6 apples, 20 pears". A lookahead peeks ahead without taking: find a number only if " dollars" follows.

Words to know:
- **Group**: brackets that remember the matched part.
- **Named group**: a group referred to by name.
- **Non-capturing group**: (?:...) groups without remembering.
- **Backreference**: \1 means "what group 1 matched".
- **re.sub**: replace matches with text or a function's result.
- **re.split**: cut text wherever the pattern matches.
- **Lookahead / lookbehind**: check what follows / precedes without including it.
- **groupdict**: named groups as a dict.

## Groups

```python run
import re

m = re.search(r"(\d{4})-(\d{2})-(\d{2})", "due 2024-03-09")
print(m.group(0), m.group(1), m.group(2, 3), m.groups())
print(m[1], m.start(1))

m = re.search(r"(?P<year>\d{4})-(?P<month>\d{2})", "2024-03")
print(m.group("year"), m.groupdict())
print(m.group("month"), m["month"])

print(re.findall(r"(?:https?://)(\w+)\.com", "see http://foo.com and https://bar.com"))   # (?:) does not capture
```

## Backreferences

`\1` refers to group 1 inside the pattern; `(?P=name)` for named groups.

```python run
import re
print(re.findall(r"\b(\w+) \1\b", "the the cat sat sat down"))      # repeated words
print(re.search(r"(?P<q>['\"]).*?(?P=q)", "say 'hi' or \"yo\"").group())
```

## re.sub: replace with strings or functions

In the replacement string `\1` / `\g<name>` insert groups. Pass a function to compute the
replacement from each Match.

```python run
import re
print(re.sub(r"(\w+)@(\w+)\.com", r"\2 at \1", "ann@mail.com, bob@site.com"))
print(re.sub(r"(?P<d>\d+)", r"<\g<d>>", "a1b22"))
print(re.sub(r"\s+", " ", "too   many    spaces"))
print(re.sub(r"\d+", lambda m: str(int(m.group()) * 2), "3 apples, 10 pears"))
print(re.sub(r"a", "X", "banana", count=2))
print(re.subn(r"a", "X", "banana"))        # (result, number of replacements)
```

## re.split

```python run
import re
print(re.split(r"[,;]\s*", "a, b;c ,d"))
print(re.split(r"(\d+)", "ab12cd3"))       # capturing group keeps delimiters
print(re.split(r"\s+", "  leading space"))  # leading empty string
print(re.split(r"\s+", "  leading space".strip()))
```

## Lookahead and lookbehind

Zero-width assertions: match a position without consuming characters.

```python run
import re
print(re.findall(r"\d+(?= dollars)", "5 dollars, 7 euros, 9 dollars"))   # followed by
print(re.findall(r"(?<=\$)\d+", "cost $42 or 17"))                         # preceded by
print(re.findall(r"\b\w+\b(?!\.)", "a.b c"))                               # not followed by
print(re.sub(r"(?<=\d)(?=(\d{3})+$)", ",", "1234567"))                     # thousands grouping
```

## Exercise 1: reformat dates

Convert every `YYYY-MM-DD` to `DD/MM/YYYY` using named groups and `re.sub`.

```python exercise id=dates
import re

def reformat(text):
    # TODO
    return text

print(reformat("from 2024-01-05 to 2024-12-31"))
```

```text expect id=dates
from 05/01/2024 to 31/12/2024
```

```python solution id=dates
import re

def reformat(text):
    return re.sub(r"(?P<y>\d{4})-(?P<m>\d{2})-(?P<d>\d{2})", r"\g<d>/\g<m>/\g<y>", text)

print(reformat("from 2024-01-05 to 2024-12-31"))
```

## Exercise 2: parse log lines

Each line is `LEVEL [module] message`. Use one compiled pattern with named groups and
`groupdict()`; print `module: message` only for `ERROR` lines.

```python exercise id=logs
import re

LOG = re.compile(r"TODO")
lines = [
    "INFO [db] connected",
    "ERROR [api] timeout after 30s",
    "WARN [db] slow query",
    "ERROR [db] connection lost",
]
for line in lines:
    # TODO
    pass
```

```text expect id=logs
api: timeout after 30s
db: connection lost
```

```python solution id=logs
import re

LOG = re.compile(r"(?P<level>\w+) \[(?P<module>\w+)\] (?P<msg>.*)")
lines = [
    "INFO [db] connected",
    "ERROR [api] timeout after 30s",
    "WARN [db] slow query",
    "ERROR [db] connection lost",
]
for line in lines:
    d = LOG.fullmatch(line).groupdict()
    if d["level"] == "ERROR":
        print(f"{d['module']}: {d['msg']}")
```

## Exercise 3: camelCase to snake_case

Use `re.sub` with a function or a backreference to insert underscores before capitals and
lowercase the result.

```python exercise id=snake
import re

def to_snake(name):
    # TODO
    return name

print(to_snake("camelCaseName"))
print(to_snake("HTTPServerError"))
print(to_snake("already_snake"))
```

```text expect id=snake
camel_case_name
http_server_error
already_snake
```

```python solution id=snake
import re

def to_snake(name):
    s = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1_\2", name)   # HTTPServer -> HTTP_Server
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", s)          # camelCase -> camel_Case
    return s.lower()

print(to_snake("camelCaseName"))
print(to_snake("HTTPServerError"))
print(to_snake("already_snake"))
```

## Interview check

- **Capturing vs non-capturing group?**
  > `(...)` records the matched text for `group()`, `findall`, backreferences. `(?:...)` only groups for quantifiers/alternation without recording, which keeps `findall` output clean and is slightly faster.
- **How do you refer to a group in a replacement string?**
  > `\1` or `\g<1>` by number, `\g<name>` by name. Use `\g<1>` when a digit follows to avoid ambiguity (`\10`).
- **When would you pass a function to `re.sub`?**
  > When the replacement depends on computation (case changes, arithmetic, lookups); the function receives each Match and returns the replacement string.
- **What is a lookahead?**
  > A zero-width assertion `(?=...)` / `(?!...)` that checks what follows without consuming it; lookbehind `(?<=...)` checks what precedes. Useful for conditions that should not be part of the match.
- **How does `re.split` behave with a capturing group?**
  > The captured delimiters are included in the result list between the pieces.
