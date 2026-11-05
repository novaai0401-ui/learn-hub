---
title: The pipeline of objects
description: How objects stream one at a time through the pipeline, how PowerShell binds them to parameters ByValue and ByPropertyName, and the output streams.
minutes: 15
objectives:
  - Explain streaming, one object at a time
  - Predict ByValue and ByPropertyName parameter binding
  - Name the six output streams and redirect them
---

## Explain it like I'm 10

The pipeline is the "|" symbol joining commands. In PowerShell it passes objects one at a time, so the next command can start working before the first one is finished. PowerShell also decides which parameter each object should fill.

Think of a factory belt carrying toy cars one by one. The next worker paints each car as it arrives, without waiting for the whole batch. If the worker has two hands, "car" and "colour label", the belt decides which hand gets the item based on what it is, or based on the label stuck on it.

Tiny example: Get-Service | Where-Object Status -eq Running | Stop-Service. Each running service object flows along and fills Stop-Service's input. If a command outputs an array of 3 things, the belt "unrolls" it into 3 separate items.

Words to know:
- **Pipeline**: a chain of commands joined by |.
- **Streaming**: passing items one at a time.
- **Unrolling**: splitting a collection into its items on the pipeline.
- **ByValue binding**: matching an incoming object to a parameter by its type.
- **ByPropertyName binding**: matching by a property name that equals the parameter name.
- **Streams**: the six output channels, such as Success, Error, Warning and Verbose.

## Streaming, one object at a time

`A | B | C` does not run A to completion and hand a list to B. Each object A **emits** goes through B and C immediately. That is why `Get-ChildItem -Recurse | Select-Object -First 1` stops early (since PowerShell 3, `Select-Object -First` stops the upstream commands), and why memory stays flat on huge inputs.

```powershell run
function Source { foreach ($i in 1..3) { "emit $i"; $i } }
function Sink { process { "  got $_" } }
Source | Sink
```

The `emit` lines from `Source` are themselves pipeline output (they go to `Sink` too), interleaved with each number. Everything a function does not capture is **output**.

## Unrolling

When a command outputs a collection, the pipeline **enumerates** it: each element becomes its own pipeline object. To send a collection as one object, wrap it with the unary comma.

```powershell run
function Count-Input { $n = 0; foreach ($x in $input) { $n++ }; "received $n object(s)" }
@(1, 2, 3) | Count-Input
,@(1, 2, 3) | Count-Input
```

## Parameter binding from the pipeline

When an object arrives, PowerShell tries to bind it to a parameter of the next command, in this order:

1. **ByValue** with the same type (no conversion).
2. **ByPropertyName**: the object has a property whose name (or alias) matches a parameter that accepts `ValueFromPipelineByPropertyName`.
3. ByValue with type conversion.
4. ByPropertyName with type conversion.

`Get-Help Stop-Service -Parameter Name` shows `Accept pipeline input? True (ByPropertyName, ByValue)`. So `'Spooler' | Stop-Service` binds the string ByValue to `-Name`, and `Import-Csv servers.csv | Test-Connection` binds a `ComputerName` column ByPropertyName.

```powershell run
function Show-Bind {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipelineByPropertyName)] [string] $Name,
        [Parameter(ValueFromPipelineByPropertyName)] [int] $Size
    )
    process { "$Name is $Size bytes" }
}
[pscustomobject]@{ Name = 'a.txt'; Size = 10 }, [pscustomobject]@{ Name = 'b.txt'; Size = 20 } | Show-Bind
```

When nothing binds, PowerShell throws `The input object cannot be bound to any parameters`. `Trace-Command -Name ParameterBinding -Expression { ... } -PSHost` shows the binder's decisions step by step, which is the senior-level way to debug it.

## The six streams

| # | Stream | Write with | Preference variable |
|---|---|---|---|
| 1 | Success (output) | implicit, `Write-Output` | n/a |
| 2 | Error | `Write-Error` | `$ErrorActionPreference` |
| 3 | Warning | `Write-Warning` | `$WarningPreference` |
| 4 | Verbose | `Write-Verbose` | `$VerbosePreference` (off by default) |
| 5 | Debug | `Write-Debug` | `$DebugPreference` |
| 6 | Information | `Write-Information`, `Write-Host` (since 5.0) | `$InformationPreference` |

Only stream 1 flows down the pipeline and into variables. Redirect with `n>` / `n>&1` / `*>`: `2>&1` merges errors into output, `3>$null` drops warnings, `*> log.txt` captures all.

```powershell run
function Talk { 'result'; Write-Warning 'careful'; Write-Verbose 'detail' -Verbose; Write-Information 'info' }
$captured = Talk 3>&1 4>&1 6>&1
$captured | ForEach-Object { '{0}: {1}' -f $_.GetType().Name, $_ }
```

> **`Write-Host` vs `Write-Output`.** `Write-Host` writes to the information stream (6) and the console; it does not go down the pipeline. Use it for user-facing messages, never to return data. Return data by outputting it.

## Exercise: unroll or not

`Measure-Input` counts its pipeline objects. Print `3` then `1` by piping the array `@('a','b','c')` once normally and once as a single object.

```powershell exercise id=unroll
function Measure-Input { @($input).Count }
# TODO: two pipelines
```

```text expect id=unroll
3
1
```

```powershell solution id=unroll
function Measure-Input { @($input).Count }
@('a','b','c') | Measure-Input
,@('a','b','c') | Measure-Input
```

## Exercise: bind by property name

Write `Get-Area` that takes `Width` and `Height` by property name from the pipeline and outputs `W x H = A`. Pipe the two given objects to it.

```powershell exercise id=bypropname
$rects = [pscustomobject]@{ Width = 2; Height = 3 }, [pscustomobject]@{ Width = 4; Height = 5 }
function Get-Area {
    # TODO: [CmdletBinding()], param with ValueFromPipelineByPropertyName, process block
}
$rects | Get-Area
```

```text expect id=bypropname
2 x 3 = 6
4 x 5 = 20
```

```powershell solution id=bypropname
$rects = [pscustomobject]@{ Width = 2; Height = 3 }, [pscustomobject]@{ Width = 4; Height = 5 }
function Get-Area {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipelineByPropertyName)] [int] $Width,
        [Parameter(ValueFromPipelineByPropertyName)] [int] $Height
    )
    process { "$Width x $Height = $($Width * $Height)" }
}
$rects | Get-Area
```

## Interview check

**Q: Does the pipeline pass a whole array to the next command?**
> No. It streams: each element is enumerated and processed by the next command's `process` block one at a time. Use the unary comma (`,$arr`) or `-InputObject` to pass the collection as one object.

**Q: Explain ByValue vs ByPropertyName binding.**
> ByValue binds the whole incoming object to a parameter declared `ValueFromPipeline` whose type matches (or converts). ByPropertyName binds a property of the incoming object to a parameter of the same name or alias declared `ValueFromPipelineByPropertyName`. Exact-type ByValue is tried first, then ByPropertyName, then the converting versions.

**Q: How do you debug a binding failure?**
> `Get-Help <cmd> -Full` to see which parameters accept pipeline input, `Get-Member` on the input to see property names, and `Trace-Command -Name ParameterBinding -PSHost -Expression {...}` to watch the binder.

**Q: What is the difference between `Write-Host` and `Write-Output`?**
> `Write-Output` (or a bare expression) sends to the success stream, which flows to the next command or a variable. `Write-Host` writes to the information stream / console only, so it cannot be captured by `$x = ...` (unless you redirect `6>&1`). Use output for data, Write-Host/Write-Information for messages.

**Q: Why does `$r = MyFunc` contain more than I returned?**
> Every uncaptured expression in a function is output, not only `return`. Calls like `$list.Add(1)` (returns the index) or `New-Item` emit values. Suppress with `$null = ...`, `[void](...)` or `| Out-Null`.
