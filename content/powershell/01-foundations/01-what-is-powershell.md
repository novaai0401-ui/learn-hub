---
title: What PowerShell is
description: A shell and scripting language whose pipeline carries .NET objects, and how Windows PowerShell 5.1 differs from PowerShell 7.
minutes: 14
objectives:
  - Explain "objects, not text" and why it matters
  - Tell Windows PowerShell 5.1 and PowerShell 7 apart
  - Inspect the type and members of any value
---

## Explain it like I'm 10

PowerShell is a shell and a scripting language made by Microsoft. Its big idea is that commands pass whole objects to each other, not just lines of text. There are two versions in use: the older Windows PowerShell 5.1 and the newer, cross-platform PowerShell 7.

Think of passing things between friends. Older shells pass notes with words on them, so the next friend has to read and guess. PowerShell passes the actual toy, with its parts already labelled: colour, size, name. Nobody has to guess.

Tiny example: Get-Process gives a list of process objects. Each one has a Name and an Id you can read directly, like $p.Name, instead of cutting text into columns. The neat table you see on screen is only drawn at the end.

Words to know:
- **Shell**: a program where you type commands.
- **Object**: a bundle of named values (properties) and actions (methods).
- **Property**: one named value on an object, like Name.
- **.NET**: the Microsoft platform whose objects PowerShell uses.
- **Windows PowerShell 5.1 / PowerShell 7**: the old Windows-only version and the new version for every system.
- **Host / formatting**: the program showing output, which turns objects into text only for display.

## The one-sentence answer

PowerShell is a command shell and scripting language built on **.NET**. Every command emits **.NET objects**, not lines of text, and the pipeline passes those objects, with their properties and methods, to the next command.

In bash, `ls -l | awk '{print $5}'` cuts column 5 out of text and hopes the format never changes. In PowerShell, `Get-ChildItem | Select-Object Length` reads a **property** called `Length` from `System.IO.FileInfo` objects. Nothing is parsed, so locale, column widths and spaces in names cannot break it.

Text only appears at the very end: when objects reach the host, the **formatting system** (`Out-Default`, then `Format-Table`/`Format-List` driven by format.ps1xml views) turns them into what you see. That is why `Get-Process | Format-Table | Sort-Object CPU` is a bug: after `Format-Table` you no longer have processes, only formatting records.

## Two products, one language

| | Windows PowerShell 5.1 | PowerShell 7.x |
|---|---|---|
| Executable | `powershell.exe` | `pwsh` / `pwsh.exe` |
| Runtime | .NET Framework 4.x | modern .NET: 7.6 LTS (18 March 2026, .NET 10, supported to Nov 2028) is current; 7.4 LTS (.NET 8) and 7.5 Stable (.NET 9) both end support on 10 Nov 2026 |
| Platforms | Windows only, ships in Windows | Windows, Linux, macOS, installs side by side |
| Status | Maintenance only, security fixes | Active development |
| Default file encoding | Varies by cmdlet (UTF-16 LE for `Out-File`/`>`, ANSI for `Set-Content`) | UTF-8 **without** BOM everywhere |
| New syntax | none | `&&`/`||`, ternary `a ? b : c`, `??`/`??=`, `?.`, `ForEach-Object -Parallel`, `ConvertFrom-Json -AsHashtable` |
| Remoting | WinRM | WinRM (on Windows) and SSH |

`$PSVersionTable.PSVersion` tells you which one you are in; `$PSVersionTable.PSEdition` is `Desktop` (5.1) or `Core` (6+). Many Windows-only modules that need 5.1 can be loaded in 7 through the **Windows PowerShell compatibility** layer (`Import-Module X -UseWindowsPowerShell`), which proxies them through a hidden 5.1 process, so you get deserialized objects back.

> The cells in this track run in PowerShell 7 if `pwsh` is installed, otherwise Windows PowerShell 5.1. Every runnable cell is written to give identical output on both. 7-only syntax appears in static fences.

## Everything is an object

```powershell run
$n = 42
$s = "hello"
$d = [datetime]'2024-03-01'
$n.GetType().FullName
$s.GetType().FullName
$d.GetType().FullName
$s.ToUpper()
$s.Length
$d.AddDays(30).ToString('yyyy-MM-dd')
$d.DayOfWeek
```

A string is a `System.String`, so every .NET method of `String` is there. A date is a `System.DateTime`. `DayOfWeek` is an enum, which prints as its name. Note that a bare expression on a line is **output**: there is no `echo` needed. Anything not captured or discarded goes to the success stream.

You can call static .NET members directly with `[Type]::Member`:

```powershell run
[math]::Max(3, 9)
[System.IO.Path]::GetExtension('report.final.csv')
[string]::IsNullOrEmpty('')
[int]::MaxValue
```

## Commands emit objects, the host formats them

```powershell run
$item = New-Item -ItemType File -Name 'notes.txt'
$item.GetType().Name
$item.Name
$item.Extension
$item.Length
(Get-ChildItem).Count
```

`New-Item` returned a `FileInfo` object. We read `.Name` and `.Extension` as properties; no text parsing. The cell runs in a fresh temp folder that holds only `cell.ps1` (the file the runner saved your code to), so the count is 2. A new empty file has `Length` 0.

## Exercise: read properties, not text

Create files `a.log`, `b.txt` and `c.log` in the current folder, then print only the **names** of the `.log` files, one per line, sorted by name. Use `Get-ChildItem` and a property, not string parsing.

```powershell exercise id=log-names
'a.log','b.txt','c.log' | ForEach-Object { New-Item -ItemType File -Name $_ | Out-Null }
# TODO: list *.log files and print their Name property, sorted
```

```text expect id=log-names
a.log
c.log
```

```powershell solution id=log-names
'a.log','b.txt','c.log' | ForEach-Object { New-Item -ItemType File -Name $_ | Out-Null }
Get-ChildItem -Filter *.log | Sort-Object Name | ForEach-Object { $_.Name }
```

## Exercise: .NET from the shell

Print the short type name (`Name`, not `FullName`) of `3.5`, of `@(1,2)`, and of `@{a=1}`, one per line.

```powershell exercise id=type-names
# TODO: print the short type names of 3.5, @(1,2) and @{a=1}
```

```text expect id=type-names
Double
Object[]
Hashtable
```

```powershell solution id=type-names
(3.5).GetType().Name
(@(1,2)).GetType().Name
(@{a=1}).GetType().Name
```

## Interview check

**Q: What does "PowerShell passes objects, not text" actually buy you?**
> Commands bind to typed properties instead of parsing columns, so scripts do not break when output formatting, locale or column widths change. You can sort, filter and group on real types (dates sort as dates, sizes as numbers) and call .NET methods on the values. Text is produced only at the end by the formatting system.

**Q: What is the difference between Windows PowerShell 5.1 and PowerShell 7?**
> 5.1 (`powershell.exe`) runs on .NET Framework, is Windows-only, ships in the OS and only gets security fixes. 7 (`pwsh`) runs on modern .NET, is cross-platform, installs side by side, defaults to UTF-8 without BOM, supports SSH remoting, and adds `&&`/`||`, ternary, null-coalescing, `ForEach-Object -Parallel` and more. 7.6 (on .NET 10) is the current LTS; 7.4 LTS and 7.5 Stable reach end of support on 10 November 2026, because PowerShell follows the .NET lifecycle of the runtime it is built on.

**Q: Why is `Get-Service | Format-Table | Where-Object Status -eq Running` wrong?**
> `Format-Table` emits formatting objects, not services, so `Where-Object` sees no `Status` property. Format cmdlets belong at the very end of a pipeline, only for display; never return their output from a function.

**Q: How do you call a .NET static method?**
> `[TypeName]::Method(args)`, for example `[math]::Round(2.5)` or `[IO.Path]::Combine('a','b')`. Instance methods use dot syntax on the value, e.g. `'abc'.ToUpper()`. Method calls use parentheses and commas, unlike command calls.

**Q: How can you tell which PowerShell a script is running in, and why check?**
> `$PSVersionTable.PSVersion` and `$PSVersionTable.PSEdition` (`Desktop` vs `Core`). Defaults (encoding, operators, available modules) differ; scripts declare a minimum with `#Requires -Version 7.2` or `#Requires -PSEdition Core` so they fail fast instead of half-running.
