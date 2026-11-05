---
title: -contains/-in, -split, -join and -replace
description: Membership tests, splitting and joining strings, regex replace with capture groups, and the operators that trip people up.
minutes: 14
objectives:
  - Test membership with -contains and -in
  - Split and join with literal and regex separators
  - Replace with capture groups and escape safely
---

## Explain it like I'm 10

These operators work with lists and text: -contains and -in check whether a list holds a value, -split breaks text into pieces, -join glues pieces together, and -replace swaps text using a pattern.

Think of a bag of marbles. -contains asks "is the red marble in the bag?". -split is cutting a string of beads at every knot. -join is threading beads back onto one string. -replace is swapping every blue bead for a green one.

Tiny example: 'a','b','c' -contains 'b' is True. 'a,b,c' -split ',' gives a, b and c. 'a','b' -join '-' gives a-b. 'cat' -replace 'c','b' gives bat.

A trap: -split and -replace use regular expressions, so a dot means "any character" unless you escape it. And -contains checks whole items, not letters inside text.

Words to know:
- **-contains / -in**: check if a list includes a value, from either side.
- **-split**: break a string into an array using a pattern.
- **-join**: combine an array into one string.
- **-replace**: find and replace with a regex.
- **Capture group**: part of a pattern in ( ) that you can reuse, like $1.
- **Escape**: make a special character mean itself.

## -contains and -in

`-contains` asks "does this **collection** contain this exact **value**?" `-in` is the same with the operands reversed (3.0+). Both test whole-element equality, case-insensitive; they are not substring checks.

```powershell run
$allowed = 'dev', 'test', 'prod'
$allowed -contains 'PROD'
'prod' -in $allowed
'pro' -in $allowed
'production' -contains 'prod'     # a string is not a collection: whole-value comparison
$allowed -ccontains 'PROD'
'staging' -notin $allowed
```

Substring checks are `-like '*x*'`, `-match 'x'` or `.Contains('x')` (case-sensitive).

## -split

Binary `-split` uses a **regex** by default and is case-insensitive. Unary `-split` splits on whitespace.

```powershell run
('a,b,,c' -split ',') -join '|'
('a.b.c' -split '.').Count                  # '.' is regex "any char": 6 empty strings
('a.b.c' -split '\.') -join '|'
('a.b.c' -split '.', 0, 'SimpleMatch') -join '|'
('k=v=w' -split '=', 2) -join '|'           # max 2 parts
(-split '  one   two three ') -join '|'
('a1b22c' -split '(\d+)') -join '|'          # capture groups are kept
```

`.Split()` (the .NET method) splits on characters, not regex, and is case-sensitive. `'a.b'.Split('.')` works; `'a::b'.Split('::')` behaves differently on .NET Framework (splits on each `:`) than on modern .NET (uses the string overload), which is a 5.1 vs 7 gotcha. Prefer `-split` for portable code.

## -join

```powershell run
1..5 -join ','
-join ('a', 'b', 'c')                     # unary: no separator
(Get-ChildItem -Filter *.ps1).Name -join ';'
```

## -replace

`-replace` is a **regex** replace, case-insensitive, replacing all matches. In the replacement, `$1`, `${name}` refer to captures, so use **single quotes** around the replacement or PowerShell will expand `$1` as a variable first.

```powershell run
'2024-07-04' -replace '(\d+)-(\d+)-(\d+)', '$3/$2/$1'
'Hello World' -replace 'o', '0'
'Hello World' -creplace 'h', 'J'
'a.b.c' -replace '\.', '-'
'a.b.c' -replace [regex]::Escape('.'), '_'
'  too   many   spaces ' -replace '\s+', ' ' -replace '^ | $', ''
'price: 5' -replace '\d+', '$$10'          # $$ is a literal dollar
```

PowerShell 7 also accepts a **script block** as the replacement (`'a1' -replace '\d', { [int]$_.Value * 2 }`). On 5.1 use `[regex]::Replace($s, $pattern, { param($m) ... })`, which works on both:

```powershell run
[regex]::Replace('a1 b2 c3', '\d', { param($m) [int]$m.Value * 10 })
```

`.Replace()` (the .NET method) is a literal, case-sensitive replace and faster when you do not need regex.

## Exercise: parse a connection string

Split the connection string into key/value pairs, then print the keys in alphabetical order as `key -> value`.

```powershell exercise id=connstr
$cs = 'Server=db1;Database=shop;User=app'
# TODO: -split on ';' then on '=' (max 2 parts)
```

```text expect id=connstr
Database -> shop
Server -> db1
User -> app
```

```powershell solution id=connstr
$cs = 'Server=db1;Database=shop;User=app'
$pairs = foreach ($p in $cs -split ';') { $k, $v = $p -split '=', 2; [pscustomobject]@{ K = $k; V = $v } }
$pairs | Sort-Object K | ForEach-Object { "$($_.K) -> $($_.V)" }
```

## Exercise: mask secrets

Replace every value of `password=...` or `token=...` (up to the next `&` or end) with `***`, keeping the key. Case-insensitive.

```powershell exercise id=mask
$url = 'https://x/api?user=ada&Password=s3cr3t&TOKEN=abc123&page=2'
# TODO: one -replace with a capture group for the key
```

```text expect id=mask
https://x/api?user=ada&Password=***&TOKEN=***&page=2
```

```powershell solution id=mask
$url = 'https://x/api?user=ada&Password=s3cr3t&TOKEN=abc123&page=2'
$url -replace '(password|token)=[^&]*', '$1=***'
```

## Exercise: allow-list

Print each requested environment followed by `ok` or `denied`, using `-in`.

```powershell exercise id=allow
$allowed = 'dev', 'test'
$requests = 'DEV', 'prod', 'test'
# TODO
```

```text expect id=allow
DEV ok
prod denied
test ok
```

```powershell solution id=allow
$allowed = 'dev', 'test'
$requests = 'DEV', 'prod', 'test'
foreach ($r in $requests) { if ($r -in $allowed) { "$r ok" } else { "$r denied" } }
```

## Interview check

**Q: Why is `'production' -contains 'prod'` false?**
> `-contains` tests whether a collection has an element equal to the value. A scalar string is treated as a one-element collection, and `'production' -eq 'prod'` is false. For substrings use `-like '*prod*'` or `-match`.

**Q: Why does `'a.b' -split '.'` give empty strings?**
> `-split` takes a regex and `.` matches any character, so every character is a separator. Escape it (`'\.'`), use `[regex]::Escape`, or pass the `SimpleMatch` option.

**Q: Why single quotes in `-replace '(\w+)', '$1'`?**
> In double quotes PowerShell would expand `$1` as a (usually empty) variable before the regex engine sees it. Single quotes keep `$1` for the regex replacement syntax.

**Q: `-replace` vs `.Replace()`?**
> `-replace` is regex, case-insensitive by default, supports captures. `.Replace()` is literal and case-sensitive (on .NET Framework there is no case-insensitive overload). Use `.Replace()` for speed and literal text.

**Q: How do you split into at most two parts?**
> `$k, $v = $s -split '=', 2`. The max-substrings argument keeps any further separators in the last part.
