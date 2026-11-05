---
title: Rapid-fire drill and grill-me mock round
description: Forty one-line questions, predict-the-output puzzles that run on 5.1 and 7, and a mock interview round with escalating follow-ups.
minutes: 22
objectives:
  - Answer short PowerShell questions instantly
  - Predict tricky output without running it
  - Survive three levels of follow-up questions
---

## Explain it like I'm 10

This is speed and depth practice. First, many short questions with one-line answers. Then puzzles where you predict what code prints. Finally, a mock interview where each answer leads to a harder follow-up.

Think of sports training: quick passing drills, then guessing where the ball will bounce, then a one-on-one with a tough coach who keeps raising the bar.

Tiny example: rapid fire asks "What does $_ mean?" and you say "the current pipeline item". A predict-the-output puzzle asks what "1" + 2 prints; the answer is 12, because the left side is text. The grill round might start at "A cleanup script deleted the wrong folder; how do you prevent that?" and climb to "the dry run looked fine, so how did the real run hit a different path?" and then "how would tests have caught it?".

Words to know:
- **Rapid fire**: quick questions with one-line answers.
- **Predict the output**: guessing what code prints before running it.
- **Grill me / mock round**: an interview with escalating follow-ups.
- **5.1 and 7**: the two PowerShell versions the puzzles must work on.

## Rapid fire

| # | Question | Answer |
|---|---|---|
| 1 | Alias for ForEach-Object? | `%` and `foreach` (after a pipe) |
| 2 | Alias for Where-Object? | `?` and `where` |
| 3 | Current pipeline object? | `$_` / `$PSItem` |
| 4 | Exit code of last native command? | `$LASTEXITCODE` |
| 5 | Success of last command? | `$?` |
| 6 | Folder of running script? | `$PSScriptRoot` |
| 7 | Make every error terminating? | `$ErrorActionPreference = 'Stop'` |
| 8 | Suppress output fastest? | `$null = ...` |
| 9 | Force an array? | `@(...)` |
| 10 | Stop unrolling on return? | `,$list` or `Write-Output -NoEnumerate` |
| 11 | Literal path with brackets? | `-LiteralPath` |
| 12 | Default ConvertTo-Json depth? | 2 |
| 13 | CSV values type? | strings |
| 14 | Hashtable order guaranteed? | No, use `[ordered]` |
| 15 | Case-sensitive equality? | `-ceq` |
| 16 | Regex captures after `-match`? | `$Matches` |
| 17 | All regex matches? | `[regex]::Matches()` or `Select-String -AllMatches` |
| 18 | Run in caller's scope? | dot-source `. .\x.ps1` |
| 19 | Pass variable into remote block? | `$using:x` or `-ArgumentList` |
| 20 | Parameters actually passed? | `$PSBoundParameters` |
| 21 | Which parameter set bound? | `$PSCmdlet.ParameterSetName` |
| 22 | Dry-run support? | `SupportsShouldProcess` + `ShouldProcess()` |
| 23 | Default `$ConfirmPreference`? | `High` |
| 24 | Strict mode? | `Set-StrictMode -Version Latest` |
| 25 | List modules on disk? | `Get-Module -ListAvailable` |
| 26 | Where modules are searched? | `$env:PSModulePath` |
| 27 | Install a module (new client)? | `Install-PSResource` |
| 28 | Profile path? | `$PROFILE` (four variants) |
| 29 | Skip profiles? | `-NoProfile` |
| 30 | Policy scope that wins? | Group Policy (MachinePolicy) |
| 31 | WinRM ports? | 5985 HTTP, 5986 HTTPS |
| 32 | SSH remoting parameter? | `-HostName` |
| 33 | `-Parallel` default throttle? | 5 |
| 34 | Thread-safe dictionary? | `ConcurrentDictionary` |
| 35 | Replace Get-WmiObject? | `Get-CimInstance` |
| 36 | Fast event log query? | `Get-WinEvent -FilterHashtable` |
| 37 | Pester assertion syntax? | `... | Should -Be x` |
| 38 | Assert mock calls? | `Should -Invoke Cmd -Times n -Exactly` |
| 39 | Lint? | `Invoke-ScriptAnalyzer` |
| 40 | Real script restriction control? | WDAC/AppLocker + Constrained Language Mode |

## Predict the output

Write your answers down, then run.

```powershell run
# P1: what is printed?
function f { 'a'; return 'b'; 'c' }
(f) -join ','
# P2
$x = @()
if ($x) { 'truthy' } else { 'falsy' }
# P3
'10' -lt '9'
10 -lt '9'
# P4
$h = @{ a = 1 }
"$h.a"
"$($h.a)"
# P5
1..3 | ForEach-Object { if ($_ -eq 2) { return }; $_ }
# P6
$s = 'abc'
$s[0], $s[-1] -join ''
# P7
[int]'  42  ' + 1
```

Answers: P1 `a,b` (everything before `return` is output too, `c` is never reached). P2 `falsy` (empty array). P3 `True` then `False` (string vs numeric comparison chosen by the left operand). P4 `System.Collections.Hashtable.a` then `1`. P5 `1` and `3` (`return` acts like continue). P6 `ac`. P7 `43` (conversion trims whitespace).

```powershell run
# P8: switch runs every match
switch ('apple') { 'apple' { 'one' } { $_.Length -eq 5 } { 'two' } 'APPLE' { 'three' } }
# P9: -split with regex metacharacter
('a|b|c' -split '|').Count
('a|b|c' -split '\|').Count
# P10: $null comparison
$list = @($null, 1)
[bool]($list -ne $null)
@($list -ne $null).Count
```

Answers: P8 `one`, `two`, `three` (case-insensitive and no implicit break). P9 `7` (`|` is regex alternation of two empty patterns, so it splits between every character, leaving empty strings at both ends) then `3`. P10 `True` and `1` (filter returned `@(1)`).

## Grill-me mock round

Answer each level before reading the next.

**Interviewer: "A teammate's cleanup script deleted the wrong folder in production. Walk me through how you'd prevent that."**
> Level 1: the function must support `-WhatIf`/`-Confirm` (`SupportsShouldProcess`, `ConfirmImpact = 'High'`), validate inputs (`ValidateScript` that the path is under an allowed root, `-LiteralPath`), and fail fast on errors.
> **Follow-up: "It had -WhatIf, and the dry-run looked fine. Then the real run hit a different path. How?"**
> Level 2: the path came from a variable that was empty or unset (StrictMode off): `Remove-Item "$root\$sub" -Recurse` with `$sub` empty deletes `$root`. Or the working directory differed between runs (relative paths, `$PWD` vs `$PSScriptRoot`). Fixes: `Set-StrictMode -Version Latest`, `[ValidateNotNullOrEmpty()]`, build paths with `Join-Path` from `$PSScriptRoot` and assert with `Resolve-Path` that the result starts with the allowed root.
> **Follow-up: "How would you have caught it before production?"**
> Level 3: Pester tests with `TestDrive:` covering empty and malicious inputs, `Mock Remove-Item` with `Should -Invoke -ParameterFilter` on the exact paths, PSSA in CI, a mandatory dry-run stage whose output is reviewed/approved in the pipeline, and running under an identity whose permissions cannot reach other folders (least privilege).

**Interviewer: "Your script must query 2,000 servers for a service status in under five minutes."**
> Level 1: `Invoke-Command -ComputerName $servers -ScriptBlock { Get-Service X | Select-Object Name, Status } -ThrottleLimit 100 -ErrorVariable failed`; fan-out is parallel and returns `PSComputerName`.
> **Follow-up: "200 servers are offline and each takes 30 s to time out."**
> Level 2: use `New-PSSessionOption -OpenTimeout`/`-OperationTimeout`, pre-filter with a fast TCP check on 5985 (`Test-NetConnection` is slow; use a .NET `TcpClient` with a short timeout, or `Test-Connection -TimeoutSeconds 1` in 7), raise the throttle, and run `-AsJob` so you can report as results arrive.
> **Follow-up: "And on PowerShell 7 with Linux servers?"**
> Level 3: SSH remoting (`-HostName`, key auth, `-SSHTransport`), or `ForEach-Object -Parallel` around `ssh`, with results normalised into the same object shape; inventory from CMDB, and output to JSON for the dashboard.

**Interviewer: "Why does `Get-ChildItem | Where-Object Length -gt 1MB | Format-Table | Export-Csv files.csv` produce garbage?"**
> `Format-Table` converts objects into formatting records, and `Export-Csv` then serializes those records. Put `Select-Object` with the properties you want before `Export-Csv`, and only use `Format-*` at the end for display.
> **Follow-up: "And why is it slow on a big share?"** No `-Filter`/`-File` at the source, per-item pipeline overhead, network round trips; use `-File -Recurse` with `-Filter`, or `[IO.Directory]::EnumerateFiles` for raw speed, and `-Depth` to bound recursion.

## Exercise: predict and fix

`Get-Ids` should return the IDs as an array even when there is only one, so that `.Count` and `[0]` work. Fix the call site (not the function) so the three counts print correctly and the single ID's first character problem disappears.

```powershell exercise id=predict-fix
function Get-Ids($n) { if ($n -gt 0) { 1..$n | ForEach-Object { "id$_" } } }
foreach ($n in 0, 1, 3) {
    $ids = Get-Ids $n              # TODO: fix this line
    "n=$n count=$($ids.Count) first=$($ids[0])"
}
```

```text expect id=predict-fix
n=0 count=0 first=
n=1 count=1 first=id1
n=3 count=3 first=id1
```

```powershell solution id=predict-fix
function Get-Ids($n) { if ($n -gt 0) { 1..$n | ForEach-Object { "id$_" } } }
foreach ($n in 0, 1, 3) {
    $ids = @(Get-Ids $n)
    "n=$n count=$($ids.Count) first=$($ids[0])"
}
```

Without `@()`, n=1 gives a plain string: `.Count` is 1 (PowerShell 3+ adds it to scalars) but `[0]` returns the first character `i`; n=0 gives `$null` with `.Count` 0.

## Interview check

**Q: What does `function f { 'a'; return 'b' }` return?**
> An array `'a','b'`. `return` outputs its argument and exits, but earlier uncaptured output is already in the stream.

**Q: Why is `-split '|'` surprising?**
> The pattern is a regex; `|` is alternation of empty patterns, which matches between every character. Escape it as `'\|'` or use `-split '|', 0, 'SimpleMatch'`.

**Q: How do you guarantee `.Count` works on a command's result?**
> Wrap it in `@()`. PowerShell 3+ gives scalars a `.Count` of 1 and `$null` a `.Count` of 0, but indexing a single string still returns characters.

**Q: Why must Format-* come last?**
> They emit formatting objects for the host, not data; anything after them sees formatting records.

**Q: A remote fan-out spends most of its time on dead hosts. What do you change?**
> Lower session open/operation timeouts with `New-PSSessionOption`, pre-check reachability quickly, raise throttle, run as a job and stream results, and track failures with `-ErrorVariable` for a retry list.
