---
title: The -f format operator and output to text
description: Composite formatting with -f, number and date format strings, alignment, culture, and turning objects into strings safely.
minutes: 12
objectives:
  - Format numbers, dates and padding with -f
  - Know when culture affects output
  - Convert objects to text with Out-String and -join
---

## Explain it like I'm 10

The -f operator builds text from a template with numbered slots. You can also tell each slot how to show a number or date, how wide it should be, and how to line up.

Think of a fill-in-the-blanks worksheet: "Hello {0}, you scored {1} points." You hand in a list of answers and each blank is filled in order. You can also write "show this as money" or "make this 5 letters wide" next to a blank.

Tiny example: '{0} scored {1:F1}' -f 'Ana', 9.26 gives Ana scored 9.3. '{0,5}' -f 42 pads 42 to five characters. '{0:yyyy-MM-dd}' -f (Get-Date) gives a date like 2026-11-05.

Different countries write numbers and dates differently, so the "culture" setting can change the output.

Words to know:
- **Composite formatting**: a template with {0}, {1} slots.
- **Format string**: a code like N2 (number with 2 decimals) or yyyy (year).
- **Alignment**: padding a value to a width, left or right.
- **Culture**: regional settings for numbers, dates and currency.
- **ToString()**: the method that turns any object into text.

## Composite formatting

`'template' -f args` is .NET `String.Format`. Placeholders are `{index[,alignment][:format]}`.

```powershell run
'{0} has {1} items' -f 'cart', 3
'{1}-{0}-{1}' -f 'a', 'b'                 # reuse and reorder
'[{0,8}]' -f 'right'                      # right-align in 8
'[{0,-8}]' -f 'left'                      # left-align in 8
'{0:D5}' -f 42                            # zero-pad integer
'{0:F2}' -f 3.14159                       # fixed 2 decimals
'{0:X}  {0:x4}' -f 255                    # hex
'{0:0.0}' -f 2.25                         # custom pattern
'{0:yyyy-MM-dd HH:mm}' -f [datetime]'2024-07-04 09:05'
'{{literal braces}} {0}' -f 'ok'
```

Two traps:

1. `-f` binds tighter than you think in commands. `Write-Output '{0}' -f 1` is parsed in command mode, so `-f` is treated as a parameter name and fails with "A parameter cannot be found that matches parameter name 'f'". Wrap it: `Write-Output ('{0}' -f 1)`.
2. If the right side is an array, it is spread across placeholders: `'{0} {1}' -f @('a','b')` works; `'{0}' -f $arr` shows only the first element.

### Culture

`N`, `C`, `P` and date names follow the current culture (`Get-Culture`). `'{0:N0}' -f 1234567` is `1,234,567` in en-US, `12,34,567` in en-IN and `1.234.567` in de-DE. For machine-readable output (logs, CSV, JSON), use invariant culture:

```powershell run
$n = 1234.5
$n.ToString('F2', [cultureinfo]::InvariantCulture)
[string]::Format([cultureinfo]::InvariantCulture, '{0:0.00}', $n)
([datetime]'2024-07-04').ToString('o', [cultureinfo]::InvariantCulture).Substring(0, 19)
```

PowerShell's own casts and string expansion (`"$n"`, `[double]'1.5'`) always use the invariant culture, which is why scripts behave the same everywhere; `-f` and `.ToString()` without arguments do not.

## Building a report line

```powershell run
$rows = @(
    @{ Svc = 'api';   Ms = 12.345; Ok = $true }
    @{ Svc = 'db';    Ms = 140.5;  Ok = $false }
    @{ Svc = 'cache'; Ms = 0.8;    Ok = $true }
)
foreach ($r in $rows) { '{0,-6}|{1,8:F1}|{2}' -f $r.Svc, $r.Ms, $(if ($r.Ok) { 'UP' } else { 'DOWN' }) }
```

## Objects to text

| Tool | Result |
|---|---|
| `"$obj"` / `[string]$obj` | `.ToString()` of the object (for pscustomobject `@{a=1; b=2}`) |
| `$obj | Out-String` | The formatted table/list text exactly as the console shows it (width-dependent) |
| `-join`, `-f` | Text you control; best for logs and tests |
| `ConvertTo-Json -Compress`, `ConvertTo-Csv` | Structured text |

Never parse `Out-String` output in automation; table widths depend on the console. In this track's cells, output is always built with `-f` or `-join` for that reason.

## Exercise: aligned table

Print each server as name left-aligned in 8, then CPU right-aligned in 5 with one decimal, then `%`, separated by nothing else.

```powershell exercise id=align
$servers = @(@{ N = 'web01'; C = 7.26 }, @{ N = 'db'; C = 93.5 })
# TODO: '{0,-8}{1,5:F1}%'
```

```text expect id=align
web01     7.3%
db       93.5%
```

```powershell solution id=align
$servers = @(@{ N = 'web01'; C = 7.26 }, @{ N = 'db'; C = 93.5 })
foreach ($s in $servers) { '{0,-8}{1,5:F1}%' -f $s.N, $s.C }
```

Format strings round for display only; the value is unchanged. `[math]::Round()` uses banker's rounding by default (`[math]::Round(2.5)` is 2), which interviewers like to ask about.

## Exercise: build version tag

Print `v01.002.0003-rc` from `$major = 1; $minor = 2; $patch = 3` with one `-f`.

```powershell exercise id=vtag
$major = 1; $minor = 2; $patch = 3
# TODO
```

```text expect id=vtag
v01.002.0003-rc
```

```powershell solution id=vtag
$major = 1; $minor = 2; $patch = 3
'v{0:D2}.{1:D3}.{2:D4}-rc' -f $major, $minor, $patch
```

## Interview check

**Q: What does `{1,-10:F2}` mean?**
> Argument index 1, left-aligned in a 10-character field, formatted fixed-point with 2 decimals.

**Q: Why does `Write-Output '{0}' -f 5` fail or misbehave?**
> In command mode `-f` is parsed as a parameter name of `Write-Output`, which has no such parameter, so the call fails. Wrap the expression in parentheses.

**Q: Does `-f` depend on the machine's culture?**
> Yes, for `N`, `C`, `P`, `D` on dates and month names. PowerShell's own conversions (casts, string expansion) use the invariant culture. For stable machine output, pass `[cultureinfo]::InvariantCulture` to `ToString` or `String.Format`.

**Q: Why not use `Out-String` to produce text for comparison?**
> It renders the formatting system's view, which depends on console width and format data, and pads columns. Build strings explicitly or compare objects/properties instead.

**Q: How do you write a literal brace with -f?**
> Double it: `'{{' -f $x` gives `{`.
