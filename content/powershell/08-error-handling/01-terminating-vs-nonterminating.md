---
title: Terminating vs non-terminating errors
description: The two kinds of errors, ErrorRecord anatomy, -ErrorAction and $ErrorActionPreference, -ErrorVariable, $Error and $?.
minutes: 15
objectives:
  - Distinguish terminating and non-terminating errors
  - Control behaviour with -ErrorAction and $ErrorActionPreference
  - Inspect ErrorRecord, $Error and -ErrorVariable
---

## Two kinds of errors

| | Non-terminating | Terminating |
|---|---|---|
| Raised by | `Write-Error`, most cmdlet failures on one item (`Get-Item nope`) | `throw`, .NET exceptions, `$PSCmdlet.ThrowTerminatingError()`, parse/binding errors, `-ErrorAction Stop` |
| Effect | Error written to stream 2, **execution continues** with the next statement / item | Stops the current statement/pipeline and unwinds to the nearest `try`/`trap` |
| Caught by `try/catch`? | **No** (unless converted with `-ErrorAction Stop`) | Yes |

The classic bug: wrapping `Get-Item` in `try/catch` and wondering why the catch never runs.

```powershell run
try {
    Get-Item -Path nope -ErrorAction SilentlyContinue
    'still running: the error was non-terminating, catch did not fire'
} catch { 'caught' }

try {
    Get-Item -Path nope -ErrorAction Stop
    'not printed'
} catch { "caught: $($_.FullyQualifiedErrorId)" }
```

(First block uses `SilentlyContinue` only to keep this page's output clean; with the default `Continue` the error would print in red and execution would still continue.)

## -ErrorAction values

| Value | Effect on a non-terminating error |
|---|---|
| `Continue` (default) | Display it, record in `$Error`, continue |
| `SilentlyContinue` | Do not display, still record in `$Error`, continue |
| `Ignore` | Do not display, do **not** record, continue (parameter only, not a preference value) |
| `Stop` | Turn it into a terminating error |
| `Inquire` | Ask the user |
| `Break` (7.0+) | Enter the debugger |

`-ErrorAction` on a command overrides `$ErrorActionPreference` for that command. Setting `$ErrorActionPreference = 'Stop'` at the top of a script makes **every** non-terminating error terminating; it is the most common first line of CI scripts.

> `-ErrorAction` does not affect errors that are already terminating, and does not apply to native executables' exit codes. In 7.4+ `$PSNativeCommandUseErrorActionPreference = $true` makes non-zero exit codes raise errors.

## ErrorRecord anatomy

Every error is a `System.Management.Automation.ErrorRecord`:

```powershell run
try { Get-Item -Path missing.txt -ErrorAction Stop } catch { $e = $_ }
$e.GetType().Name
$e.Exception.GetType().Name
$e.FullyQualifiedErrorId
$e.CategoryInfo.Category
$e.TargetObject -like '*missing.txt'
$e.InvocationInfo.MyCommand.Name
```

`Exception` (the .NET exception, with `.Message` and `.InnerException`), `FullyQualifiedErrorId` (stable, good for tests), `CategoryInfo`, `TargetObject`, `InvocationInfo` (script, line), and `ScriptStackTrace`.

## $Error, $? and -ErrorVariable

```powershell run
$Error.Clear()
Get-Item -Path a1, a2 -ErrorAction SilentlyContinue
$ok = $?                          # read $? immediately: the next statement resets it
"errors recorded: $($Error.Count)"
"last command succeeded: $ok"
Get-Item -Path b1 -ErrorAction SilentlyContinue -ErrorVariable problems
"captured in variable: $($problems.Count)"
Get-Item -Path c1 -ErrorAction Ignore
"after Ignore, total: $($Error.Count)"
```

`$Error` is newest-first (`$Error[0]` is the latest) and holds up to `$MaximumErrorCount` (256). `-ErrorVariable name` (no `$`) collects a command's errors; `-ErrorVariable +name` appends.

## Collecting partial failures

Non-terminating errors are a feature: process 1000 servers, report the 3 that failed, keep going.

```powershell run
New-Item -ItemType File -Path ok1.txt, ok2.txt | Out-Null
$found = Get-Item -Path ok1.txt, nope.txt, ok2.txt -ErrorAction SilentlyContinue -ErrorVariable failed
"found: $(($found.Name | Sort-Object) -join ',')"
"failed: $($failed.Count) -> $($failed[0].CategoryInfo.Category)"
```

## Exercise: make it catchable

The `catch` should run and print `caught PathNotFound`. Change only the `Get-Content` line.

```powershell exercise id=catchable
try {
    Get-Content -Path does-not-exist.txt -ErrorAction SilentlyContinue
    'no error seen'
} catch {
    'caught ' + $_.FullyQualifiedErrorId.Split(',')[0]
}
```

```text expect id=catchable
caught PathNotFound
```

```powershell solution id=catchable
try {
    Get-Content -Path does-not-exist.txt -ErrorAction Stop
    'no error seen'
} catch {
    'caught ' + $_.FullyQualifiedErrorId.Split(',')[0]
}
```

## Exercise: partial failure report

Read the three files; two exist. Without stopping on the missing one, print the content of the ones that exist joined by `+`, then `missing: N`.

```powershell exercise id=partial
Set-Content a.txt 'A'; Set-Content c.txt 'C'
# TODO: Get-Content a.txt, b.txt, c.txt with -ErrorVariable
```

```text expect id=partial
A+C
missing: 1
```

```powershell solution id=partial
Set-Content a.txt 'A'; Set-Content c.txt 'C'
$text = Get-Content -Path a.txt, b.txt, c.txt -ErrorAction SilentlyContinue -ErrorVariable errs
$text -join '+'
"missing: $($errs.Count)"
```

## Interview check

**Q: Why does my try/catch not catch a Get-Item failure?**
> Cmdlet failures on an item are non-terminating errors; try/catch only sees terminating ones. Add `-ErrorAction Stop` (or set `$ErrorActionPreference = 'Stop'`) to convert them.

**Q: SilentlyContinue vs Ignore?**
> Both hide the error and continue, but SilentlyContinue still adds it to `$Error` (and `-ErrorVariable`), while Ignore discards it. Ignore cannot be set as `$ErrorActionPreference`.

**Q: What is in an ErrorRecord?**
> The .NET `Exception`, `FullyQualifiedErrorId`, `CategoryInfo`, `TargetObject`, `InvocationInfo` (where it happened), `ScriptStackTrace`, and optional `ErrorDetails`. Use `FullyQualifiedErrorId` or exception type for programmatic decisions, not the message text, which is localised.

**Q: Why put `$ErrorActionPreference = 'Stop'` at the top of a CI script?**
> So any failing cmdlet aborts the script instead of logging red text and carrying on to deploy something half-built. Combine with checks of `$LASTEXITCODE` for native tools.

**Q: Does -ErrorAction Stop make native commands like git throw?**
> No. Native exit codes are not PowerShell errors. Check `$LASTEXITCODE`, or in 7.4+ set `$PSNativeCommandUseErrorActionPreference = $true`.
