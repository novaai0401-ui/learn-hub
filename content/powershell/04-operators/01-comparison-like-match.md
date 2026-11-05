---
title: Comparison, -like and -match
description: Comparison operators, case sensitivity, wildcard matching, regex matching with $Matches, and how operators behave on collections.
minutes: 14
objectives:
  - Use -eq/-ne/-gt/-lt/-ge/-le and their case-sensitive forms
  - Choose -like (wildcards) or -match (regex)
  - Predict scalar vs collection results
---

## Explain it like I'm 10

PowerShell compares values with words like -eq (equals) and -gt (greater than) instead of symbols. -like matches simple wildcard patterns, and -match uses regular expressions. By default, comparisons ignore upper and lower case.

Think of a games referee with different rule books. -eq asks "exactly the same?". -like asks "does it fit this simple stencil, like starts with A?". -match asks "can you find this detailed pattern anywhere inside?". When you hand the referee a whole team instead of one player, the referee returns the players who pass, not a yes or no.

Tiny example: 'Apple' -eq 'apple' is True. 'Apple' -like 'A*' is True. 'order-42' -match '\d+' is True and $Matches[0] is 42. 1,2,3 -gt 1 returns 2 and 3.

Words to know:
- **Comparison operator**: -eq, -ne, -gt, -lt, -ge, -le.
- **Case-insensitive**: treating A and a the same; add c, like -ceq, to make it strict.
- **Wildcard**: \* for anything, ? for one character.
- **Regular expression**: a pattern language for text.
- **$Matches**: a hashtable with the parts found by -match.
- **Collection operand**: an array on the left, which turns a test into a filter.

## Comparison operators

PowerShell uses words, not symbols, because `>` and `<` are redirection.

| Operator | Meaning | Case-sensitive | Explicitly insensitive |
|---|---|---|---|
| `-eq` / `-ne` | equal / not equal | `-ceq` / `-cne` | `-ieq` / `-ine` |
| `-gt` `-ge` `-lt` `-le` | ordering | `-cgt` ... | `-igt` ... |
| `-like` / `-notlike` | wildcard `*`, `?`, `[a-c]` | `-clike` | `-ilike` |
| `-match` / `-notmatch` | regex | `-cmatch` | `-imatch` |
| `-is` / `-isnot` | type test | | |

String comparisons are **case-insensitive by default**.

```powershell run
'Apple' -eq 'apple'
'Apple' -ceq 'apple'
'b' -gt 'A'
10 -gt 9
'10' -gt '9'         # string compare: '1' < '9'
42 -is [int]
'42' -is [int]
```

## -like: wildcards, whole string

`-like` must match the **whole** string, so you usually need `*` at the ends.

```powershell run
'report-2024.csv' -like '*.csv'
'report-2024.csv' -like 'report'
'report-2024.csv' -like 'report*'
'b7' -like '[a-c]?'
'file[1].txt' -like 'file`[1`].txt'      # escape brackets with backtick
[WildcardPattern]::Escape('file[1].txt')
```

## -match: regex, anywhere in the string

`-match` uses .NET regex, matches **anywhere** unless anchored with `^`/`$`, and fills the automatic `$Matches` hashtable on a scalar match.

```powershell run
'Error 404 at /api' -match '\d{3}'
$Matches[0]
'user=ada; id=17' -match 'user=(?<user>\w+); id=(?<id>\d+)'
"$($Matches.user) $($Matches.id)"
'ABC' -match 'abc'
'ABC' -cmatch 'abc'
```

`$Matches` is **not** cleared by a failed match; it keeps the previous value. Always use it inside `if ($x -match ...) { }`.

## Operators on collections

If the **left** operand is a collection, comparison operators act as **filters** and return the matching elements, not `$true`/`$false`.

```powershell run
$codes = 200, 404, 500, 201
($codes -ge 400) -join ','
($codes -eq 404) -join ','
('a.log', 'b.txt', 'c.log' -like '*.log') -join ','
('x1', 'y2', 'x3' -match '^x') -join ','
@() -eq 1        # empty result, not $false
```

Because of this, `if ($list -eq 'x')` is truthy whenever one element matches (unless the match is falsy like `0` or `''`); use `-contains` (next lesson) for membership.

## Exercise: classify filenames

For each name print `name: csv` if it ends with `.csv` (any case), `name: log` if it matches the regex `^app-\d+\.log$`, else `name: other`.

```powershell exercise id=classify
$names = 'data.CSV', 'app-12.log', 'app-x.log', 'notes.txt'
foreach ($n in $names) {
    # TODO
}
```

```text expect id=classify
data.CSV: csv
app-12.log: log
app-x.log: other
notes.txt: other
```

```powershell solution id=classify
$names = 'data.CSV', 'app-12.log', 'app-x.log', 'notes.txt'
foreach ($n in $names) {
    if ($n -like '*.csv') { "${n}: csv" }
    elseif ($n -match '^app-\d+\.log$') { "${n}: log" }
    else { "${n}: other" }
}
```

## Exercise: named captures

Extract the level and the duration in ms from each log line with one `-match` using named groups, and print `LEVEL ms`. Skip lines that do not match.

```powershell exercise id=captures
$lines = '[INFO] took 12ms', 'garbage', '[WARN] took 340ms'
# TODO
```

```text expect id=captures
INFO 12
WARN 340
```

```powershell solution id=captures
$lines = '[INFO] took 12ms', 'garbage', '[WARN] took 340ms'
foreach ($l in $lines) {
    if ($l -match '^\[(?<lvl>\w+)\] took (?<ms>\d+)ms$') { "$($Matches.lvl) $($Matches.ms)" }
}
```

## Interview check

**Q: Why does PowerShell use `-gt` instead of `>`?**
> `>` and `<` are redirection operators in a shell, so comparison needs word operators.

**Q: `-like` vs `-match`?**
> `-like` uses wildcards and must match the whole string; `-match` uses .NET regex, matches anywhere unless anchored, and fills `$Matches`. Both are case-insensitive unless you use `-clike`/`-cmatch`.

**Q: What does `1, 2, 3 -gt 1` return?**
> The array `2, 3`. With a collection on the left, comparison operators filter. With a scalar on the left they return a boolean.

**Q: When is `$Matches` populated and when is it stale?**
> After a successful `-match` with a scalar left operand (and `switch -regex`). A failed match does not reset it, and collection matches do not set it, so only read it in the success branch.

**Q: How do you match a literal `[` with `-like`?**
> Escape with backtick (`` `[ ``) or build the pattern with `[WildcardPattern]::Escape()`. Many cmdlets have `-LiteralPath` for the same reason.
