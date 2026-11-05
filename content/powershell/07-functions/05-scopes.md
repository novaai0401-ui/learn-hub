---
title: Scopes and script blocks
description: Global, script, local and private scopes, dynamic scoping, scope modifiers, $using, script blocks, closures and StrictMode.
minutes: 14
objectives:
  - Predict which variable a function reads and writes
  - "Use the script, global and private scope modifiers deliberately"
  - Use script blocks, closures and Set-StrictMode
---

## Explain it like I'm 10

A scope is the area of code where a variable can be seen. PowerShell has global, script and local scopes, and a child scope can read its parent's variables but normally cannot change them.

Think of rooms in a house. Things in the living room (global) can be seen from every room. Things in your bedroom (local) stay there. From your bedroom you can look at the living room's clock, but if you "set" the clock, you get your own copy instead of changing the real one, unless you say "the living room's clock" on purpose.

Tiny example: $x = 1; function F { $x = 2 }; F; $x still prints 1. Writing $script:x = 2 inside F changes the script's $x. Code sent to another computer or thread uses $using:x to bring a value along.

Modules have their own private rooms, and a closure is a script block that keeps a snapshot of variables.

Words to know:
- **Scope**: where a variable is visible.
- **Global / script / local / private**: the main scope levels.
- **Scope modifier**: a prefix like $script: or $global:.
- **Dynamic scoping**: children can read the caller's variables.
- **Script block**: a piece of code in { } you can store and run.
- **Closure**: a script block with captured variable values.
- **$using:**: passes a local value into remote or parallel code.

## The rule

PowerShell scoping is **dynamic**: a child scope (function, script block, script) can **read** variables from all parent scopes, but **assigning** creates a new local variable unless you use a scope modifier.

```powershell run
$count = 1
function Bump { $count = $count + 1; "inside: $count" }
Bump
"outside: $count"
function BumpScript { $script:count = $script:count + 1 }
BumpScript
"after script: modifier: $count"
```

| Scope | Lifetime |
|---|---|
| `global:` | The session |
| `script:` | The running `.ps1` file (or module) |
| `local:` | The current scope (default) |
| `private:` | Current scope only, invisible to children |
| `using:` | Read a caller variable in a remote/job/parallel script block |

Dynamic scoping means a function sees the **caller's** variables, not just the defining file's:

```powershell run
function Show-Color { "color is [$color]" }
function Caller { $color = 'red'; Show-Color }
Caller
Show-Color
function Hidden { $private:secret = 's'; Peek }
function Peek { "peek sees [$secret]" }
Hidden
```

Relying on variables leaking from callers is a code smell; pass parameters. `Set-StrictMode -Version Latest` makes reading an undefined variable an error, which catches typos.

```powershell run
Set-StrictMode -Version Latest
try { "value: $undefinedVariable" } catch { 'strict mode: ' + $_.FullyQualifiedErrorId }
Set-StrictMode -Off
```

## Modules have their own scope

A module (`.psm1`) has its own script scope. Functions inside it see module variables, not the caller's `$script:` variables, and preference variables set by the caller (`$ErrorActionPreference`, `$WhatIfPreference`) do not automatically flow into module functions; that is a common source of "my -Verbose does not work in the module" bugs. Common parameters on an advanced function do set them locally, so `-Verbose`/`-ErrorAction` passed to the function work.

## Script blocks

A script block `{ ... }` is a piece of code as a value. Invoke with `&` (new scope) or `.` (current scope), or `.Invoke()`.

```powershell run
$double = { param($x) $x * 2 }
& $double 21
$sb = { $inner = 'set' }
& $sb; "after &: [$inner]"
. $sb; "after .: [$inner]"
$ops = @{ add = { param($a, $b) $a + $b }; mul = { param($a, $b) $a * $b } }
& $ops.mul 6 7
```

## Closures

Script blocks capture variables **by name at call time** (dynamic scope), not by value. `.GetNewClosure()` captures the current values:

```powershell run
$makers = foreach ($i in 1..3) { { "late $i" } }
$makers | ForEach-Object { & $_ }
$closures = foreach ($i in 1..3) { { "captured $i" }.GetNewClosure() }
$closures | ForEach-Object { & $_ }
```

The late-bound blocks all see `$i` as it is when they run (3, the last loop value). The closures froze 1, 2, 3.

## $using: for remote and parallel code

Script blocks that run elsewhere (`Invoke-Command -ComputerName`, `Start-Job`, `ForEach-Object -Parallel`, `Start-ThreadJob`) cannot see your variables. Use `$using:name` to pass a copy:

```powershell
$threshold = 80
Invoke-Command -ComputerName web01 -ScriptBlock { Get-Counter ... | Where-Object CookedValue -gt $using:threshold }
1..5 | ForEach-Object -Parallel { "$_ > $using:threshold" } -ThrottleLimit 5   # PowerShell 7
```

## Exercise: counter with script scope

Fix `Add-Hit` so that calling it three times makes `$hits` equal 3 at script level.

```powershell exercise id=hits
$hits = 0
function Add-Hit { $hits++ }   # TODO: fix the scope
Add-Hit; Add-Hit; Add-Hit
$hits
```

```text expect id=hits
3
```

```powershell solution id=hits
$hits = 0
function Add-Hit { $script:hits++ }
Add-Hit; Add-Hit; Add-Hit
$hits
```

## Exercise: closures

Build three multiplier script blocks for factors 2, 3 and 4 with `GetNewClosure()` and print each applied to 10.

```powershell exercise id=closure
# TODO
```

```text expect id=closure
20
30
40
```

```powershell solution id=closure
$mults = foreach ($f in 2, 3, 4) { { param($x) $x * $f }.GetNewClosure() }
foreach ($m in $mults) { & $m 10 }
```

## Interview check

**Q: Why does assigning a variable inside a function not change the outer one?**
> Assignment creates a local variable in the function's scope. Reading falls back to parent scopes, writing does not. Use `$script:` (or return a value, which is better design).

**Q: What is dynamic scoping and why is it risky?**
> A function sees variables of whoever called it, at run time. Code may silently depend on a caller's variable or pick up the wrong one. Pass parameters explicitly and use StrictMode.

**Q: What is `$using:`?**
> A way to pass a local variable's value into a script block that runs in another runspace or process (remoting, jobs, -Parallel). It is a copy; changes do not flow back.

**Q: What does `Set-StrictMode -Version Latest` catch?**
> Reading uninitialised variables, referencing non-existent properties, calling functions like methods `f(1,2)`, and out-of-bounds array indexes (version 3+). Use it in scripts and modules.

**Q: What does `GetNewClosure()` do?**
> Binds the script block to a new dynamic module that holds the current values of the variables it references, so later changes to those variables do not affect it.
