---
title: Where-Object, Select-Object and Sort-Object
description: Filtering objects, choosing and computing properties, and sorting by one or more keys, plus filter-left for performance.
minutes: 14
objectives:
  - Filter with Where-Object script blocks and simplified syntax
  - Shape objects with Select-Object and calculated properties
  - Sort by multiple keys and directions
---

## Explain it like I'm 10

Three of the most used pipeline commands are Where-Object (keep only some items), Select-Object (choose or create properties) and Sort-Object (put items in order). Filtering as early as possible makes scripts faster.

Think of sorting a pile of trading cards. First you keep only the cards from one team (Where). Then you write down just the name and score of each (Select). Finally you put them in order from highest score (Sort). It is quicker to throw away other teams' cards before writing anything down.

Tiny example: with players Ana (9), Leo (6) and Mia (8): Where-Object Score -gt 7 keeps Ana and Mia. Select-Object Name gives just their names. Sort-Object Score -Descending puts Ana first.

Select-Object can also create a new, calculated property, such as a score out of 100.

Words to know:
- **Where-Object**: keeps items that pass a test.
- **Select-Object**: picks properties, first or last items, or adds calculated ones.
- **Sort-Object**: orders items by one or more properties.
- **Calculated property**: a new property built from an expression.
- **Filter left**: filtering as early (left) in the pipeline as possible.

## Sample data

Every cell here starts from the same small list of objects, defined in a hidden setup cell:

```powershell
$people = @(
    [pscustomobject]@{ Name = 'Ana';  Dept = 'Eng';   Salary = 120; Age = 34 }
    [pscustomobject]@{ Name = 'Bo';   Dept = 'Sales'; Salary = 80;  Age = 41 }
    [pscustomobject]@{ Name = 'Cy';   Dept = 'Eng';   Salary = 150; Age = 29 }
    [pscustomobject]@{ Name = 'Dee';  Dept = 'Ops';   Salary = 95;  Age = 41 }
    [pscustomobject]@{ Name = 'Eli';  Dept = 'Sales'; Salary = 70;  Age = 25 }
)
```

## Where-Object

```powershell run
$people | Where-Object { $_.Salary -gt 90 } | ForEach-Object Name
'---'
$people | Where-Object Dept -eq 'Sales' | ForEach-Object Name       # simplified syntax (3.0+)
'---'
$people | Where-Object { $_.Dept -eq 'Eng' -and $_.Age -lt 30 } | ForEach-Object Name
```

`$_` (or `$PSItem`) is the current object. The simplified syntax `Where-Object Prop -op Value` handles one comparison; use a script block for anything compound.

The `.Where()` **method** on collections is faster (no pipeline overhead) and has modes: `.Where({...}, 'First')`, `'Last'`, `'Split'`, `'SkipUntil'`, `'Until'`.

```powershell run
$high, $low = $people.Where({ $_.Salary -ge 95 }, 'Split')
'high: ' + ($high.Name -join ',')
'low: ' + ($low.Name -join ',')
$people.Where({ $_.Age -eq 41 }, 'First').Name
```

### Filter left

Filter as early, and as far "left", as possible. `Get-ChildItem -Filter *.log` asks the file system provider to filter; `Get-ChildItem | Where-Object Name -like *.log` fetches every item and filters in PowerShell. The same applies to `Get-ADUser -Filter`, `Get-CimInstance -Filter` and WMI queries, where filtering on the server can be 100x faster.

## Select-Object

```powershell run
$people | Select-Object -First 2 | ForEach-Object Name
$people | Select-Object -Last 1 -ExpandProperty Name
$people | Select-Object -Skip 3 | ForEach-Object Name
($people | Select-Object Dept -Unique | ForEach-Object Dept) -join ','
```

`-Property` creates **new** objects with only those properties (a `Selected.System.Management.Automation.PSCustomObject`). `-ExpandProperty` outputs the property **value** itself, which is what you want when you need a list of strings.

### Calculated properties

A hashtable with `Name` (or `Label`/`n`/`l`) and `Expression` (`e`) adds a computed column:

```powershell run
$people |
    Select-Object Name, @{ Name = 'Monthly'; Expression = { [math]::Round($_.Salary / 12, 2) } } |
    ForEach-Object { '{0}={1}' -f $_.Name, $_.Monthly }
```

## Sort-Object

```powershell run
$people | Sort-Object Salary -Descending | ForEach-Object Name
'---'
$people | Sort-Object Age, Name | ForEach-Object { "$($_.Age) $($_.Name)" }
'---'
$people | Sort-Object @{ Expression = 'Dept'; Descending = $false }, @{ Expression = 'Salary'; Descending = $true } |
    ForEach-Object { "$($_.Dept) $($_.Salary)" }
```

Sorting is case-insensitive for strings by default (`-CaseSensitive` changes that). It is **not guaranteed to be stable**: Windows PowerShell 5.1 can reorder objects whose keys tie, and PowerShell 7 added a `-Stable` switch for when input order must be kept. Portable code adds a tie-breaker key (`Sort-Object Age, Name` above) instead of relying on input order. `-Unique` removes duplicates after sorting. `Sort-Object -Top 3` / `-Bottom 3` exist only in PowerShell 7; on 5.1 you sort then `Select-Object -First 3`.

## Exercise: top earners

Print the names of the two highest-paid people who are **not** in Sales, highest first, one per line.

```powershell exercise id=top-two
# $people is defined in the hidden setup
# TODO: filter, sort, take two, print names
```

```text expect id=top-two
Cy
Ana
```

```powershell solution id=top-two
$people | Where-Object Dept -ne 'Sales' | Sort-Object Salary -Descending | Select-Object -First 2 -ExpandProperty Name
```

## Exercise: calculated property

Print `Name:AgeIn5` for everyone older than 30, sorted by name, using a calculated property called `AgeIn5`.

```powershell exercise id=calc-prop
# TODO
```

```text expect id=calc-prop
Ana:39
Bo:46
Dee:46
```

```powershell solution id=calc-prop
$people | Where-Object Age -gt 30 | Sort-Object Name |
    Select-Object Name, @{ n = 'AgeIn5'; e = { $_.Age + 5 } } |
    ForEach-Object { '{0}:{1}' -f $_.Name, $_.AgeIn5 }
```

## Interview check

**Q: What is "filter left, format right"?**
> Filter as early as possible, ideally in the source cmdlet's own `-Filter`/`-Include`/server-side query, so less data crosses the pipeline; format (`Format-Table`, `Out-String`) only at the very end because it destroys the objects.

**Q: `Select-Object Name` vs `Select-Object -ExpandProperty Name`?**
> The first outputs new objects that have one property `Name`; the second outputs the values (strings). Use `-ExpandProperty` when you need a plain list, e.g. for `-join` or to pass to a parameter expecting strings.

**Q: `Where-Object` vs `.Where()`?**
> `Where-Object` streams and works mid-pipeline. `.Where()` works on an in-memory collection, is noticeably faster, and supports modes like `First` and `Split`. It needs the whole collection in memory.

**Q: How do you sort by two keys in different directions?**
> Pass hashtables: `Sort-Object @{e='Dept';Descending=$false}, @{e='Salary';Descending=$true}`. `-Descending` alone applies to every key.

**Q: What does a calculated property look like?**
> `@{ Name = 'SizeMB'; Expression = { $_.Length / 1MB } }` in `Select-Object`, `Sort-Object` or `Format-Table`. `Expression` can also be a property name string.

```powershell setup
$people = @(
    [pscustomobject]@{ Name = 'Ana';  Dept = 'Eng';   Salary = 120; Age = 34 }
    [pscustomobject]@{ Name = 'Bo';   Dept = 'Sales'; Salary = 80;  Age = 41 }
    [pscustomobject]@{ Name = 'Cy';   Dept = 'Eng';   Salary = 150; Age = 29 }
    [pscustomobject]@{ Name = 'Dee';  Dept = 'Ops';   Salary = 95;  Age = 41 }
    [pscustomobject]@{ Name = 'Eli';  Dept = 'Sales'; Salary = 70;  Age = 25 }
)
```
