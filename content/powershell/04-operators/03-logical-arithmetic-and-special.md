---
title: Logical, arithmetic and special operators
description: -and/-or/-not/-xor, arithmetic and integer division, ranges, assignment operators, grouping, subexpressions, array subexpressions, splatting and the 7-only operators.
minutes: 13
objectives:
  - Use logical operators and short-circuit evaluation
  - Know (), $() and @() and when each is needed
  - Recognise the PowerShell 7 operators and their 5.1 equivalents
---

## Explain it like I'm 10

This lesson collects PowerShell's other operators: logic (and, or, not), maths, number ranges, shortcuts for assigning, the different brackets, splatting, and a few operators only PowerShell 7 has.

Think of a toolbox with many small tools. Logic tools combine yes and no answers. Maths tools add and divide. The range tool makes a row of numbers. Brackets are different kinds of containers. Splatting is packing all your settings into one lunchbox and handing over the box instead of every item.

Tiny example: 1..5 gives 1 2 3 4 5. 7 / 2 gives 3.5, not 3. $x += 1 adds one. @(Get-Thing) always gives an array, even with one item. With $opts = @{ Path = 'a.txt' }, Get-Item @opts passes Path for you.

PowerShell 7 adds ? : for quick if-else, ?? for "use this if empty", and && / ||.

Words to know:
- **-and, -or, -not, -xor**: combine true and false values.
- **Range (..)**: a sequence of whole numbers.
- **( ), $( ), @( )**: group, subexpression, and array subexpression.
- **Splatting**: passing a hashtable or array of parameters with @.
- **Ternary (? :)**: a short if-else expression.
- **Null-coalescing (??)**: use the right side if the left is $null.

## Logical

`-and`, `-or`, `-xor`, `-not` (also `!`). `-and`/`-or` short-circuit.

```powershell run
$true -and $false
$true -or (1 / 0)        # right side never evaluated
-not $true
!$false
$true -xor $true
```

## Arithmetic

```powershell run
7 / 2              # 3.5: division of ints gives a double when needed
[int](7 / 2)       # 4: banker's rounding of 3.5
[math]::Floor(7 / 2)
7 % 3
[math]::Pow(2, 10)
-7 % 3             # sign follows the dividend
5 -band 3; 5 -bor 3; 1 -shl 4
```

## Ranges and assignment

```powershell run
(1..5) -join ','
(5..1) -join ','
$i = 10; $i += 5; $i -= 3; $i *= 2; $i
$s = 'ab'; $s += 'c'; $s
$n = 0; $n++; $n
```

PowerShell 6+ (so every 7.x) adds character ranges (`'a'..'e'`); on 5.1 use `[char[]](97..101)`.

## (), $() and @()

| Syntax | Name | Use |
|---|---|---|
| `( )` | Grouping | Evaluate first; pass a command result as an argument; one pipeline only |
| `$( )` | Subexpression | Several statements; inside double-quoted strings |
| `@( )` | Array subexpression | **Always** produce an array, even for 0 or 1 results |

```powershell run
function One { 'only' }
function None { }
(One).GetType().Name
@(One).GetType().Name
@(One).Count
@(None).Count
$r = None; $null -eq $r
"sum is $(1 + 2; 'and more')"
```

`@()` is the standard defence against "my function returned one item so `.Count` / indexing behaves oddly". (PowerShell 3+ gives scalars a `.Count` of 1, but `[0]` on a string returns its first character.)

## Splatting

Pass a hashtable of parameters with `@name` (not `$name`). Arrays splat positionally.

```powershell run
$params = @{ Path = '.'; Filter = '*.ps1' }
(Get-ChildItem @params).Name
$items = @('a', 'b')
function Show-Two($x, $y) { "x=$x y=$y" }
Show-Two @items
```

Splatting replaces long backtick-continued lines and lets you build parameters conditionally (`if ($Recurse) { $params.Recurse = $true }`). `@PSBoundParameters` forwards all of a function's parameters to another command.

## PowerShell 7-only operators

```powershell
$a = $null ?? 'default'          # null-coalescing
$cfg.Port ??= 8080               # assign if null
$ok ? 'yes' : 'no'               # ternary
${user}?.Name                     # null-conditional member access (braces needed)
npm ci && npm test               # pipeline chain: run second if first succeeded
git pull || Write-Error 'pull failed'
```

Portable equivalents that work on 5.1:

```powershell run
$value = $null
$a = if ($null -ne $value) { $value } else { 'default' }
$a
$ok = $true
$(if ($ok) { 'yes' } else { 'no' })
cmd /c "exit 0"; if ($LASTEXITCODE -eq 0) { 'second step runs' }
```

## Exercise: always an array

`Get-Matches` returns zero, one or many items. Print the count for each call, using `@()` so all three are correct.

```powershell exercise id=atarray
function Get-Matches($n) { if ($n -gt 0) { 1..$n | ForEach-Object { "item$_" } } }
# TODO: print counts for Get-Matches 0, 1 and 3
```

```text expect id=atarray
0
1
3
```

```powershell solution id=atarray
function Get-Matches($n) { if ($n -gt 0) { 1..$n | ForEach-Object { "item$_" } } }
@(Get-Matches 0).Count
@(Get-Matches 1).Count
@(Get-Matches 3).Count
```

## Exercise: splat conditionally

Build a splat for `Get-ChildItem` with `Path='.'` and add `Filter='*.txt'` only when `$OnlyText` is true. Print the names it returns, sorted.

```powershell exercise id=splat
'a.txt', 'b.md' | ForEach-Object { Set-Content -Path $_ -Value x }
$OnlyText = $true
# TODO: $p = @{ Path = '.' }; conditionally add Filter; Get-ChildItem @p
```

```text expect id=splat
a.txt
```

```powershell solution id=splat
'a.txt', 'b.md' | ForEach-Object { Set-Content -Path $_ -Value x }
$OnlyText = $true
$p = @{ Path = '.' }
if ($OnlyText) { $p.Filter = '*.txt' }
Get-ChildItem @p | Sort-Object Name | ForEach-Object Name
```

## Interview check

**Q: What is the difference between `$()` and `@()`?**
> `$()` evaluates statements and returns whatever they output (scalar, array or nothing). `@()` does the same but guarantees an array, so `.Count` and indexing are consistent for 0, 1 or many results.

**Q: What is splatting and why use it?**
> Passing a hashtable (named) or array (positional) of arguments with `@var`. It keeps long calls readable, avoids backtick continuations, lets you add parameters conditionally and forward `@PSBoundParameters`.

**Q: What do `&&` and `||` do and where do they work?**
> Pipeline chain operators (PowerShell 7+): run the right side only if the left succeeded (`&&`) or failed (`||`), based on `$?`. On 5.1 they are a parse error; use `if ($?)` or check `$LASTEXITCODE`.

**Q: Does `-or` short-circuit?**
> Yes; `-and` and `-or` stop as soon as the result is known, so `$x -and $x.Prop` is safe.

**Q: What is `7 / 2` in PowerShell?**
> `3.5`. Integer division promotes to double when there is a remainder. Use `[math]::Floor`, `[math]::Truncate` or `[int][math]::Floor(7/2)` for integer division.
