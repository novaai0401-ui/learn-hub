---
title: try/catch/finally, throw and trap
description: Catching by exception type, rethrowing, finally for cleanup, throw vs Write-Error vs ThrowTerminatingError, custom errors, trap, and error handling in scripts that call native tools.
minutes: 15
objectives:
  - Catch specific exception types and rethrow
  - Clean up reliably with finally
  - Choose between throw, Write-Error and ThrowTerminatingError
---

## Explain it like I'm 10

try, catch and finally are how a script handles serious errors. try runs the risky code, catch deals with a problem, and finally always runs, so it is perfect for cleaning up. throw creates an error on purpose.

Think of trying a new skateboard trick. try: attempt it. catch: if you fall, put on a plaster. finally: no matter what, put the board back in the shed. You can also have different plasters for different falls, like knee or elbow.

Tiny example: try { Get-Item missing.txt -ErrorAction Stop } catch [System.Management.Automation.ItemNotFoundException] { 'not found' } finally { 'done' } prints not found then done.

Native programs like git do not throw PowerShell errors; you must check their exit code yourself.

Words to know:
- **try**: the block of code that might fail.
- **catch**: runs when a terminating error happens, optionally for one exception type.
- **finally**: always runs after try and catch.
- **throw**: raises a terminating error.
- **Write-Error**: reports a non-terminating error.
- **Rethrow**: passing a caught error onward with throw.
- **trap**: an older way to handle errors for a whole scope.
- **Exit code ($LASTEXITCODE)**: a native program's result number.

## try / catch / finally

```powershell run
function Divide($a, $b) {
    try {
        "result: $($a / $b)"
    } catch [System.DivideByZeroException] {
        'cannot divide by zero'
    } catch {
        "other error: $($_.Exception.GetType().Name)"
    } finally {
        'finally always runs'
    }
}
Divide 6 3
Divide 1 0
Divide 'x' 2
```

* Catch blocks are tested **in order**; put specific types first. One block can list several types: `catch [System.IO.IOException], [System.UnauthorizedAccessException] { }`.
* Inside `catch`, `$_` is the **ErrorRecord**; `$_.Exception` is the .NET exception. PowerShell often wraps exceptions (e.g. `MethodInvocationException` around the real one), so check `$_.Exception.InnerException` too.
* `finally` runs on success, on error, and on `return`/`break` (and on Ctrl+C, except in some hosts). Use it to close files, connections and remove temp files.

## Rethrow

`throw` with no argument inside `catch` rethrows the **same** error with its original stack.

```powershell run
function Get-Config {
    try { Get-Content -Path missing.json -ErrorAction Stop }
    catch { 'logging: config read failed'; throw }
}
try { Get-Config } catch { "outer caught: $($_.FullyQualifiedErrorId.Split(',')[0])" }
```

## throw vs Write-Error vs ThrowTerminatingError

| | Kind | Use when |
|---|---|---|
| `throw 'msg'` / `throw [SomeException]::new()` | Terminating (script-terminating, it unwinds through callers) | Programming errors, unrecoverable states in scripts |
| `Write-Error -Message ... -Category ... -TargetObject ...` | Non-terminating | One input item failed; keep processing others (cmdlet style) |
| `$PSCmdlet.ThrowTerminatingError($record)` | Terminating for this command only (statement-terminating) | Advanced functions in modules that should behave like compiled cmdlets |

```powershell run
function Test-Item {
    [CmdletBinding()]
    param([Parameter(ValueFromPipeline)] [int] $N)
    process {
        if ($N -lt 0) {
            Write-Error -Message "negative: $N" -Category InvalidArgument -TargetObject $N -ErrorId 'NegativeValue'
            return
        }
        "ok $N"
    }
}
$out = 1, -2, 3 | Test-Item -ErrorAction SilentlyContinue -ErrorVariable bad
$out -join ','
"bad: $($bad[0].FullyQualifiedErrorId.Split(',')[0]) target=$($bad[0].TargetObject)"
```

### Custom exception types

```powershell run
class DeploymentException : System.Exception {
    [string] $Stage
    DeploymentException([string] $msg, [string] $stage) : base($msg) { $this.Stage = $stage }
}
try { throw [DeploymentException]::new('health check failed', 'verify') }
catch [DeploymentException] { "stage=$($_.Exception.Stage) msg=$($_.Exception.Message)" }
```

## trap

`trap` is the older, scope-wide handler (`trap { ...; continue }`). It still appears in legacy scripts; `continue` resumes after the failing statement, `break` rethrows. Prefer try/catch in new code.

```powershell run
function Use-Trap {
    trap { "trapped: $($_.Exception.Message)"; continue }
    'before'
    throw 'boom'
    'after (continue resumed here)'
}
Use-Trap
```

## A robust script skeleton

```powershell
#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)] [string] $Environment)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Invoke-Native {
    param([string] $File, [string[]] $Arguments)
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
}

$temp = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))
try {
    Invoke-Native git @('clone', '--depth', '1', $repoUrl, $temp)
    Invoke-Native dotnet @('test', $temp)
}
catch {
    Write-Error "Deployment to $Environment failed: $_" -ErrorAction Continue   # without Continue, EAP=Stop would make this throw and skip exit 1
    exit 1                                                 # non-zero for the CI runner
}
finally {
    Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
}
```

`exit N` sets the process exit code when the script was run with `-File`. An uncaught `throw` in a `-File` script also yields exit code 1.

## Exercise: catch by type

`Read-Number` uses `[int]::Parse()`. Make it return the integer, `-1` when the inner exception is a `FormatException`, and `-2` when it is an `OverflowException`, so the three calls print `42`, `-1`, `-2`.

```powershell exercise id=parse
function Read-Number([string] $s) {
    try { [int]::Parse($s) }
    catch {
        # TODO: inspect $_.Exception.InnerException type: FormatException -> -1, OverflowException -> -2
    }
}
Read-Number '42'
Read-Number 'abc'
Read-Number '99999999999'
```

```text expect id=parse
42
-1
-2
```

```powershell solution id=parse
function Read-Number([string] $s) {
    try { [int]::Parse($s) }
    catch {
        $inner = $_.Exception.InnerException
        if ($inner -is [System.FormatException]) { -1 }
        elseif ($inner -is [System.OverflowException]) { -2 }
        else { throw }
    }
}
Read-Number '42'
Read-Number 'abc'
Read-Number '99999999999'
```

A .NET method that throws inside PowerShell surfaces as `MethodInvocationException` with the real exception in `InnerException`. A typed `catch [System.FormatException]` also works here, because PowerShell unwraps the method-invocation wrapper when matching catch types; checking `InnerException` explicitly makes the mechanism visible and also works for code that rethrows wrapped errors.

## Exercise: finally for cleanup

Write `Invoke-WithTempFile` that creates `work.tmp`, runs the script block passed in, and always deletes the file. Print whether the file exists after a successful run and after a failing one.

```powershell exercise id=finally
function Invoke-WithTempFile([scriptblock] $Action) {
    # TODO: create work.tmp, try { & $Action } finally { remove it }
}
Invoke-WithTempFile { 'working' }
"exists after success: $(Test-Path work.tmp)"
try { Invoke-WithTempFile { throw 'fail' } } catch { "caught: $($_.Exception.Message)" }
"exists after failure: $(Test-Path work.tmp)"
```

```text expect id=finally
working
exists after success: False
caught: fail
exists after failure: False
```

```powershell solution id=finally
function Invoke-WithTempFile([scriptblock] $Action) {
    Set-Content -Path work.tmp -Value 'data'
    try { & $Action }
    finally { Remove-Item -Path work.tmp -ErrorAction SilentlyContinue }
}
Invoke-WithTempFile { 'working' }
"exists after success: $(Test-Path work.tmp)"
try { Invoke-WithTempFile { throw 'fail' } } catch { "caught: $($_.Exception.Message)" }
"exists after failure: $(Test-Path work.tmp)"
```

## Interview check

**Q: How do you rethrow in PowerShell without losing the original error?**
> A bare `throw` inside `catch`. `throw $_` also works but `throw $_.Exception.Message` loses type and stack.

**Q: throw vs Write-Error vs $PSCmdlet.ThrowTerminatingError?**
> `throw` is script-terminating and unwinds through callers. `Write-Error` is non-terminating: report one bad item and continue. `ThrowTerminatingError` stops only the current command, the way compiled cmdlets behave, and keeps the error pointing at your command rather than at an internal line.

**Q: What is `$_` in a catch block?**
> The ErrorRecord. Use `$_.Exception` for the .NET exception, `$_.Exception.InnerException` for wrapped method exceptions, `$_.FullyQualifiedErrorId`, `$_.ScriptStackTrace` for where it happened.

**Q: Does finally run if the try block calls return?**
> Yes. It also runs when an error propagates and, in most hosts, on Ctrl+C. It does not run if the process is killed.

**Q: How do you make a script fail a CI job?**
> Exit non-zero: `exit 1` in a `-File` script, or let a terminating error escape (exit code 1). Check native tools' `$LASTEXITCODE` and throw on non-zero. Do not rely on red error text; runners look at the exit code.
