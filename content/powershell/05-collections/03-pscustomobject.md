---
title: "[pscustomobject] and the extended type system"
description: Creating structured output objects, adding members, type names, ScriptProperties, and why functions should emit objects rather than text.
minutes: 13
objectives:
  - Create objects with [pscustomobject]@{}
  - Add NoteProperty and ScriptProperty members with Add-Member
  - Explain why functions should output objects
---

## Explain it like I'm 10

[pscustomobject] lets you build your own objects with named properties. Good PowerShell functions output objects like this, not text, so other commands can sort, filter and export them.

Think of a filled-in ID card: Name, Age, Class. If you hand someone an ID card, they can sort a pile of them by age or pick out one class. If you hand them a sentence like "Ana is 10 in 5B", they have to cut it apart first.

Tiny example: [pscustomobject]@{ Name = 'Ana'; Age = 10 } makes an object. A list of them can go straight into Sort-Object Age or Export-Csv people.csv.

You can add properties later, give the object a type name so it formats nicely, or add a property that is calculated each time it is read.

Words to know:
- **PSCustomObject**: a lightweight object with properties you choose.
- **Add-Member**: adds a property or method to an existing object.
- **ScriptProperty**: a property whose value comes from running code.
- **Type name (PSTypeName)**: a label used for formatting and identity.
- **Emit**: send an object to the output pipeline.
- **Compare-Object**: finds differences between two sets of objects.

## Creating objects

`[pscustomobject]@{ ... }` creates a `PSCustomObject` whose properties keep the hashtable literal's **order**. (Casting a hashtable variable, `[pscustomobject]$h`, uses that hashtable's order, which is undefined unless it is `[ordered]`.)

```powershell run
$svc = [pscustomobject]@{ Name = 'api'; Port = 8080; Healthy = $true }
$svc.Name
$svc.Port + 1
$svc.psobject.Properties.Name -join ','
$svc.GetType().Name
$svc | ConvertTo-Json -Compress
```

Older ways you will see in legacy scripts: `New-Object PSObject -Property @{...}` (order lost), and `Select-Object` on an empty string to create property bags. `[pscustomobject]` is faster and ordered.

## Adding members

```powershell run
$svc = [pscustomobject]@{ Name = 'api'; Port = 8080 }
$svc | Add-Member -NotePropertyName Region -NotePropertyValue 'eu'
$svc | Add-Member -MemberType ScriptProperty -Name Url -Value { "http://$($this.Name):$($this.Port)" }
$svc | Add-Member -MemberType ScriptMethod -Name Describe -Value { param($prefix) "$prefix $($this.Name)" }
$svc.Region
$svc.Url
$svc.Port = 9090
$svc.Url                       # computed on each access
$svc.Describe('service')
```

Assigning a property that does not exist (`$svc.New = 1`) throws on a PSCustomObject; use `Add-Member` (or `$svc | Add-Member New 1`).

## Type names for formatting and identity

Each object carries a list of type names (`pstypenames`). Inserting your own lets format files (`*.format.ps1xml`) and `Update-TypeData` target your objects, and lets parameters check `[PSTypeName('My.Server')]`.

```powershell run
$o = [pscustomobject]@{ PSTypeName = 'Contoso.Server'; Name = 'web01' }
$o.pstypenames[0]
Update-TypeData -TypeName Contoso.Server -MemberType ScriptProperty -MemberName Upper -Value { $this.Name.ToUpper() } -Force
$o.Upper
function Test-Server { param([PSTypeName('Contoso.Server')] $Server) "accepted $($Server.Name)" }
Test-Server $o
```

## Emit objects, not text

A function that returns `"web01 is up (42 ms)"` forces every caller to parse text. Return an object and let the caller sort, filter, export or format:

```powershell run
function Get-Health {
    param([string[]] $Name)
    foreach ($n in $Name) {
        [pscustomobject]@{ Name = $n; Up = ($n -ne 'db'); LatencyMs = $n.Length * 10 }
    }
}
$h = Get-Health -Name 'web01', 'db', 'cache01'   # distinct latencies: Sort-Object ties are not guaranteed to keep input order
($h | Where-Object Up | Sort-Object LatencyMs | ForEach-Object Name) -join ','
$h | ConvertTo-Csv -NoTypeInformation | Select-Object -First 2
```

## Comparing objects

`-eq` on two PSCustomObjects compares **references**, not content. `Compare-Object` compares by properties you name.

```powershell run
$a = [pscustomobject]@{ N = 1 }; $b = [pscustomobject]@{ N = 1 }
$a -eq $b
$old = 'a', 'b', 'c'; $new = 'b', 'c', 'd'
Compare-Object $old $new | Sort-Object InputObject | ForEach-Object { "$($_.InputObject) $($_.SideIndicator)" }
```

`<=` means only in the reference (left) set, `=>` only in the difference (right) set. Add `-IncludeEqual` to see `==`.

## Exercise: inventory objects

Turn each line `name:cpu:ram` into a `[pscustomobject]` with `Name`, `Cpu` (int) and `RamGB` (int), then print the names of servers with at least 4 CPUs, sorted by RAM descending.

```powershell exercise id=inventory
$lines = 'web01:2:4', 'db01:8:64', 'app01:4:16'
# TODO
```

```text expect id=inventory
db01
app01
```

```powershell solution id=inventory
$lines = 'web01:2:4', 'db01:8:64', 'app01:4:16'
$servers = foreach ($l in $lines) {
    $n, $c, $r = $l -split ':'
    [pscustomobject]@{ Name = $n; Cpu = [int]$c; RamGB = [int]$r }
}
$servers | Where-Object Cpu -ge 4 | Sort-Object RamGB -Descending | ForEach-Object Name
```

## Exercise: ScriptProperty

Add a ScriptProperty `Total` to the order object that returns `Qty * Price`, then change `Qty` to 3 and print `Total`.

```powershell exercise id=scriptprop
$order = [pscustomobject]@{ Qty = 2; Price = 7 }
# TODO
```

```text expect id=scriptprop
21
```

```powershell solution id=scriptprop
$order = [pscustomobject]@{ Qty = 2; Price = 7 }
$order | Add-Member -MemberType ScriptProperty -Name Total -Value { $this.Qty * $this.Price }
$order.Qty = 3
$order.Total
```

## Interview check

**Q: `[pscustomobject]@{}` vs `New-Object PSObject -Property @{}`?**
> The cast is faster and keeps the literal's property order; `New-Object -Property` with a plain hashtable loses order (unless you pass `[ordered]`).

**Q: NoteProperty vs ScriptProperty?**
> A NoteProperty stores a value. A ScriptProperty runs a script block (with `$this`) each time it is read, so it is computed and stays in sync.

**Q: Why should functions return objects and not formatted strings?**
> Objects compose: callers can filter, sort, export to CSV/JSON, and format them as they like. Strings force parsing and break when wording changes. Formatting is the caller's job.

**Q: What is `PSTypeName` used for?**
> Adding a custom type name to an object so format/type data can target it and parameters can validate it with `[PSTypeName('X')]`.

**Q: How do you compare two objects by content?**
> `Compare-Object -Property A, B`, or compare specific properties, or serialise both (`ConvertTo-Json -Compress`) and compare strings for a quick deep check. `-eq` compares references.
