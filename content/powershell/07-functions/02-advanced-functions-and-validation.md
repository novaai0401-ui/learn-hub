---
title: Advanced functions, parameter attributes and validation
description: "[CmdletBinding()], common parameters, [Parameter()] options, parameter sets, validation attributes, ArgumentCompleter and $PSBoundParameters."
minutes: 16
objectives:
  - Turn a function into a cmdlet-like advanced function
  - Use Mandatory, Position, aliases and parameter sets
  - Validate input declaratively with Validate* attributes
---

## Explain it like I'm 10

An advanced function is a normal function with extra powers that make it behave like a built-in cmdlet: standard options like -Verbose, required parameters, input checks, and different "modes" of use.

Think of a form at a doctor's office. Some boxes are required, some must be a date, some only accept "yes" or "no", and there are two versions of the form for new and returning patients. The receptionist checks the form before you see the doctor.

Tiny example: [CmdletBinding()] param([Parameter(Mandatory)][ValidateRange(1,10)][int]$Level). Calling it with -Level 12 fails before any of your code runs. $PSBoundParameters tells you which parameters the caller actually typed.

Argument completers let the Tab key suggest valid values.

Words to know:
- **[CmdletBinding()]**: turns on cmdlet behaviour for a function.
- **Common parameters**: shared options like -Verbose and -ErrorAction.
- **[Parameter()]**: settings like Mandatory, Position and pipeline input.
- **Parameter set**: one of several valid groups of parameters.
- **Validation attribute**: a check like ValidateSet or ValidateRange.
- **$PSBoundParameters**: a hashtable of parameters actually passed.
- **ArgumentCompleter**: code that suggests values for Tab completion.

## [CmdletBinding()]

Adding `[CmdletBinding()]` (or any `[Parameter()]` attribute) makes an **advanced function**. You get:

* the **common parameters**: `-Verbose`, `-Debug`, `-ErrorAction`, `-WarningAction`, `-InformationAction`, `-ErrorVariable`, `-WarningVariable`, `-OutVariable`, `-OutBuffer`, `-PipelineVariable` (and `-ProgressAction` in 7.4+)
* `$PSCmdlet` (the cmdlet object: `ShouldProcess`, `ThrowTerminatingError`, `ParameterSetName`, `WriteError`)
* strict binding: unknown parameters are an error instead of going into `$args`

```powershell run
function Get-Thing {
    [CmdletBinding()]
    param([string] $Name = 'x')
    Write-Verbose "looking up $Name"
    "thing $Name"
}
Get-Thing -Name a
$out = Get-Thing -Name b -Verbose 4>&1
$out | ForEach-Object { '{0}: {1}' -f $_.GetType().Name, $_ }
try { Get-Thing -Nmae c } catch { 'binding error: ' + $_.FullyQualifiedErrorId.Split(',')[0] }
```

## [Parameter()] options

| Option | Meaning |
|---|---|
| `Mandatory` | Must be supplied (prompts interactively if missing; errors in `-NonInteractive`) |
| `Position = 0` | Positional slot. With `[CmdletBinding(PositionalBinding = $false)]` only parameters with Position are positional |
| `ValueFromPipeline` | Binds the whole pipeline object (ByValue) |
| `ValueFromPipelineByPropertyName` | Binds a matching property of the pipeline object |
| `ValueFromRemainingArguments` | Collects leftover arguments |
| `ParameterSetName` | Which parameter set this belongs to |
| `HelpMessage` | Shown when prompting for a mandatory value |

Plus `[Alias('CN','Host')]` for alternative names (ByPropertyName also matches aliases).

## Parameter sets

Parameter sets model mutually exclusive ways of calling a command (like `Get-Process -Name` vs `-Id`).

```powershell run
function Get-User {
    [CmdletBinding(DefaultParameterSetName = 'ByName')]
    param(
        [Parameter(Mandatory, ParameterSetName = 'ByName', Position = 0)] [string] $Name,
        [Parameter(Mandatory, ParameterSetName = 'ById')] [int] $Id
    )
    if ($PSCmdlet.ParameterSetName -eq 'ById') { "ById: $Id" } else { "ByName: $Name" }
}
Get-User ada
Get-User -Id 7
try { Get-User -Name a -Id 1 } catch { 'error: ' + $_.FullyQualifiedErrorId.Split(',')[0] }
```

## Validation attributes

Validation runs **before** your code, and produces a consistent error that names the parameter.

| Attribute | Checks |
|---|---|
| `[ValidateNotNullOrEmpty()]` | not `$null`, `''` or empty collection |
| `[ValidateSet('a','b')]` | one of the values (also drives tab completion) |
| `[ValidateRange(1, 65535)]` | numeric range (7 adds `[ValidateRange('Positive')]`) |
| `[ValidatePattern('^\w+$')]` | regex |
| `[ValidateLength(3, 20)]` | string length |
| `[ValidateCount(1, 5)]` | number of array elements |
| `[ValidateScript({ Test-Path $_ })]` | any script returning `$true` (throw for a custom message) |
| `[AllowNull()]`, `[AllowEmptyString()]` | relax Mandatory's checks |

```powershell run
function New-Service2 {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [ValidatePattern('^[a-z][a-z0-9-]+$')] [string] $Name,
        [ValidateRange(1, 65535)] [int] $Port = 80,
        [ValidateSet('dev', 'test', 'prod')] [string] $Env = 'dev'
    )
    "$Name on $Port in $Env"
}
New-Service2 -Name api -Port 8080 -Env PROD
foreach ($bad in @(@{ Name = 'Bad_Name' }, @{ Name = 'ok'; Port = 70000 }, @{ Name = 'ok'; Env = 'qa' })) {
    try { New-Service2 @bad } catch { 'rejected: ' + $_.FullyQualifiedErrorId.Split(',')[0] }
}
```

`ValidateSet` is case-insensitive and keeps the caller's casing (`PROD` above). Normalise if you care.

## $PSBoundParameters

A dictionary of the parameters the caller **actually passed** (not defaults). Use it to tell "not passed" from "passed the default value", and to forward parameters.

```powershell run
function Set-Config {
    [CmdletBinding()]
    param([int] $Retries = 3, [string] $Region)
    ($PSBoundParameters.Keys | Sort-Object) -join ','
    if ($PSBoundParameters.ContainsKey('Retries')) { "retries explicitly $Retries" } else { "retries default $Retries" }
}
Set-Config -Region eu
Set-Config -Retries 3
```

## Argument completion

```powershell
param(
    [ArgumentCompleter({ param($cmd, $param, $word) (Get-ChildItem -Directory).Name -like "$word*" })]
    [string] $Project
)
# PowerShell 7.2+: [ArgumentCompletions('dev','test','prod')] suggests without restricting like ValidateSet
```

## Exercise: validated function

Write `New-Deployment` with a mandatory `-App` (`ValidatePattern '^[a-z]+$'`), `-Replicas` (`ValidateRange 1..10`, default 2) and `-Env` (`ValidateSet dev, prod`, default `dev`). It outputs `app x replicas -> env`. The test calls print either the output or `rejected`.

```powershell exercise id=validated
function New-Deployment {
    [CmdletBinding()]
    param(
        # TODO
    )
    "$App x $Replicas -> $Env"
}
foreach ($args2 in @(@{ App = 'shop' }, @{ App = 'shop'; Replicas = 11 }, @{ App = 'Shop1' }, @{ App = 'cart'; Env = 'prod'; Replicas = 4 })) {
    try { New-Deployment @args2 } catch { 'rejected' }
}
```

```text expect id=validated
shop x 2 -> dev
rejected
rejected
cart x 4 -> prod
```

```powershell solution id=validated
function New-Deployment {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [ValidatePattern('^[a-z]+$')] [string] $App,
        [ValidateRange(1, 10)] [int] $Replicas = 2,
        [ValidateSet('dev', 'prod')] [string] $Env = 'dev'
    )
    "$App x $Replicas -> $Env"
}
foreach ($args2 in @(@{ App = 'shop' }, @{ App = 'shop'; Replicas = 11 }, @{ App = 'Shop1' }, @{ App = 'cart'; Env = 'prod'; Replicas = 4 })) {
    try { New-Deployment @args2 } catch { 'rejected' }
}
```

Note: `ValidatePattern` is case-insensitive, so `'^[a-z]+$'` alone accepts `Shop`; `Shop1` is rejected by the digit. Use `'(?-i)^[a-z]+$'` to forbid upper case.

## Exercise: parameter sets

Write `Get-Item2` with set `ByPath` (`-Path`, mandatory, position 0, default set) and set `ById` (`-Id`, mandatory int). Output `$PSCmdlet.ParameterSetName`.

```powershell exercise id=psets
# TODO
Get-Item2 'C:\x'
Get-Item2 -Id 5
```

```text expect id=psets
ByPath
ById
```

```powershell solution id=psets
function Get-Item2 {
    [CmdletBinding(DefaultParameterSetName = 'ByPath')]
    param(
        [Parameter(Mandatory, Position = 0, ParameterSetName = 'ByPath')] [string] $Path,
        [Parameter(Mandatory, ParameterSetName = 'ById')] [int] $Id
    )
    $PSCmdlet.ParameterSetName
}
Get-Item2 'C:\x'
Get-Item2 -Id 5
```

## Interview check

**Q: What does `[CmdletBinding()]` give a function?**
> Common parameters (`-Verbose`, `-ErrorAction`, `-WhatIf` if SupportsShouldProcess...), `$PSCmdlet`, strict parameter binding (no stray `$args`), and cmdlet-like behaviour for preferences and pipeline handling.

**Q: Why use validation attributes instead of `if` checks in the body?**
> They run before the body, give standard errors that name the parameter, show up in help/syntax, and `ValidateSet` drives tab completion. Less code, consistent UX.

**Q: How do you know if a parameter was passed or just defaulted?**
> `$PSBoundParameters.ContainsKey('Name')`. Defaults do not appear in `$PSBoundParameters`.

**Q: What are parameter sets for?**
> Mutually exclusive groups of parameters, each a different way of calling the command. PowerShell picks the set from the parameters supplied (or `DefaultParameterSetName`) and errors on ambiguous combinations. `$PSCmdlet.ParameterSetName` tells you which one bound.

**Q: What happens with a missing Mandatory parameter in CI?**
> Interactively, PowerShell prompts. In a non-interactive host (`-NonInteractive`, CI agents) it errors out instead, which is what you want; never rely on prompts in automation.
