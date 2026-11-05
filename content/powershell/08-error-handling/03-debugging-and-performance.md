---
title: Debugging, error views and measuring performance
description: Breakpoints with Set-PSBreakpoint (line, command, variable, with -Action), the call stack, Wait-Debugger and attaching to a running process, $ErrorView and Get-Error in PowerShell 7, Trace-Command, and measuring speed with Measure-Command and Stopwatch.
minutes: 15
objectives:
  - Set line, command and variable breakpoints, including non-interactive -Action breakpoints
  - Read errors in 5.1 and 7 (NormalView vs ConciseView, Get-Error)
  - Measure performance correctly instead of guessing
---

## Explain it like I'm 10

Debugging means pausing a script to look inside while it runs. Performance means measuring how long code takes. This lesson covers breakpoints, reading errors clearly, and timing tools.

Think of watching a magic trick in slow motion. A breakpoint is pressing pause at a chosen moment, like "pause when the card is touched" or "pause at step 12". Measuring is using a stopwatch to see which part of the trick is slow.

Tiny example: Set-PSBreakpoint -Script .\run.ps1 -Line 12 pauses at line 12. Set-PSBreakpoint -Variable total pauses whenever $total changes. Measure-Command { 1..10000 | ForEach-Object { $_ } } shows how many milliseconds a block took.

PowerShell 7 shows errors more simply and has Get-Error for full detail.

Words to know:
- **Breakpoint**: a place where the script pauses for inspection.
- **Line / command / variable breakpoint**: pause at a line, a command call, or a variable change.
- **Call stack**: the list of functions that led to the current point.
- **Wait-Debugger**: pauses a script so you can attach from elsewhere.
- **$ErrorView / Get-Error**: control error display and show full details.
- **Measure-Command / Stopwatch**: tools for timing code.

## Breakpoints: three kinds

`Set-PSBreakpoint` creates one breakpoint per call, of one of three kinds:

| Kind | Example | Fires when |
|---|---|---|
| Line | `Set-PSBreakpoint -Script .\deploy.ps1 -Line 42` | execution reaches line 42 of that script (needs `-Script`) |
| Command | `Set-PSBreakpoint -Command Invoke-RestMethod` | any call to that command (wildcards allowed) |
| Variable | `Set-PSBreakpoint -Variable total -Mode Write` | the variable is read (`Read`), written (`Write`, default) or both (`ReadWrite`) |

Without `-Action`, a hit drops you into the debugger prompt (`[DBG]: PS>`), where `s` steps into, `v` steps over, `o` steps out, `c` continues, `k` prints the call stack (`Get-PSCallStack`), `l` lists source and `q` quits. Inside it you can inspect and change any variable.

With `-Action { ... }` the breakpoint runs that script block instead of stopping (unless the block calls `break`). That makes breakpoints usable for **non-interactive tracing**, which is how the cell below can run:

```powershell run
$script:log = [System.Collections.Generic.List[string]]::new()
function Get-Total([int[]] $Values) { $sum = 0; foreach ($v in $Values) { $sum += $v }; $sum }
$null = Set-PSBreakpoint -Command Get-Total -Action { $script:log.Add('Get-Total called') }
$null = Set-PSBreakpoint -Variable sum -Mode Write -Action { $script:log.Add('sum written') }
Get-Total 1, 2, 3
$script:log -join ' | '
Get-PSBreakpoint | Remove-PSBreakpoint
"breakpoints left: $(@(Get-PSBreakpoint).Count)"
```

`6` is the function's output. The command breakpoint fired once and the variable breakpoint four times: `$sum = 0` plus three `+=` writes. The companion cmdlets are `Get-PSBreakpoint`, `Enable-/Disable-/Remove-PSBreakpoint` and `Get-PSCallStack`.

```powershell run
function Inner { (Get-PSCallStack | Select-Object -First 3).Command -join ' <- ' }
function Middle { Inner }
function Outer { Middle }
Outer
```

## Debugging code you cannot run interactively

```powershell
# Pause a script (or a job, or a runspace) until a debugger attaches
Wait-Debugger                                   # put this line where you want to stop

# From another console, attach to the process that is running it
Get-PSHostProcessInfo                           # list PowerShell processes
Enter-PSHostProcess -Id 4242
Get-Runspace                                    # find the runspace
Debug-Runspace -Id 3                            # attach; you get the [DBG] prompt at Wait-Debugger

# Jobs and remote sessions
Debug-Job -Id 7
Enter-PSSession web01; Set-PSBreakpoint -Script C:\ops\x.ps1 -Line 10; C:\ops\x.ps1
```

`Set-PSBreakpoint` cannot target a script on another machine from your local session; set the breakpoint inside the remote session (as above) or copy the script locally. In VS Code (PowerShell extension) F9/F5 create and hit the same breakpoints through this engine; `Set-PSDebug -Trace 1` prints each executed line (crude but works in any host), and `Set-PSDebug -Strict` is the old form of StrictMode.

## Reading errors: 5.1 vs 7

The default error **display** differs, which matters when you compare logs from both:

| | Windows PowerShell 5.1 | PowerShell 7 |
|---|---|---|
| Default `$ErrorView` | `NormalView` (multi-line, with `+ CategoryInfo` and `+ FullyQualifiedErrorId` lines) | `ConciseView` (one line for command-line errors, with the failing line highlighted for script errors) |
| Full details | `$Error[0] | Format-List * -Force` and `$Error[0].Exception | Format-List * -Force` | `Get-Error` (or `$Error[0] | Get-Error`): the whole ErrorRecord, inner exceptions and stack, recursively |
| Other views | `CategoryView` | `NormalView`, `CategoryView`, `DetailedView` |

```powershell
$ErrorView = 'NormalView'     # 7: get the 5.1-style output back, e.g. for log parsers
Get-Error -Newest 3           # 7 only
```

Because the text differs, **never assert on rendered error text** in tests or automation. Assert on `FullyQualifiedErrorId`, the exception type, or `CategoryInfo.Category`, which are the same on both. That is also why every cell in this track prints those properties instead of letting errors render:

```powershell run
try { Get-Item -Path nope.txt -ErrorAction Stop } catch { $e = $_ }
$e.FullyQualifiedErrorId
$e.Exception.GetType().FullName
$e.CategoryInfo.Category
$null -ne $e.ScriptStackTrace
```

`Trace-Command` (from the pipeline lesson) is the other diagnostic tool: `Trace-Command -Name ParameterBinding, TypeConversion -PSHost -Expression { ... }` shows how arguments were bound and converted.

## Measuring performance

Do not guess, measure. `Measure-Command { ... }` runs a script block once and returns a `TimeSpan` (its output is discarded). For finer control use `[System.Diagnostics.Stopwatch]`.

```powershell run
$t = Measure-Command { $l = [System.Collections.Generic.List[int]]::new(); foreach ($i in 1..1000) { $l.Add($i) } }
$t.GetType().Name
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$squares = foreach ($i in 1..1000) { $i * $i }
$sw.Stop()
"stopwatch running: $($sw.IsRunning), items: $($squares.Count)"
```

(The cell prints types and counts, not the timings, because timings differ on every run and machine.)

Rules for honest measurements:

* Run several iterations and take the median; the first run includes JIT compilation and module loading.
* Measure realistic sizes. `+=` on an array is O(n^2) on 5.1, but PowerShell 7.5 made array `+=` much faster, so a benchmark that was conclusive on 5.1 can flip on 7.5+. Re-measure on the version you deploy to.
* `Measure-Command` runs in the current scope (dot-sourced), so variables it sets survive, as `$l` does above.
* The usual wins, in order: filter left (provider `-Filter`, server-side queries), avoid per-item pipelines in hot loops (`foreach` statement), hashtable lookups instead of nested `Where-Object`, `List[T]` instead of `+=`, `$null =` instead of `| Out-Null`, `switch -File` / `[IO.File]::ReadLines` for big files, and, for real CPU hot spots, a small C# helper via `Add-Type`.

## Exercise: trace variable writes

Count how many times the variable `$state` is written while `Invoke-Machine` runs, using a variable breakpoint with an `-Action` that increments `$script:writes`. Print the function's output, then `writes=N`.

```powershell exercise id=bp-writes
$script:writes = 0
function Invoke-Machine { $state = 'start'; foreach ($s in 'run', 'stop') { $state = $s }; $state }
# TODO: Set-PSBreakpoint -Variable state -Mode Write -Action { ... }
Invoke-Machine
"writes=$script:writes"
```

```text expect id=bp-writes
stop
writes=3
```

```powershell solution id=bp-writes
$script:writes = 0
function Invoke-Machine { $state = 'start'; foreach ($s in 'run', 'stop') { $state = $s }; $state }
$null = Set-PSBreakpoint -Variable state -Mode Write -Action { $script:writes++ }
Invoke-Machine
"writes=$script:writes"
```

Three writes: the initial `'start'` and one per loop iteration. Reading `$state` at the end does not count because the mode is `Write`.

## Exercise: assert on error identity, not text

`Get-Port` throws for invalid input. Print the `FullyQualifiedErrorId` prefix (before the first comma) and the exception type name for each bad input, so the output is the same on 5.1 and 7.

```powershell exercise id=err-identity
function Get-Port {
    [CmdletBinding()]
    param([ValidateRange(1, 65535)] [int] $Port)
    $Port
}
foreach ($bad in 0, 'abc') {
    # TODO: try Get-Port -Port $bad, catch, print "<id prefix> <exception type name>"
}
```

```text expect id=err-identity
ParameterArgumentValidationError ParameterBindingValidationException
ParameterArgumentTransformationError ParameterBindingArgumentTransformationException
```

```powershell solution id=err-identity
function Get-Port {
    [CmdletBinding()]
    param([ValidateRange(1, 65535)] [int] $Port)
    $Port
}
foreach ($bad in 0, 'abc') {
    try { Get-Port -Port $bad }
    catch { '{0} {1}' -f $_.FullyQualifiedErrorId.Split(',')[0], $_.Exception.GetType().Name }
}
```

`0` converts to an int but fails `ValidateRange` (a validation error); `'abc'` cannot be converted to `[int]` at all (an argument transformation error). The two IDs tell you which stage of parameter binding rejected the value.

## Interview check

**Q: What kinds of breakpoints does PowerShell support?**
> Line breakpoints (`-Script` plus `-Line`, optionally `-Column`), command breakpoints (`-Command`, any call to a cmdlet or function, wildcards allowed) and variable breakpoints (`-Variable` with `-Mode Read`, `Write` or `ReadWrite`). Each can have an `-Action` script block that runs instead of stopping, which turns a breakpoint into a tracepoint.

**Q: How do you debug a script that runs unattended, for example in a scheduled task or a job?**
> Add `Wait-Debugger` where you want to stop, then from another console `Enter-PSHostProcess -Id <pid>`, `Get-Runspace` and `Debug-Runspace`; for jobs use `Debug-Job`. Without attaching, use `-Action` breakpoints or structured `Write-Verbose`/`Write-Debug` logging plus transcripts.

**Q: Why do errors look different in PowerShell 7, and how do you see everything about one?**
> 7 defaults `$ErrorView` to `ConciseView`; 5.1 uses `NormalView`. `Get-Error` in 7 shows the full ErrorRecord, inner exceptions and script stack trace; on 5.1 use `$Error[0] | Format-List * -Force` and walk `.Exception.InnerException`. Never parse the rendered text; use `FullyQualifiedErrorId` and exception types.

**Q: How do you measure whether a change made a script faster?**
> `Measure-Command` or a `Stopwatch`, several runs with realistic data, ignoring the first (JIT, module load), compared on the PowerShell version you ship to, because engine changes (7.5's faster array `+=`, for instance) move the numbers. Then fix the biggest cost first, usually filtering late or per-item pipeline overhead.

**Q: What is the difference between `Set-PSDebug -Trace 1` and `Trace-Command`?**
> `Set-PSDebug -Trace 1` (or `2`) echoes each script line as it executes, a coarse execution trace. `Trace-Command` traces internal engine components such as `ParameterBinding` or `TypeConversion` for one expression, which is how you find out why an argument bound or converted the way it did.
