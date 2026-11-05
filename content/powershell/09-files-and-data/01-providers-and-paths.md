---
title: Providers, drives and paths
description: The provider model (FileSystem, Registry, Env, Variable, Function, Cert), the *-Item cmdlets, Get-ChildItem options, Test-Path, Join-Path, Split-Path, -LiteralPath and relative-path pitfalls.
minutes: 14
objectives:
  - Explain providers and PSDrives
  - Navigate and query items with the *-Item and *-ChildItem cmdlets
  - Build and test paths safely
---

## Explain it like I'm 10

PowerShell treats many different stores like drives you can browse: the file system, the Windows registry, environment variables, certificates and more. The same commands, like Get-ChildItem, work on all of them.

Think of a set of different cupboards that all open with the same key and have the same shelf labels. One cupboard holds files, one holds settings, one holds environment values. You learn one way to look in cupboards and use it everywhere.

Tiny example: Get-ChildItem C:\ lists files. Get-ChildItem Env: lists environment variables. Join-Path C:\data report.csv builds C:\data\report.csv safely. Test-Path C:\data asks "does this exist?".

Some file names contain [ ] which PowerShell treats as a wildcard; -LiteralPath turns that off.

Words to know:
- **Provider**: an adapter that makes a store look like a drive.
- **PSDrive**: a drive name like C:, HKLM: or Env:.
- **Item cmdlets**: Get-Item, New-Item, Remove-Item and friends.
- **Get-ChildItem**: lists items in a location, with -Recurse and -Filter.
- **Join-Path / Split-Path**: build and take apart paths.
- **-LiteralPath**: use the path exactly, with no wildcards.
- **Relative path**: a path based on the current location.

## Providers

A **provider** exposes a data store as a drive with a file-system-like hierarchy, so the same cmdlets work on files, the registry, environment variables, certificates and more.

| Provider | Drives | Example |
|---|---|---|
| FileSystem | `C:`, `D:`, `/` | `Get-ChildItem C:\Windows` |
| Registry (Windows) | `HKLM:`, `HKCU:` | `Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion` |
| Environment | `Env:` | `Get-ChildItem Env:` |
| Variable | `Variable:` | `Test-Path Variable:\PSVersionTable` |
| Function / Alias | `Function:`, `Alias:` | `Get-ChildItem Function:\prompt` |
| Certificate (Windows) | `Cert:` | `Get-ChildItem Cert:\CurrentUser\My` |
| WSMan (Windows) | `WSMan:` | WinRM configuration |

```powershell run
(Get-PSProvider | Where-Object Name -in 'FileSystem', 'Environment', 'Variable', 'Function' | Sort-Object Name).Name -join ','
$env:LH_DEMO = 'x'
(Get-Item Env:LH_DEMO).Value
Test-Path Variable:\LH_NOPE
Test-Path Function:\Get-Verb
New-PSDrive -Name Work -PSProvider FileSystem -Root . | Out-Null
New-Item -Path Work:\made-on-drive.txt -ItemType File | Out-Null
Test-Path .\made-on-drive.txt
```

The core verbs: `Get-Item`, `Get-ChildItem`, `New-Item`, `Copy-Item`, `Move-Item`, `Rename-Item`, `Remove-Item`, `Get-ItemProperty`/`Set-ItemProperty`, `Get-Content`/`Set-Content`, `Get-Location`/`Set-Location`/`Push-Location`/`Pop-Location`.

## Get-ChildItem

```powershell run
New-Item -ItemType Directory -Path src\lib, logs | Out-Null
'a.ps1', 'src\b.ps1', 'src\lib\c.psm1', 'logs\x.log' | ForEach-Object { Set-Content -Path $_ -Value '1' }
(Get-ChildItem -Recurse -File -Filter *.ps1 | Sort-Object Name).Name -join ','
(Get-ChildItem -Recurse -File -Include *.ps1, *.psm1 | Sort-Object Name).Name -join ','
(Get-ChildItem -Directory | Sort-Object Name).Name -join ','
(Get-ChildItem -Recurse -Depth 0 -File).Count
(Get-ChildItem -Recurse -File -Exclude *.log | Measure-Object).Count
```

`cell.ps1` in the output is the file the cell runner saved this code to, which lives in the same folder.

* `-Filter` is passed to the provider (fast, Win32 wildcard semantics, one pattern).
* `-Include`/`-Exclude` are evaluated by PowerShell (slower, many patterns). Without `-Recurse`, `-Include` only works if the path ends in `\*`, a long-standing trap.
* `-File`, `-Directory`, `-Hidden`, `-Force` (show hidden/system), `-Depth` (3.0+ with `-Recurse`).

## Building and testing paths

```powershell run
New-Item -ItemType Directory -Name src | Out-Null
Join-Path -Path 'C:\deploy' -ChildPath 'app\config.json'
Join-Path (Join-Path 'base' 'a') 'b.txt'
Split-Path -Path 'C:\deploy\app\config.json' -Leaf
Split-Path -Path 'C:\deploy\app\config.json' -Parent
[IO.Path]::GetFileNameWithoutExtension('config.prod.json')
[IO.Path]::ChangeExtension('report.csv', '.xlsx')
Test-Path -Path 'src' -PathType Container
Test-Path -Path 'src' -PathType Leaf
Test-Path -Path 'nope\*.log'
```

* `Join-Path` handles separators for you; on 7 it takes extra children: `Join-Path a b c` (`-AdditionalChildPath`). On 5.1, nest calls or use `[IO.Path]::Combine('a','b','c')`.
* Never build paths with string concatenation (`"$dir\$file"` breaks on Linux and doubles separators).
* `-LiteralPath` treats `[` `]` `*` literally; use it for any path that came from data, otherwise a file called `report[1].txt` is a wildcard pattern.
* In scripts, anchor paths to the script, not the caller's working directory: `Join-Path $PSScriptRoot 'config.json'`.
* .NET methods resolve relative paths against the **process** current directory (`[Environment]::CurrentDirectory`), which does not follow `Set-Location`. Pass full paths to .NET: `(Resolve-Path x).ProviderPath` or `$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath('x')`.

```powershell run
Set-Content -LiteralPath 'report[1].txt' -Value 'data'
Test-Path -Path 'report[1].txt'          # wildcard: matches report1.txt, not this file
Test-Path -LiteralPath 'report[1].txt'
```

## Exercise: inventory a tree

Create the tree below, then print the relative paths of all `.json` files under `conf` (recursively), using `/` as separator, sorted.

```powershell exercise id=tree
'conf\base.json', 'conf\env\dev.json', 'conf\env\prod.json', 'conf\readme.md' | ForEach-Object {
    New-Item -ItemType File -Path $_ -Force | Out-Null
}
$root = (Resolve-Path conf).ProviderPath
# TODO: Get-ChildItem -Recurse -Filter *.json, make each FullName relative to $root
```

```text expect id=tree
base.json
env/dev.json
env/prod.json
```

```powershell solution id=tree
'conf\base.json', 'conf\env\dev.json', 'conf\env\prod.json', 'conf\readme.md' | ForEach-Object {
    New-Item -ItemType File -Path $_ -Force | Out-Null
}
$root = (Resolve-Path conf).ProviderPath
Get-ChildItem -Path conf -Recurse -File -Filter *.json |
    ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') } |
    Sort-Object
```

## Exercise: safe path checks

Print `missing`, `file` or `folder` for each of the three paths. Note one name contains brackets.

```powershell exercise id=pathkind
New-Item -ItemType Directory -Name data | Out-Null
Set-Content -LiteralPath 'log[2].txt' -Value x
foreach ($p in 'data', 'log[2].txt', 'ghost.txt') {
    # TODO: use Test-Path -LiteralPath with -PathType
}
```

```text expect id=pathkind
folder
file
missing
```

```powershell solution id=pathkind
New-Item -ItemType Directory -Name data | Out-Null
Set-Content -LiteralPath 'log[2].txt' -Value x
foreach ($p in 'data', 'log[2].txt', 'ghost.txt') {
    if (Test-Path -LiteralPath $p -PathType Container) { 'folder' }
    elseif (Test-Path -LiteralPath $p -PathType Leaf) { 'file' }
    else { 'missing' }
}
```

## Interview check

**Q: What is a PowerShell provider?**
> An adapter that presents a data store (file system, registry, environment, certificates, variables, functions, WSMan) as drives with paths, so the generic `*-Item`/`*-ChildItem`/`*-Content` cmdlets work on all of them.

**Q: `-Filter` vs `-Include`?**
> `-Filter` is handed to the provider and is fast but supports one simple pattern. `-Include`/`-Exclude` are applied by PowerShell after retrieval, support multiple patterns, and without `-Recurse` need a trailing `\*` in the path.

**Q: When must you use `-LiteralPath`?**
> When the path may contain wildcard characters (`[`, `]`, `*`, `?`), typically paths from data or user input. `-Path` would interpret them as patterns.

**Q: Why does `[IO.File]::ReadAllText('x.txt')` read the wrong file after `Set-Location`?**
> .NET uses the process working directory, which `Set-Location` does not change. Resolve to a full path first (`Resolve-Path`, `$PSScriptRoot`, `Convert-Path`).

**Q: How do you reference a file next to the running script?**
> `Join-Path $PSScriptRoot 'file.json'`. `$PSScriptRoot` is the script's folder regardless of the caller's current directory.
