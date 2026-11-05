---
title: Variables and types
description: Dynamic variables, type constraints, casting and conversion rules, type accelerators, automatic variables and $null.
minutes: 15
objectives:
  - Declare dynamic and type-constrained variables
  - Predict implicit conversion with the left-operand rule
  - Use the important automatic variables and handle $null safely
---

## Explain it like I'm 10

A variable is a named box starting with $. PowerShell lets a box hold any type of thing, but you can also lock it to one type. When two different types meet, the one on the left usually decides how they combine.

Think of labelled boxes. A plain box takes anything. A box marked "numbers only" turns whatever you put in into a number if it can, and complains if it cannot. When you add two things, the first box decides the rules: a number plus text tries to make a number; text plus a number makes longer text.

Tiny example: 1 + "2" gives 3. "1" + 2 gives 12. [int]$age = "10" stores the number 10. $null means "nothing in the box".

PowerShell also fills some boxes itself, such as $PSVersionTable and $_.

Words to know:
- **Variable**: a named value, written with $, like $name.
- **Type**: what kind of value it is, such as int, string or array.
- **Type constraint**: a [type] label that forces a variable's type.
- **Cast**: converting a value to another type.
- **Type accelerator**: a short name like [int] for a longer .NET type.
- **$null**: the "no value" value.
- **Automatic variable**: a variable PowerShell sets for you.

## Variables

A variable is `$name`. Names are case-insensitive, no declaration is needed, and any value of any type can go in.

```powershell run
$x = 10
$X.GetType().Name          # same variable: names are case-insensitive
$x = 'now a string'
$x.GetType().Name
${my var} = 'braces allow odd names'
${my var}
$a, $b, $c = 1, 2, 3       # multiple assignment
"$a $b $c"
$a, $b = $b, $a            # swap
"$a $b"
$first, $rest = 1, 2, 3, 4 # the last variable takes the remainder
"$first | $rest"
```

## Type constraints

Put a type in front of the variable at assignment to **constrain** it: every later assignment is converted to that type, or fails.

```powershell run
[int]$n = '42'      # string converted to int
$n.GetType().Name
$n = 7.6            # converted again: rounds to the nearest integer, 8 (exact halves go to even)
$n
try { $n = 'abc' } catch { 'cannot convert: ' + $_.Exception.GetType().Name }
[int[]]$nums = '1', '2', '3'
($nums | Measure-Object -Sum).Sum
```

Casting is the same syntax on a **value**: `[int]'42'`, `[datetime]'2024-01-31'`, `[xml]$text`, `[version]'1.10.0'`. Casts to `[int]` round half to even (`[int]2.5` is `2`, `[int]3.5` is `4`), unlike C# truncation.

### Type accelerators

Short names for .NET types: `[int]` (Int32), `[long]`, `[double]`, `[decimal]`, `[string]`, `[char]`, `[bool]`, `[datetime]`, `[timespan]`, `[array]`, `[hashtable]`, `[regex]`, `[xml]`, `[pscustomobject]`, `[ordered]`, `[scriptblock]`, `[version]`, `[ipaddress]`, `[mailaddress]`, `[securestring]`, `[pscredential]`.

```powershell run
([version]'1.10.0' -gt [version]'1.9.5')     # proper version comparison
('1.10.0' -gt '1.9.5')                       # string comparison: wrong answer
[timespan]'01:30:00' | ForEach-Object TotalMinutes
[ipaddress]'10.0.0.1' | ForEach-Object AddressFamily
1kb; 1mb; 1gb / 1mb                          # numeric multipliers
0x1F; 1e3
```

## The left operand decides

For binary operators PowerShell converts the **right** operand to the type of the **left** one.

```powershell run
1 + '2'          # int + string -> 3
'1' + 2          # string + int -> '12'
2 * '3'          # 6
'ab' * 3         # string repetition
1 -eq '1.0'      # '1.0' converted to int 1
'1.0' -eq 1      # 1 converted to '1', compared as string
```

## $null and truthiness

Falsy: `$null`, `0`, `''`, `$false`, an empty array `@()`, and an array whose single element is falsy. Everything else (including the string `'False'`, `'0'`, and `@(0, 0)`) is truthy.

**Always put `$null` on the left of a comparison.** If the left side is a collection, `-eq` filters it instead of comparing.

```powershell run
$arr = @(1, $null, 2)
[bool]($arr -eq $null)     # filter returns @($null): one falsy element, so False
[bool]($null -eq $arr)     # scalar comparison: the array is not null
[bool]'False'
[bool]@()
[bool]@(0, 0)
```

## Automatic variables you must know

| Variable | Meaning |
|---|---|
| `$_` / `$PSItem` | Current pipeline object |
| `$null`, `$true`, `$false` | Constants |
| `$args` | Unbound arguments of a simple function or script |
| `$input` | Enumerator of pipeline input (in a function without `process`) |
| `$?` | Did the last command succeed? |
| `$LASTEXITCODE` | Exit code of the last **native** program |
| `$Error` | List of recent errors, newest first |
| `$PSScriptRoot`, `$PSCommandPath` | Folder and path of the running script |
| `$PSBoundParameters` | Parameters actually passed to this function |
| `$Matches` | Captures of the last successful `-match` |
| `$HOME`, `$PWD`, `$PID`, `$Host`, `$PSVersionTable` | Environment info |
| `$env:NAME` | Environment variables (the `Env:` drive) |

```powershell run
$env:DEMO_SETTING = 'blue'
"env says $env:DEMO_SETTING"
Test-Path Env:DEMO_SETTING
cmd /c "exit 3"
$LASTEXITCODE
```

## Exercise: conversions

Predict, then print, each of these lines: `'5' + 5`, `5 + '5'`, `[int]'0x10'`, `[int]4.5`, `[bool]'0'`.

```powershell exercise id=convert
# TODO: output the five expressions in order
```

```text expect id=convert
55
10
16
4
True
```

```powershell solution id=convert
'5' + 5
5 + '5'
[int]'0x10'
[int]4.5
[bool]'0'
```

## Exercise: constrained variable

Declare `[int[]]$ports` from the strings `'80','443','8080'`, add `22` with `+=`, and print the sum and then the type name of the first element.

```powershell exercise id=ports
# TODO
```

```text expect id=ports
8625
Int32
```

```powershell solution id=ports
[int[]]$ports = '80', '443', '8080'
$ports += 22
($ports | Measure-Object -Sum).Sum
$ports[0].GetType().Name
```

## Interview check

**Q: Why should `$null` go on the left in `$null -eq $x`?**
> If `$x` is a collection, `$x -eq $null` is a filter that returns the null elements, whose truthiness depends on the contents. `$null -eq $x` is always a scalar comparison. PSScriptAnalyzer flags the wrong order (`PSPossibleIncorrectComparisonWithNull`).

**Q: What does a type constraint like `[int]$n` do that a cast does not?**
> It sticks to the variable: every later assignment is converted to `int` or throws. A cast converts one value once and the variable stays dynamic.

**Q: What is `'1' + 2` and why?**
> `'12'`. The left operand's type drives the operation, so 2 is converted to a string and concatenated. `1 + '2'` is 3.

**Q: How do `[int]2.5` and `[int]3.5` round?**
> To even (banker's rounding): 2 and 4. Use `[math]::Floor`, `[math]::Truncate` or `[math]::Round(x, [MidpointRounding]::AwayFromZero)` when you need other rules.

**Q: `$?` vs `$LASTEXITCODE`?**
> `$?` is a boolean for the last command, PowerShell or native. `$LASTEXITCODE` holds the integer exit code of the last native executable and is not touched by cmdlets. In CI you check `$LASTEXITCODE` after calling `git`, `npm`, `docker`, etc., or on 7.4+ set `$PSNativeCommandUseErrorActionPreference = $true`.
