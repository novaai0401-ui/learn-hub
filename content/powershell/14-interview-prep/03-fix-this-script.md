---
title: Fix this script
description: A take-home style round with buggy real-world scripts; find every bug, explain it, and fix it, with checked exercises.
minutes: 25
objectives:
  - Spot the common PowerShell bugs on sight
  - Explain each bug's mechanism, not just the fix
  - Refactor a script into a production-grade function
---

## Explain it like I'm 10

Some interviews hand you real-looking scripts that are full of bugs and ask you to find, explain and fix each one. This lesson has three such rounds: a log cleaner, a report builder and a deploy step.

Think of a "spot the mistakes" page in a puzzle book, but for code. Experienced detectives check the usual hiding spots first: errors that are silently ignored, arrays grown with +=, text instead of objects, exit codes never checked, and dangerous delete commands without -WhatIf.

Tiny example: a log cleaner runs Remove-Item on old files inside a try block, but the errors are non-terminating, so catch never runs and failures go unnoticed. The fix: add -ErrorAction Stop.

A small linter at the end checks round 1 automatically.

Words to know:
- **Take-home round**: an interview task you solve in your own time.
- **Bug**: a mistake that makes code misbehave.
- **Root cause**: the real reason behind a bug.
- **Lint**: an automatic check for common mistakes.

Interviewers hand you a script and ask "what is wrong with this?" Read each one, list the bugs, then check against the notes.

## Round 1: the log cleaner

```powershell
# Deletes logs older than $days in $path
param($path, $days)
$files = ls $path -recurse | ? { $_.LastWriteTime -lt (Get-Date).AddDays($days) }
foreach ($f in $files) {
    try { rm $f.FullName }
    catch { Write-Host "failed $f" }
}
Write-Host "deleted $($files.count) files"
```

Bugs:

1. `AddDays($days)` should be `AddDays(-$days)`: as written it deletes everything older than a date in the **future**, i.e. every file.
2. No validation: an empty `$path` makes `ls` list the **current directory** recursively. Use `[Parameter(Mandatory)] [ValidateScript({ Test-Path -LiteralPath $_ -PathType Container })]`.
3. Directories are included (`-File` missing), and `rm` on a directory with contents prompts or fails.
4. `try/catch` never fires: `Remove-Item` failures are non-terminating. Add `-ErrorAction Stop`.
5. No `-WhatIf` support for a destructive script; no `SupportsShouldProcess`.
6. Aliases (`ls`, `?`, `rm`) and `Write-Host` for results: not capturable, PSSA warnings.
7. The count reports files **found**, not deleted, and `$files.count` is wrong in spirit if nothing matched (it is 0 or `$null` on old versions).
8. `-Path` with wildcards: use `-LiteralPath`.

Fixed:

```powershell
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)] [ValidateScript({ Test-Path -LiteralPath $_ -PathType Container })] [string] $Path,
    [ValidateRange(1, 3650)] [int] $Days = 30
)
$cutoff = (Get-Date).AddDays(-$Days)
$deleted = 0; $failed = 0
foreach ($f in Get-ChildItem -LiteralPath $Path -Recurse -File -Filter *.log | Where-Object LastWriteTime -lt $cutoff) {
    if ($PSCmdlet.ShouldProcess($f.FullName, 'Delete')) {
        try { Remove-Item -LiteralPath $f.FullName -ErrorAction Stop; $deleted++ }
        catch { $failed++; Write-Warning "failed to delete $($f.FullName): $($_.Exception.Message)" }
    }
}
[pscustomobject]@{ Deleted = $deleted; Failed = $failed; Cutoff = $cutoff }
```

## Round 2: the report builder

```powershell
function Get-Report($servers) {
    $report = @()
    foreach ($s in $servers) {
        $obj = New-Object PSObject
        $obj | Add-Member NoteProperty Name $s
        $obj | Add-Member NoteProperty Up (Test-Connection $s -Count 1 -Quiet)
        $report += $obj
    }
    $report | Format-Table
    return $report
}
$r = Get-Report('web01', 'web02')
$r | Export-Csv report.csv
```

Bugs: `Get-Report('web01','web02')` passes one array (works by luck here, but it is method syntax); `$report += $obj` is O(n^2); `Format-Table` inside the function emits formatting objects **into the output**, so `$r` contains format records plus the objects and `Export-Csv` writes garbage; `New-Object`+`Add-Member` is slow and verbose; `Export-Csv` lacks `-NoTypeInformation` on 5.1; `Test-Connection` per host is sequential (consider `-AsJob`/parallel or `Test-Connection -TargetName a,b` in 7).

```powershell
function Get-Report {
    [CmdletBinding()]
    param([Parameter(Mandatory, ValueFromPipeline)] [string[]] $ComputerName)
    process {
        foreach ($c in $ComputerName) {
            [pscustomobject]@{ Name = $c; Up = Test-Connection -ComputerName $c -Count 1 -Quiet }
        }
    }
}
$r = Get-Report -ComputerName web01, web02
$r | Export-Csv report.csv -NoTypeInformation
$r | Format-Table          # display at the call site only
```

## Round 3: the deploy step

```powershell
$ErrorActionPreference = 'Stop'
$version = Read-Host 'version?'
cd C:\build
iex "msbuild app.sln /p:Version=$version"
if ($?) { Copy-Item .\bin\* \\prod\app -Recurse -Force }
"deployed $version"
```

Bugs: `Read-Host` in a pipeline hangs or fails (non-interactive) - take a validated parameter; `iex` with user input is command injection (`1.0; Remove-Item ...`); `$ErrorActionPreference` does not make msbuild's non-zero exit code throw (5.1/7.3-): check `$LASTEXITCODE`; `$?` after `iex` reflects iex itself, not reliably msbuild; `cd` changes the caller's location (use `Push-Location`/`Pop-Location` in `try/finally`, or absolute paths); copying straight to prod with no backup or atomic switch; "deployed" prints even when nothing was copied.

## Exercise: fix the date filter

The function must return names of files older than `$Days` days relative to the fixed date `$Now`, sorted. It currently returns the wrong set. Fix it.

```powershell exercise id=fix-age
$files = @(
    [pscustomobject]@{ Name = 'old.log'; LastWriteTime = [datetime]'2024-01-01' }
    [pscustomobject]@{ Name = 'mid.log'; LastWriteTime = [datetime]'2024-02-20' }
    [pscustomobject]@{ Name = 'new.log'; LastWriteTime = [datetime]'2024-02-28' }
)
function Get-Stale($Items, [int] $Days, [datetime] $Now) {
    $Items | Where-Object { $_.LastWriteTime -lt $Now.AddDays($Days) } | Sort-Object Name | ForEach-Object Name
}
Get-Stale -Items $files -Days 7 -Now ([datetime]'2024-03-01')
```

```text expect id=fix-age
mid.log
old.log
```

```powershell solution id=fix-age
$files = @(
    [pscustomobject]@{ Name = 'old.log'; LastWriteTime = [datetime]'2024-01-01' }
    [pscustomobject]@{ Name = 'mid.log'; LastWriteTime = [datetime]'2024-02-20' }
    [pscustomobject]@{ Name = 'new.log'; LastWriteTime = [datetime]'2024-02-28' }
)
function Get-Stale($Items, [int] $Days, [datetime] $Now) {
    $Items | Where-Object { $_.LastWriteTime -lt $Now.AddDays(-$Days) } | Sort-Object Name | ForEach-Object Name
}
Get-Stale -Items $files -Days 7 -Now ([datetime]'2024-03-01')
```

The cutoff is 2024-02-23: `mid.log` (02-20) and `old.log` are older; `new.log` (02-28) is not.

## Exercise: fix the leaking report

`Get-Summary` should return exactly two objects. It leaks extra output. Fix the function body (three bugs) so the call prints `2` then `a:1` and `b:2`.

```powershell exercise id=fix-leak
function Get-Summary {
    $list = [System.Collections.ArrayList]::new()
    $list.Add([pscustomobject]@{ K = 'a'; V = 1 })
    $list.Add([pscustomobject]@{ K = 'b'; V = 2 })
    "built $($list.Count) rows"
    $list | Format-Table
    $list
}
$r = @(Get-Summary)
$r.Count
$r | ForEach-Object { "$($_.K):$($_.V)" }
```

```text expect id=fix-leak
2
a:1
b:2
```

```powershell solution id=fix-leak
function Get-Summary {
    $list = [System.Collections.Generic.List[object]]::new()
    $list.Add([pscustomobject]@{ K = 'a'; V = 1 })
    $list.Add([pscustomobject]@{ K = 'b'; V = 2 })
    Write-Verbose "built $($list.Count) rows"
    $list
}
$r = @(Get-Summary)
$r.Count
$r | ForEach-Object { "$($_.K):$($_.V)" }
```

## Exercise: fix the null check

`Test-HasMissing` should return `True` when any element of the list is `$null`. Predict what the buggy version returns for each list, then fix it.

```powershell exercise id=fix-null
function Test-HasMissing($List) { [bool]($List -eq $null) }
Test-HasMissing @(1, $null, 3)
Test-HasMissing @($null)
Test-HasMissing @(1, 2)
```

```text expect id=fix-null
True
True
False
```

```powershell solution id=fix-null
function Test-HasMissing($List) { @($List | Where-Object { $null -eq $_ }).Count -gt 0 }
Test-HasMissing @(1, $null, 3)
Test-HasMissing @($null)
Test-HasMissing @(1, 2)
```

`$List -eq $null` filters, returning an array of the null elements; converting a one-element array to bool uses that element's truthiness, and `$null` is falsy, so the buggy version returns `False` for both of the first two lists (it would return `True` only if two or more elements were null). Counting matches avoids truthiness entirely. (Note that `$null -eq $List` is the right way to ask whether the list *itself* is null, which is a different question.)

## A runnable lint of round 1

```powershell run
$script = @'
param($path, $days)
$files = ls $path -recurse | ? { $_.LastWriteTime -lt (Get-Date).AddDays($days) }
foreach ($f in $files) { try { rm $f.FullName } catch { Write-Host "failed $f" } }
'@
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($script, [ref]$t, [ref]$e)
$ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true) | ForEach-Object {
    $name = $_.GetCommandName()
    $a = Get-Alias | Where-Object Name -eq $name
    if ($a) { "alias '$name' -> $($a.Definition)" }
    elseif ($name -eq 'Write-Host') { 'Write-Host used for output' }
}
if (-not ($ast.Find({ param($n) $n -is [System.Management.Automation.Language.AttributeAst] -and $n.TypeName.Name -eq 'CmdletBinding' }, $true))) { 'no [CmdletBinding()]: no -WhatIf, no common parameters' }
```

## Interview check

**Q: Why does `try { Remove-Item x } catch { }` not catch failures?**
> Remove-Item reports per-item failures as non-terminating errors. Add `-ErrorAction Stop` (or set the preference) to make them catchable.

**Q: What is wrong with `Format-Table` inside a function?**
> Its formatting records become part of the function's output, so callers receive display objects instead of data; exports and filters break. Return objects; format at the call site.

**Q: Why is `iex "tool $userInput"` a bug even in an internal script?**
> It is command injection: input becomes code. Internal scripts get reused with untrusted input (tickets, CI parameters). Call the tool directly with separate arguments.

**Q: What does `$?` after a native command tell you?**
> In 7.x it reflects the exit code (non-zero means `$false`); in 5.1 it can be unreliable, especially with redirection. Check `$LASTEXITCODE` explicitly.

**Q: Why is an empty `$Path` dangerous in `Get-ChildItem $Path -Recurse | Remove-Item`?**
> An empty/null `-Path` means the current location, so the script operates on whatever folder it happens to be run from. Validate with `Mandatory` and `ValidateNotNullOrEmpty`/`ValidateScript`, and use StrictMode to catch unset variables.
