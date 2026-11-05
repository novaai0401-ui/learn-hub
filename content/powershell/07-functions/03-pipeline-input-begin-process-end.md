---
title: Pipeline input with begin, process and end
description: Writing functions that accept pipeline input, the begin/process/end (and clean) blocks, $input, arrays vs pipeline, and filters.
minutes: 15
objectives:
  - Accept pipeline input ByValue and ByPropertyName
  - Explain when begin, process and end run
  - Support both pipeline and -Parameter array input correctly
---

## Explain it like I'm 10

A function can accept items from the pipeline, handling each one as it arrives. It does this with three blocks: begin runs once at the start, process runs for every item, and end runs once at the finish.

Think of a teacher marking a stack of tests. Begin: get the red pen. Process: mark each test as it is handed over. End: write the class average on the board. Being handed tests one by one is different from being handed the whole stack in one go, and a good function handles both.

Tiny example: function Double { param([Parameter(ValueFromPipeline)]$n) process { $n * 2 } }. 1,2,3 | Double prints 2, 4, 6. Without the process block, only the last item would be used.

A filter is a shortcut for a function that only has a process block.

Words to know:
- **Pipeline input**: values arriving through |.
- **ValueFromPipeline / ByPropertyName**: ways a parameter accepts pipeline items.
- **begin / process / end**: blocks for setup, each item, and finishing.
- **clean**: a PowerShell 7.3 block for cleanup that always runs.
- **$input**: an enumerator of all pipeline input.
- **filter**: a function that is all process block.

## The three blocks

| Block | Runs | Typical use |
|---|---|---|
| `begin` | Once, before the first pipeline object. Pipeline parameters are **not bound yet** | open connections, init counters |
| `process` | Once **per pipeline object** (once total if there is no pipeline input) | per-item work |
| `end` | Once, after the last object | totals, flush, close |
| `clean` (7.3+) | Always at the end, even on Ctrl+C or errors | guaranteed cleanup |

A function with **no** blocks puts all its code in `end`, which is why a plain function only sees the last pipeline value in `$_`, or the whole input via `$input`.

```powershell run
function Trace-Blocks {
    [CmdletBinding()]
    param([Parameter(ValueFromPipeline)] [int] $N)
    begin   { "begin  (N=[$N])"; $sum = 0 }
    process { "process N=$N"; $sum += $N }
    end     { "end    sum=$sum" }
}
1, 2, 3 | Trace-Blocks
'---'
Trace-Blocks -N 5
```

With pipeline input, `begin` sees `N=[0]`: the parameter is not bound yet, so it still holds the `[int]` default. Called with `-N 5`, the parameter is bound before `begin` runs and `process` runs exactly once.

## Pipeline input vs array parameter

A good cmdlet accepts both `'a','b' | Do-It` and `Do-It -Name 'a','b'`. With pipeline input, `process` runs once per item and the parameter holds **one** item. With a parameter array, `process` runs **once** and the parameter holds the **whole** array. So loop inside `process`:

```powershell run
function Get-Upper {
    [CmdletBinding()]
    param([Parameter(Mandatory, ValueFromPipeline)] [string[]] $Name)
    process {
        foreach ($n in $Name) { $n.ToUpper() }
    }
}
('a', 'b' | Get-Upper) -join ','
(Get-Upper -Name 'c', 'd') -join ','
```

Without the inner `foreach`, `Get-Upper -Name 'c','d'` would call `.ToUpper()` on the array (member enumeration hides that here, but real logic usually breaks).

## ByPropertyName, aliases and script-block parameters

```powershell run
function Test-Port {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipelineByPropertyName)] [Alias('Host', 'ComputerName')] [string] $Server,
        [Parameter(ValueFromPipelineByPropertyName)] [int] $Port = 443
    )
    process { "${Server}:$Port" }
}
$rows = @'
ComputerName,Port
web01,80
db01,5432
'@ | ConvertFrom-Csv
$rows | Test-Port
[pscustomobject]@{ Host = 'cache' } | Test-Port
```

A parameter that takes `ValueFromPipelineByPropertyName` also accepts a **delay-bind script block** computed per item: `Get-ChildItem | Rename-Item -NewName { $_.Name -replace '\.txt$', '.md' }`.

## filter and $input

```powershell run
filter Get-Even { if ($_ % 2 -eq 0) { $_ } }   # a filter is a function whose body is a process block
(1..6 | Get-Even) -join ','
function Get-Count { @($input).Count }        # $input enumerates all pipeline input in end
1..4 | Get-Count
```

## Exercise: a streaming summariser

Write `Measure-Duration` that accepts objects with `Name` and `Ms` by property name. It must print each item as `name ms` in `process`, then in `end` print `count=N total=T max=M`.

```powershell exercise id=summarise
$calls = @(
    [pscustomobject]@{ Name = 'login'; Ms = 120 }
    [pscustomobject]@{ Name = 'cart'; Ms = 40 }
    [pscustomobject]@{ Name = 'pay'; Ms = 300 }
)
function Measure-Duration {
    # TODO
}
$calls | Measure-Duration
```

```text expect id=summarise
login 120
cart 40
pay 300
count=3 total=460 max=300
```

```powershell solution id=summarise
$calls = @(
    [pscustomobject]@{ Name = 'login'; Ms = 120 }
    [pscustomobject]@{ Name = 'cart'; Ms = 40 }
    [pscustomobject]@{ Name = 'pay'; Ms = 300 }
)
function Measure-Duration {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipelineByPropertyName)] [string] $Name,
        [Parameter(ValueFromPipelineByPropertyName)] [int] $Ms
    )
    begin { $count = 0; $total = 0; $max = 0 }
    process {
        "$Name $Ms"
        $count++; $total += $Ms
        if ($Ms -gt $max) { $max = $Ms }
    }
    end { "count=$count total=$total max=$max" }
}
$calls | Measure-Duration
```

## Exercise: both input styles

Write `ConvertTo-Slug` accepting `[string[]] $Text` from the pipeline **or** as a parameter, lower-casing and replacing runs of non-alphanumerics with `-` (trim leading/trailing `-`). Both calls must work.

```powershell exercise id=slug
function ConvertTo-Slug {
    # TODO
}
'Hello World!', '  PowerShell 7.4 ' | ConvertTo-Slug
ConvertTo-Slug -Text 'A/B Test', 'x'
```

```text expect id=slug
hello-world
powershell-7-4
a-b-test
x
```

```powershell solution id=slug
function ConvertTo-Slug {
    [CmdletBinding()]
    param([Parameter(Mandatory, ValueFromPipeline)] [string[]] $Text)
    process {
        foreach ($t in $Text) { ($t.ToLower() -replace '[^a-z0-9]+', '-').Trim('-') }
    }
}
'Hello World!', '  PowerShell 7.4 ' | ConvertTo-Slug
ConvertTo-Slug -Text 'A/B Test', 'x'
```

## Interview check

**Q: When do begin, process and end run?**
> `begin` once before input (pipeline-bound parameters are empty there), `process` once per pipeline object (or once if called without pipeline input), `end` once after all input. PowerShell 7.3 added `clean`, which always runs, for cleanup.

**Q: Why does my function only see the last pipeline item?**
> It has no `process` block, so the code runs in `end`, after all input; the parameter or `$_` holds only the last value. Put the code in `process`.

**Q: How do you support both pipeline and array-parameter input?**
> Declare `[string[]]` with `ValueFromPipeline`, and inside `process` loop with `foreach ($x in $Param)`. Pipeline input gives one item per process call; parameter input gives the whole array in one call.

**Q: What is a delay-bind script block?**
> Passing a script block to a pipeline-by-property-name parameter, e.g. `Rename-Item -NewName { ... }`. PowerShell evaluates it per input object with `$_` set, instead of binding the script block itself.

**Q: What does `ValueFromPipelineByPropertyName` match against?**
> Property names of the incoming object equal (case-insensitively) to the parameter name or any of its `[Alias()]` names. That is how `Import-Csv | New-ADUser` style pipelines work.
