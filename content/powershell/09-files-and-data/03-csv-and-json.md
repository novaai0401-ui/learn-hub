---
title: CSV and JSON
description: Import-Csv/Export-Csv and ConvertFrom/To-Csv, ConvertTo-Json depth and -Compress, ConvertFrom-Json objects vs hashtables, and the version differences that bite.
minutes: 15
objectives:
  - Round-trip CSV data as objects
  - Serialise and parse JSON with the right depth
  - Know the 5.1 vs 7 JSON differences
---

## Explain it like I'm 10

CSV and JSON are two popular formats for storing data as text. PowerShell can turn objects into CSV or JSON and back again, so you can save data, share it, or call web APIs easily.

Think of two ways to write down a class list. CSV is a simple table: a header row, then one line per student with commas between columns. JSON is like nested labelled boxes: a student box holding a name and a box of hobbies.

Tiny example: a CSV with "Name,Age" then "Ana,10". Import-Csv gives an object with Name Ana and Age "10" (text, not a number). Converting an object to JSON gives {"Name":"Ana","Age":10}. ConvertTo-Json only goes 2 levels deep by default and squashes deeper boxes into plain text (silently on 5.1, with a warning on 7), so pass -Depth.

Words to know:
- **CSV**: comma-separated values, a table as text.
- **JSON**: JavaScript Object Notation, nested data as text.
- **Import-Csv / Export-Csv**: read and write CSV files as objects.
- **ConvertTo-Json / ConvertFrom-Json**: turn objects into JSON and back.
- **-Depth**: how many nested levels ConvertTo-Json writes.
- **-Compress**: write JSON on one line.
- **-AsHashtable**: read JSON into hashtables instead of objects.

## CSV

`Import-Csv` / `ConvertFrom-Csv` turn each row into a `PSCustomObject` whose properties are the header names. **Every value is a string**; cast when you compute.

```powershell run
@'
name,dept,salary
Ana,Eng,120
Bo,Sales,80
Cy,Eng,150
'@ | Set-Content people.csv
$rows = Import-Csv people.csv
$rows.Count
$rows[0].salary.GetType().Name
($rows | Sort-Object { [int]$_.salary } -Descending | Select-Object -First 1).name
($rows | Measure-Object salary -Sum).Sum           # Measure-Object converts strings for you
$rows | Where-Object dept -eq Eng | Select-Object name, @{ n = 'bonus'; e = { [int]$_.salary * 0.1 } } |
    Export-Csv bonus.csv -NoTypeInformation
Get-Content bonus.csv
```

* Always pass `-NoTypeInformation` on 5.1 (it otherwise writes a `#TYPE` first line). PowerShell 7 makes it the default.
* `-Delimiter ';'` for European Excel files, `-UseCulture` to use the list separator of the current culture.
* `-Header a,b,c` supplies headers for files without a header row.
* 7 adds `-UseQuotes AsNeeded` and `-QuoteFields`; 5.1 always quotes every field.
* Export only flat objects: nested arrays become `System.Object[]`. Flatten with calculated properties (`@{n='Tags'; e={ $_.Tags -join ';' }}`).

## JSON: ConvertTo-Json

```powershell run
$svc = [ordered]@{
    name     = 'api'
    replicas = 3
    ports    = @(80, 443)
    probe    = [ordered]@{ path = '/health'; timeout = 5 }   # nested [ordered] too: plain @{} key order is not stable across runs on 7
}
$svc | ConvertTo-Json -Compress
'---'
$deep = @{ a = @{ b = @{ c = @{ d = 1 } } } }
$deep | ConvertTo-Json -Compress -WarningAction SilentlyContinue
$deep | ConvertTo-Json -Compress -Depth 10
```

**`-Depth` defaults to 2.** Deeper levels are flattened to their `ToString()` (here `"System.Collections.Hashtable"`), silently on 5.1 and with a warning on 7.1+. Always pass `-Depth` for nested data (max 100). Pass `-Compress` for one-line output; otherwise indentation differs between 5.1 and 7, which matters if you diff files.

Other things to know:

* A single-element array piped in becomes a scalar: `@(1) | ConvertTo-Json` is `1`. Use `ConvertTo-Json -InputObject @(1)` or `,@(1) | ConvertTo-Json` to get `[1]`.
* 5.1 escapes `<`, `>`, `'` and `&` as `<`, `>`, `'`, `&`; 7 escapes only control characters by default (`-EscapeHandling EscapeHtml` or `EscapeNonAscii` to change it). 5.1 writes a `[datetime]` as `"\/Date(1704067200000)\/"`; 7 writes ISO 8601 (`"2024-01-01T00:00:00"`). Format dates yourself (`.ToString('o')`) for portable output.
* Enums serialise as numbers unless `-EnumsAsStrings` (7).

## JSON: ConvertFrom-Json

```powershell run
$json = @'
{ "name": "api", "replicas": 3, "ports": [80, 443], "probe": { "path": "/health" }, "debug": false, "owner": null }
'@
$cfg = $json | ConvertFrom-Json
$cfg.GetType().Name
$cfg.replicas + 1
$cfg.ports -join ','
$cfg.probe.path
$cfg.debug
$null -eq $cfg.owner
($cfg.psobject.Properties.Name) -join ','
$cfg.replicas = 5
$cfg | Add-Member -NotePropertyName region -NotePropertyValue eu
$cfg | ConvertTo-Json -Compress -Depth 5
```

`ConvertFrom-Json` returns `PSCustomObject`s. Two type differences bite when the same script runs on both:

| JSON value | 5.1 (`JavaScriptSerializer`) | 7 (Json.NET) |
|---|---|---|
| `3` | `Int32` | `Int64` |
| `12345678901234567890` | `Decimal` | `BigInteger` |
| `1.5` | `Decimal` | `Double` |
| `"2024-01-01T10:00:00Z"` | `String` | **`DateTime`** (UTC); 7.5+ lets you choose with `-DateKind Default/Local/Utc/Offset/String` |

So `$obj.created -is [string]` is true on 5.1 and false on 7, and `$obj.created.Substring(0,10)` fails on 7. Cast or parse explicitly (`[int]$obj.count`, `[datetime]::Parse($s, [cultureinfo]::InvariantCulture)`), or on 7.5+ pass `-DateKind String` to keep the raw text.

```powershell
$o = '{"n": 3, "when": "2024-01-01T10:00:00Z"}' | ConvertFrom-Json
$o.n.GetType().Name       # 5.1: Int32     7: Int64
$o.when.GetType().Name    # 5.1: String    7: DateTime
```

Comparisons still work on both (`$o.n -eq 3`), which is why the runnable cells compare and format values instead of printing type names. On 7 `-AsHashtable` returns hashtables instead (an ordered `OrderedHashtable` since 7.3) (needed for keys that differ only by case, empty keys, or very large documents). A portable way to get a hashtable on 5.1:

```powershell run
$obj = '{"b":2,"a":1}' | ConvertFrom-Json
$h = @{}
foreach ($p in $obj.psobject.Properties) { $h[$p.Name] = $p.Value }
($h.Keys | Sort-Object | ForEach-Object { "$_=$($h[$_])" }) -join ' '
```

### The array pipeline difference

In 5.1, `ConvertFrom-Json` writes a top-level JSON array to the pipeline as **one** object (the array); 7 enumerates it. Assigning to a variable first behaves the same on both:

```powershell
'[1,2,3]' | ConvertFrom-Json | Measure-Object   # 5.1: Count 1   7: Count 3
$a = '[1,2,3]' | ConvertFrom-Json; $a.Count     # 3 on both
```

```powershell run
$a = '[{"n":1},{"n":2},{"n":3}]' | ConvertFrom-Json
$a.Count
($a | ForEach-Object { $_.n * 10 }) -join ','
```

## Exercise: CSV report

From the CSV, print each department with its headcount and average salary rounded to whole numbers, sorted by department, as `dept count avg`.

```powershell exercise id=csv-report
$csv = @'
name,dept,salary
Ana,Eng,120
Bo,Sales,80
Cy,Eng,150
Dee,Sales,95
Eli,Ops,70
'@
# TODO: ConvertFrom-Csv, Group-Object, Measure-Object -Average
```

```text expect id=csv-report
Eng 2 135
Ops 1 70
Sales 2 88
```

```powershell solution id=csv-report
$csv = @'
name,dept,salary
Ana,Eng,120
Bo,Sales,80
Cy,Eng,150
Dee,Sales,95
Eli,Ops,70
'@
$csv | ConvertFrom-Csv | Group-Object dept | Sort-Object Name | ForEach-Object {
    $avg = ($_.Group | Measure-Object salary -Average).Average
    '{0} {1} {2}' -f $_.Name, $_.Count, [math]::Round($avg)
}
```

Sales averages 87.5, and `[math]::Round` rounds half to even, so 88 (8 is even). With 86.5 it would give 86.

## Exercise: patch a JSON config

Read the JSON, set `replicas` to 4, append port `8443` to `ports`, add `"env": "prod"`, and print it compressed with depth 5. Keep property order: existing properties first, then `env`.

```powershell exercise id=json-patch
$text = '{"name":"api","replicas":2,"ports":[80,443]}'
# TODO
```

```text expect id=json-patch
{"name":"api","replicas":4,"ports":[80,443,8443],"env":"prod"}
```

```powershell solution id=json-patch
$text = '{"name":"api","replicas":2,"ports":[80,443]}'
$cfg = $text | ConvertFrom-Json
$cfg.replicas = 4
$cfg.ports = @($cfg.ports) + 8443
$cfg | Add-Member -NotePropertyName env -NotePropertyValue 'prod'
$cfg | ConvertTo-Json -Compress -Depth 5
```

## Interview check

**Q: Why does my ConvertTo-Json output contain `System.Collections.Hashtable`?**
> The default `-Depth` is 2; deeper objects are converted with `ToString()`. Pass `-Depth` (for example 10, max 100). PowerShell 7.1+ warns about it; 5.1 does not.

**Q: What types does Import-Csv produce?**
> `PSCustomObject`s with string properties named after the header. Cast numbers and dates before sorting or comparing, e.g. `Sort-Object { [int]$_.Size }`.

**Q: How do you get a hashtable from JSON?**
> `ConvertFrom-Json -AsHashtable` on PowerShell 6+. On 5.1, walk `psobject.Properties` into a hashtable (recursively for nested objects).

**Q: Why does `@(1) | ConvertTo-Json` give `1` instead of `[1]`?**
> The pipeline unrolls the array, so ConvertTo-Json sees a scalar. Use `-InputObject` or the unary comma.

**Q: What CSV differences exist between 5.1 and 7?**
> 7 omits the `#TYPE` header by default, defaults to UTF-8 instead of ASCII, and adds `-UseQuotes`/`-QuoteFields`. On 5.1 always pass `-NoTypeInformation` and `-Encoding UTF8`.
