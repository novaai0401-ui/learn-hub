---
title: Group-Object, Measure-Object and ForEach-Object
description: Aggregating objects, counting and summing, and transforming each object, plus foreach statement vs ForEach-Object vs .ForEach().
minutes: 14
objectives:
  - Group and count with Group-Object
  - Sum, average, min and max with Measure-Object
  - Choose between ForEach-Object, foreach and .ForEach()
---

## Explain it like I'm 10

Once objects are flowing, you often want to group them, count or total them, or change each one. This lesson covers Group-Object, Measure-Object and the three different ways to loop over items.

Think of a class bake sale. You group the cakes by flavour (Group), count how many and add up the money (Measure), and put a price sticker on each cake (ForEach).

Tiny example: three sales: chocolate 2, lemon 3, chocolate 4. Group-Object Flavour gives chocolate with 2 items and lemon with 1. Measure-Object Price -Sum gives 9. ForEach-Object { $_.Price * 2 } gives 4, 6 and 8.

The foreach statement, the ForEach-Object command and the .ForEach() method all loop, but they differ in speed, memory and how they handle the pipeline.

Words to know:
- **Group-Object**: puts items into groups sharing a property value.
- **Measure-Object**: counts and computes sum, average, minimum and maximum.
- **ForEach-Object**: runs a block for each pipeline item.
- **$\_ / $PSItem**: the current item inside a pipeline block.
- **foreach statement**: a language loop over a collection already in memory.
- **.ForEach()**: a method on collections that loops too.

The hidden setup defines the same `$people` list as the previous lesson (Ana/Eng/120/34, Bo/Sales/80/41, Cy/Eng/150/29, Dee/Ops/95/41, Eli/Sales/70/25).

## Group-Object

`Group-Object` returns `GroupInfo` objects with `Name`, `Count` and `Group` (the members).

```powershell run
$people | Group-Object Dept | Sort-Object Name | ForEach-Object {
    '{0}: {1} ({2})' -f $_.Name, $_.Count, ($_.Group.Name -join ',')
}
```

`-NoElement` drops the members (cheaper), and `-AsHashTable -AsString` gives a lookup table keyed by the group value:

```powershell run
$byDept = $people | Group-Object Dept -AsHashTable -AsString
$byDept['Eng'].Name -join ','
$byDept.Keys | Sort-Object
```

Group by a computed value with a script block:

```powershell run
$people | Group-Object { if ($_.Age -ge 40) { '40+' } else { 'under 40' } } | Sort-Object Name |
    ForEach-Object { "$($_.Name)=$($_.Count)" }
```

## Measure-Object

```powershell run
$m = $people | Measure-Object Salary -Sum -Average -Maximum -Minimum
"count=$($m.Count) sum=$($m.Sum) avg=$($m.Average) min=$($m.Minimum) max=$($m.Maximum)"
('one two three', 'four' | Measure-Object -Word).Words
```

`Measure-Object` also counts `-Line`, `-Word`, `-Character` for text. On PowerShell 7 it adds `-StandardDeviation` and `-AllStats`.

## Three ways to loop over a collection

| | `ForEach-Object` (cmdlet) | `foreach ($x in $c)` (statement) | `$c.ForEach({...})` (method) |
|---|---|---|---|
| Streams | Yes, one at a time | No, needs the whole collection | No |
| Speed | Slowest (script block per item) | Fastest | Middle |
| Mid-pipeline | Yes | No (but can be wrapped in `$(...)`) | No |
| Variable | `$_` | `$x` | `$_` |
| `begin`/`end` | `-Begin`/`-End` | n/a | n/a |

Alias trap: `foreach` at the **start of a statement** is the keyword; after a pipe `|` it is the alias for `ForEach-Object`.

```powershell run
1..3 | ForEach-Object -Begin { $t = 0 } -Process { $t += $_ } -End { "total $t" }
foreach ($p in $people) { if ($p.Age -lt 30) { $p.Name } }
$people.ForEach({ $_.Name.ToUpper() }) -join ' '
$people | ForEach-Object Name | Select-Object -First 2
```

`ForEach-Object Name` (member-access form) reads a property or calls a method: `'a','b' | ForEach-Object ToUpper`. **Member enumeration** (`$people.Name`) does the same on a whole collection without a loop.

## Exercise: payroll per department

Print each department with its total salary, highest total first, as `Dept total`.

```powershell exercise id=dept-totals
# TODO: group by Dept, sum Salary per group, sort desc
```

```text expect id=dept-totals
Eng 270
Sales 150
Ops 95
```

```powershell solution id=dept-totals
$people | Group-Object Dept | ForEach-Object {
    [pscustomobject]@{ Dept = $_.Name; Total = ($_.Group | Measure-Object Salary -Sum).Sum }
} | Sort-Object Total -Descending | ForEach-Object { "$($_.Dept) $($_.Total)" }
```

## Exercise: word frequency

Count words in the text (case-insensitive), and print the top three as `word count`, most frequent first, ties broken alphabetically.

```powershell exercise id=word-freq
$text = 'the cat and the hat and THE bat'
# TODO
```

```text expect id=word-freq
the 3
and 2
bat 1
```

```powershell solution id=word-freq
$text = 'the cat and the hat and THE bat'
$text.ToLower() -split '\s+' | Group-Object |
    Sort-Object @{ e = 'Count'; Descending = $true }, @{ e = 'Name'; Descending = $false } |
    Select-Object -First 3 | ForEach-Object { "$($_.Name) $($_.Count)" }
```

## Interview check

**Q: What does Group-Object return?**
> `GroupInfo` objects with `Name` (the key as a string), `Values`, `Count` and `Group` (the members). `-NoElement` omits `Group`; `-AsHashTable` returns a hashtable keyed by the value (add `-AsString` for string keys).

**Q: foreach statement vs ForEach-Object?**
> The statement loads the whole collection first and is fastest; the cmdlet streams one object at a time, works mid-pipeline and keeps memory flat, at a per-item script-block cost. In large data loops the statement can be several times faster.

**Q: What is member enumeration?**
> Accessing a property or method on a collection applies it to every element: `(Get-Process).Name` returns all names. It was added in PowerShell 3. It fails quietly (returns `$null`s) if the elements lack the member.

**Q: How do you get sum and average of a property?**
> `$x | Measure-Object Prop -Sum -Average` and read `.Sum`/`.Average`. Objects missing the property are skipped, and a value that cannot be converted to a number raises a non-terminating error, so clean mixed data first.

**Q: How would you count lines matching a pattern in a big log without loading it all?**
> Stream it: `Get-Content big.log -ReadCount 1000 | ForEach-Object { $_ -match 'ERROR' } ...` or simply `(Select-String -Path big.log -Pattern ERROR).Count`, which streams the file. `Get-Content -Raw` would load the whole file into memory.

```powershell setup
$people = @(
    [pscustomobject]@{ Name = 'Ana';  Dept = 'Eng';   Salary = 120; Age = 34 }
    [pscustomobject]@{ Name = 'Bo';   Dept = 'Sales'; Salary = 80;  Age = 41 }
    [pscustomobject]@{ Name = 'Cy';   Dept = 'Eng';   Salary = 150; Age = 29 }
    [pscustomobject]@{ Name = 'Dee';  Dept = 'Ops';   Salary = 95;  Age = 41 }
    [pscustomobject]@{ Name = 'Eli';  Dept = 'Sales'; Salary = 70;  Age = 25 }
)
```
