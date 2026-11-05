---
title: Functions and param blocks
description: Defining functions, positional and named parameters, defaults, switches, $args, output semantics and the return keyword.
minutes: 14
objectives:
  - Define functions with param() blocks, defaults and types
  - Call them correctly (no parentheses, no commas)
  - Explain that all uncaptured output is returned
---

## Explain it like I'm 10

A function is a named, reusable block of code. You give it parameters so callers can pass values in. Everything a function outputs, not only what follows "return", becomes its result.

Think of a juice machine. You choose the fruit and the size (parameters), with a default size if you do not say. A switch is a yes or no button, like "add ice". Whatever drops into the cup is the result, including any drops that leaked out along the way.

Tiny example: function Get-Greeting { param($Name = 'friend') "Hi $Name" }. Get-Greeting -Name Ana prints Hi Ana; Get-Greeting prints Hi friend. If the function also writes a stray number, that number becomes part of the output too.

Comment-based help lets Get-Help explain your function.

Words to know:
- **Function**: a named block of code you can call.
- **Parameter**: a named input, declared in param( ).
- **Positional / named**: passing values by order or by -Name.
- **Default value**: what a parameter holds if not given.
- **Switch parameter**: a true or false flag present or absent.
- **$args**: the extra arguments when no parameters are declared.
- **return**: leaves the function; output still includes everything emitted.

## Defining and calling

```powershell run
function Get-Greeting {
    param(
        [string] $Name = 'world',
        [int] $Times = 1,
        [switch] $Shout
    )
    $text = (@("Hello, $Name!") * $Times) -join ' '
    if ($Shout) { $text.ToUpper() } else { $text }
}
Get-Greeting
Get-Greeting -Name Ada
Get-Greeting Bo 2               # positional, in declaration order
Get-Greeting -Name Cy -Shout
```

**Call functions like commands**: space-separated, no parentheses, no commas. `Get-Greeting('Ada', 2)` passes **one** argument, the array `@('Ada', 2)`, to `-Name`, which then converts it to the string `'Ada 2'`.

```powershell run
function Show-Args { param($A, $B) "A=[$A] B=[$B]" }
Show-Args 1 2
Show-Args(1, 2)
Show-Args -B 2 -A 1
```

## Switch parameters

`[switch]` is a flag: present means `$true`. Pass an explicit value with a colon: `-Shout:$false`, which matters when forwarding a switch from a variable. Never give a switch a default of `$true`.

## $args and simple parameters

A function without `param()` gets unbound arguments in `$args`. Fine for one-liners, bad for anything shared, because there is no validation, help or tab completion.

```powershell run
function Add-All { $sum = 0; foreach ($a in $args) { $sum += $a }; $sum }
Add-All 1 2 3 4
function Square($x) { $x * $x }    # the short form declares parameters in parentheses
Square 7
```

## Output and return

A function returns **everything** written to the success stream, not just what follows `return`. `return $x` is just "output $x, then exit".

```powershell run
function Get-Value {
    'debug line that leaks'           # this is output too
    $list = [System.Collections.ArrayList]::new()
    $list.Add('x')                    # ArrayList.Add returns an index: leaks 0
    return 42
}
$r = Get-Value
$r.Count
$r -join ' | '
function Get-Clean {
    Write-Verbose 'debug line, not output'
    $list = [System.Collections.ArrayList]::new()
    $null = $list.Add('x')
    42
}
(Get-Clean).GetType().Name
```

Suppress unwanted output with `$null = ...`, `[void](...)` or `| Out-Null` (slowest). PowerShell also **unrolls** returned collections; `return ,$list` (unary comma) or `Write-Output -NoEnumerate $list` keeps a collection intact.

```powershell run
function Get-List { $l = [System.Collections.Generic.List[int]]::new(); $l.Add(1); $l }
function Get-ListIntact { $l = [System.Collections.Generic.List[int]]::new(); $l.Add(1); ,$l }
(Get-List).GetType().Name
(Get-ListIntact).GetType().Name
```

## Comment-based help

```powershell
function Get-Greeting {
<#
.SYNOPSIS
    Returns a greeting.
.PARAMETER Name
    Who to greet.
.EXAMPLE
    Get-Greeting -Name Ada
#>
    param([string] $Name = 'world')
    "Hello, $Name!"
}
Get-Help Get-Greeting -Examples
```

## Exercise: function with defaults and a switch

Write `Format-Size` taking `-Bytes` (long, positional) and a `-Binary` switch. Without the switch return `X KB` with 1000 bytes per KB; with it return `X KiB` with 1024. Round to 1 decimal using `[math]::Round`.

```powershell exercise id=fmt-size
function Format-Size {
    # TODO
}
Format-Size 1500
Format-Size 1536 -Binary
Format-Size -Bytes 2048 -Binary
```

```text expect id=fmt-size
1.5 KB
1.5 KiB
2 KiB
```

```powershell solution id=fmt-size
function Format-Size {
    param([long] $Bytes, [switch] $Binary)
    if ($Binary) { "$([math]::Round($Bytes / 1024, 1)) KiB" } else { "$([math]::Round($Bytes / 1000, 1)) KB" }
}
Format-Size 1500
Format-Size 1536 -Binary
Format-Size -Bytes 2048 -Binary
```

## Exercise: fix the leaky function

`Get-Total` should return only the number 6, but it returns extra values. Fix it without changing what it computes, and print its result's type name and value.

```powershell exercise id=leaky
function Get-Total {
    $items = [System.Collections.ArrayList]::new()
    foreach ($i in 1..3) { $items.Add($i) }
    "computing"
    ($items | Measure-Object -Sum).Sum
}
$t = Get-Total
$t.GetType().Name
$t
```

```text expect id=leaky
Int32
6
```

```powershell solution id=leaky
function Get-Total {
    $items = [System.Collections.ArrayList]::new()
    foreach ($i in 1..3) { $null = $items.Add($i) }
    Write-Verbose "computing"
    [int]($items | Measure-Object -Sum).Sum
}
$t = Get-Total
$t.GetType().Name
$t
```

`Measure-Object` returns `Sum` as a `Double`, hence the `[int]` cast.

## Interview check

**Q: What does `MyFunc(1, 2)` do?**
> It calls `MyFunc` with a single argument, the array `1, 2`, bound to the first positional parameter. Commands are called with space-separated arguments: `MyFunc 1 2` or `MyFunc -A 1 -B 2`.

**Q: What does a function return?**
> Everything written to the success output stream during its execution, collected into an array if there is more than one object. `return` only exits early; it is not the only source of output.

**Q: How do you stop a method's return value from leaking into output?**
> `$null = $obj.Method()`, `[void]$obj.Method()`, or pipe to `Out-Null`. `$null =` is fastest and clearest.

**Q: How do you return a collection without it being unrolled?**
> `return ,$collection` or `Write-Output -NoEnumerate $collection`. The caller then receives the collection object itself.

**Q: What is a switch parameter and how do you pass `$false` explicitly?**
> A `[switch]` is a boolean flag present/absent. `-Force:$false` (with a colon) passes an explicit value, which is how you forward a switch: `-Force:$Force`.
