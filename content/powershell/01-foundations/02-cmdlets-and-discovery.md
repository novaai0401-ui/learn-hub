---
title: Cmdlets, Verb-Noun and discovery
description: How commands are named and found, and the three discovery cmdlets you use every day, Get-Command, Get-Help and Get-Member.
minutes: 14
objectives:
  - Explain the Verb-Noun convention and approved verbs
  - Distinguish cmdlets, functions, aliases and applications
  - Use Get-Command, Get-Help and Get-Member to learn any command
---

## Explain it like I'm 10

PowerShell commands follow a simple naming pattern, Verb-Noun, like Get-Process or Stop-Service. Three commands help you discover everything else: one to find commands, one to read their manual, and one to see what an object contains.

Think of a big library. Get-Command is the catalogue: "show me every book about services". Get-Help is reading the back cover and instructions. Get-Member is opening a box you were handed and listing what is inside.

Tiny example: Get-Command -Noun Service lists Get-Service, Start-Service and friends. Get-Help Get-Service -Examples shows sample uses. Get-Service | Get-Member shows that each service has Name and Status properties.

Words to know:
- **Cmdlet**: a built-in PowerShell command written in .NET.
- **Verb-Noun**: the naming pattern, using an approved list of verbs.
- **Alias**: a short nickname, like ls for Get-ChildItem.
- **Get-Command**: finds commands by name, verb or noun.
- **Get-Help**: shows documentation and examples.
- **Get-Member**: lists an object's type, properties and methods.

## Command types

| Type | What it is | Example |
|---|---|---|
| **Cmdlet** | A compiled .NET class deriving from `Cmdlet`/`PSCmdlet` | `Get-ChildItem` |
| **Function** | PowerShell code; "advanced functions" behave like cmdlets | `prompt`, your own `Get-Thing` |
| **Alias** | Another name for a command | `ls`, `dir`, `gci` point to `Get-ChildItem` |
| **Application** | An external executable on `PATH` | `git.exe`, `ping.exe` |
| **ExternalScript** | A `.ps1` file | `.\deploy.ps1` |

When names clash, PowerShell resolves in this order: **alias, function, cmdlet, external application**. That is why `curl` as an alias for `Invoke-WebRequest` in 5.1 confused everyone expecting curl.exe (PowerShell 7 removed the `curl`/`wget` aliases on Windows). Force a specific command with a module-qualified name (`Microsoft.PowerShell.Management\Get-ChildItem`) or the extension (`curl.exe`).

## Verb-Noun

Cmdlet names are `Verb-Noun` with a **singular** noun: `Get-Process`, `Stop-Service`, `New-Item`. The verb comes from an approved list (`Get-Verb`), grouped into Common, Data, Lifecycle, Diagnostic, Communications, Security and Other. An unapproved verb in a module makes `Import-Module` print a warning, and PSScriptAnalyzer flags it (`PSUseApprovedVerbs`).

```powershell run
(Get-Command Get-ChildItem).CommandType
(Get-Alias gci).Definition
(Get-Verb -Verb Get).Group
(Get-Verb -Verb Remove).Group
(Get-Verb -Verb Invoke).Group
```

## Get-Command: find commands

```powershell
Get-Command -Verb Get -Noun *Service*        # by verb and noun
Get-Command *json*                           # by wildcard
Get-Command -Module Microsoft.PowerShell.Utility
Get-Command git -CommandType Application     # where is git.exe?
(Get-Command Get-Item).Parameters.Keys       # parameter names
Get-Command Get-ChildItem -Syntax            # parameter sets
```

```powershell run
Get-Command ConvertTo-Json, ConvertFrom-Json | Sort-Object Name | ForEach-Object { '{0} ({1})' -f $_.Name, $_.CommandType }
(Get-Command Get-ChildItem).Parameters.ContainsKey('Recurse')
```

## Get-Help: read the manual

```powershell
Update-Help -UICulture en-US        # download help (AllUsers scope needs admin on 5.1)
Get-Help Get-ChildItem -Examples
Get-Help Get-ChildItem -Parameter Recurse
Get-Help Get-ChildItem -Online
Get-Help about_Pipelines             # conceptual about_ topics
```

Help comes from comment-based help in functions or from XML (MAML) files for cmdlets. `-Full` shows each parameter's **Accept pipeline input** setting, its position and whether it is required; that is what you need to reason about parameter binding (next module).

## Get-Member: what is this object?

`Get-Member` (alias `gm`) is the most important discovery tool. It lists the **type** and **members** of whatever reaches it through the pipeline: properties, methods, NoteProperties, ScriptProperties and AliasProperties added by the extended type system.

```powershell run
$f = New-Item -ItemType File -Name 'x.txt'
($f | Get-Member).TypeName | Select-Object -Unique
$f | Get-Member -MemberType Property -Name Length, Name, Extension | ForEach-Object { '{0} {1}' -f $_.MemberType, $_.Name }
'abc' | Get-Member -Name ToUpper | ForEach-Object { $_.MemberType }
```

A classic trap: `@(1,'a') | Get-Member` shows `Int32` and `String`, because the pipeline **unrolls** the array. To see the array itself use `Get-Member -InputObject` or the unary comma.

```powershell run
(@(1, 'a') | Get-Member).TypeName | Select-Object -Unique
(Get-Member -InputObject @(1, 'a')).TypeName | Select-Object -Unique
```

## Exercise: discovery

Print, one per line: the `CommandType` of `Get-Content`, the command that alias `gc` points to, and whether `Get-Content` has a parameter called `Tail`.

```powershell exercise id=discover
# TODO: three lines using Get-Command and Get-Alias
```

```text expect id=discover
Cmdlet
Get-Content
True
```

```powershell solution id=discover
(Get-Command Get-Content).CommandType
(Get-Alias gc).Definition
(Get-Command Get-Content).Parameters.ContainsKey('Tail')
```

## Exercise: members

Print the names of the **methods** of a string that start with `Trim`, sorted, one per line. (Get-Member returns one entry per method name, overloads included.)

```powershell exercise id=trim-methods
# TODO: Get-Member on a string, methods only, names like Trim*
```

```text expect id=trim-methods
Trim
TrimEnd
TrimStart
```

```powershell solution id=trim-methods
'x' | Get-Member -MemberType Method -Name Trim* | Sort-Object Name | ForEach-Object { $_.Name }
```

## Interview check

**Q: Why the Verb-Noun convention and approved verbs?**
> Discoverability and predictability: if you know the noun you can guess every verb (`Get-/Set-/New-/Remove-Service`), and `Get-Command -Noun` finds them. Approved verbs keep modules consistent; unapproved ones trigger an `Import-Module` warning and a PSScriptAnalyzer rule.

**Q: In what order does PowerShell resolve a command name?**
> Alias, then function, then cmdlet, then external application or script on PATH. Use module-qualified names or the `.exe` extension to pick a specific one.

**Q: How do you find out what properties an object has?**
> Pipe it to `Get-Member`, or `Select-Object *` / `Format-List *` to see values. `Get-Member -Force` also shows hidden intrinsic members like `psobject` and `pstypenames`.

**Q: Why might `$array | Get-Member` mislead you?**
> The pipeline unrolls collections, so you see the element types, not `Object[]`. Use `Get-Member -InputObject $array` or `,$array | Get-Member`.

**Q: Where does Get-Help content come from and why can it be empty?**
> From MAML XML help files for compiled cmdlets and from comment-based help for functions. Help is not fully shipped in the box; you run `Update-Help` (or `Save-Help` plus `Update-Help -SourcePath` for offline machines). Without it you only get auto-generated syntax.
