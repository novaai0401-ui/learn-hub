---
title: ShouldProcess, -WhatIf and -Confirm
description: Making state-changing functions safe with SupportsShouldProcess, ConfirmImpact, $ConfirmPreference, -Force and passing WhatIf down to cmdlets.
minutes: 13
objectives:
  - Implement SupportsShouldProcess correctly
  - Explain ConfirmImpact vs $ConfirmPreference
  - Use -Force and ShouldContinue appropriately
---

## Explain it like I'm 10

Some functions change things: they delete files, stop services or restart computers. ShouldProcess lets your function support -WhatIf ("tell me what you would do") and -Confirm ("ask me first"), just like built-in cmdlets.

Think of a haircut. A careful hairdresser first shows you in the mirror where they would cut (WhatIf), and for big changes asks "are you sure?" (Confirm). Small trims can just happen; a shaved head always gets a question.

Tiny example: with [CmdletBinding(SupportsShouldProcess)], code like if ($PSCmdlet.ShouldProcess('old.log','Delete')) { Remove-Item old.log } prints "What if: Performing Delete on old.log" when run with -WhatIf, and deletes nothing.

ConfirmImpact says how risky an action is; $ConfirmPreference sets how risky something must be before PowerShell asks automatically.

Words to know:
- **SupportsShouldProcess**: enables -WhatIf and -Confirm on a function.
- **ShouldProcess()**: the check that decides whether to really act.
- **-WhatIf**: describe changes without making them.
- **-Confirm**: ask before each change.
- **ConfirmImpact**: Low, Medium or High risk level.
- **-Force**: skip confirmation when the caller is sure.

## Why

Any function that **changes state** (deletes files, stops services, calls an API that writes) should support `-WhatIf` (show what would happen) and `-Confirm` (ask first). Interviewers ask this to check you write production-safe tooling. PSScriptAnalyzer flags `Remove-`/`Set-`/`Stop-` functions without it (`PSUseShouldProcessForStateChangingFunctions`).

## The pattern

```powershell run
function Remove-OldLog {
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory, ValueFromPipeline)] [string] $Path)
    process {
        if ($PSCmdlet.ShouldProcess($Path, 'Delete log')) {
            Remove-Item -LiteralPath $Path
            "deleted $Path"
        }
    }
}
'a.log', 'b.log' | ForEach-Object { Set-Content $_ 'x' }
'a.log', 'b.log' | Remove-OldLog -WhatIf
(Get-ChildItem -Filter *.log).Count
Remove-OldLog -Path a.log
(Get-ChildItem -Filter *.log).Name
```

`ShouldProcess(target, action)` returns `$false` under `-WhatIf` (after printing `What if: Performing the operation "action" on target "target".`) and asks the user under `-Confirm`. `SupportsShouldProcess` adds the `-WhatIf` and `-Confirm` parameters. Never call `ShouldProcess` without `SupportsShouldProcess`, and never add the attribute without calling it.

## WhatIf flows down

`-WhatIf` sets `$WhatIfPreference` in your function's scope, so cmdlets you call inside inherit it automatically, even outside your `ShouldProcess` check:

```powershell run
function Reset-Workspace {
    [CmdletBinding(SupportsShouldProcess)]
    param()
    New-Item -ItemType Directory -Name build | Out-Null
    'created build folder'
}
Reset-Workspace -WhatIf
Test-Path build
```

`New-Item` printed its own "What if" and created nothing. (Inheritance into commands from **other modules** is less reliable: preference variables do not cross module scope boundaries. Pass `-WhatIf:$WhatIfPreference` explicitly when calling into module functions.)

## ConfirmImpact and $ConfirmPreference

Each function declares how dangerous it is: `[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]` (`Low`, `Medium` default, `High`). PowerShell prompts automatically when `ConfirmImpact >= $ConfirmPreference` (default `High`). So a `High` impact function asks every time unless the caller passes `-Confirm:$false` or uses `-Force` logic you write.

```powershell
function Remove-Database {
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
    param([Parameter(Mandatory)] [string] $Name, [switch] $Force)
    if ($Force -and -not $PSBoundParameters.ContainsKey('Confirm')) { $ConfirmPreference = 'None' }
    if ($PSCmdlet.ShouldProcess($Name, 'DROP DATABASE')) { Invoke-Sql "DROP DATABASE [$Name]" }
}
Remove-Database -Name scratch -Confirm:$false   # CI: no prompt
```

`$PSCmdlet.ShouldContinue(query, caption)` is a separate, always-asking prompt for extra-dangerous operations; it is not suppressed by `-Confirm:$false`, so pair it with `-Force`. In automation, prompts are bugs: a non-interactive host fails the call.

## Exercise: implement ShouldProcess

Make `Stop-Worker` support `-WhatIf`. Under `-WhatIf` it must not add to `$script:stopped`; otherwise it adds the name. The calls print `What if` lines from PowerShell, then the stopped list.

```powershell exercise id=whatif
$script:stopped = @()
function Stop-Worker {
    # TODO: [CmdletBinding(SupportsShouldProcess)], param, ShouldProcess($Name, 'Stop worker')
    param([string] $Name)
    $script:stopped += $Name
}
Stop-Worker -Name w1 -WhatIf
Stop-Worker -Name w2
"stopped: $($script:stopped -join ',')"
```

```text expect id=whatif
What if: Performing the operation "Stop worker" on target "w1".
stopped: w2
```

```powershell solution id=whatif
$script:stopped = @()
function Stop-Worker {
    [CmdletBinding(SupportsShouldProcess)]
    param([string] $Name)
    if ($PSCmdlet.ShouldProcess($Name, 'Stop worker')) { $script:stopped += $Name }
}
Stop-Worker -Name w1 -WhatIf
Stop-Worker -Name w2
"stopped: $($script:stopped -join ',')"
```

## Interview check

**Q: How do you add -WhatIf to your function?**
> `[CmdletBinding(SupportsShouldProcess)]` and wrap every state change in `if ($PSCmdlet.ShouldProcess($target, $action)) { ... }`. The attribute adds `-WhatIf`/`-Confirm`; the call implements them.

**Q: When does PowerShell prompt automatically?**
> When the function's `ConfirmImpact` is greater than or equal to `$ConfirmPreference` (default High), or the caller passes `-Confirm`. `-Confirm:$false` suppresses it.

**Q: Does -WhatIf propagate to cmdlets called inside?**
> Yes within the same scope chain through `$WhatIfPreference`, so built-in cmdlets honour it. Across module boundaries preference variables may not propagate, so pass `-WhatIf:$WhatIfPreference` explicitly for module commands. Native executables and .NET calls never honour it.

**Q: ShouldProcess vs ShouldContinue?**
> ShouldProcess integrates with -WhatIf/-Confirm and preferences. ShouldContinue always prompts (unless you bypass it, typically with `-Force`), for "are you really sure" second confirmations.

**Q: Why are prompts dangerous in CI?**
> No one can answer; non-interactive hosts fail the command (or hang in some hosts). Design functions so automation can pass `-Confirm:$false`/`-Force` and never depends on interactive input.
