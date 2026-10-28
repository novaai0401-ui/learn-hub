---
title: Execution policy, profiles and running scripts
description: How .ps1 files are run, what execution policy really is (and is not), the profile files, and the call and dot-source operators.
minutes: 12
objectives:
  - Run scripts with & and dot-sourcing and explain the scope difference
  - Explain execution policies and their scopes
  - Know the four profile paths and when they load
---

## Running a script

PowerShell never runs a script from the current folder by bare name; you must say `.\deploy.ps1`. This stops someone dropping a malicious `ls.ps1` into a folder you happen to be in.

| Syntax | Effect |
|---|---|
| `.\script.ps1` or `& .\script.ps1` | Runs in a **child scope**; its variables disappear when it ends |
| `. .\script.ps1` | **Dot-source**: runs in the **current** scope; its functions and variables stay |
| `& $path @args` | Call operator: run a command whose name is in a variable or contains spaces |
| `pwsh -File x.ps1 -Name a` | New process, arguments bound to the script's `param()` |
| `pwsh -Command "..."` | New process, a command string |

```powershell run
Set-Content -Path lib.ps1 -Value '$libVar = "loaded"; function Get-Greeting { "hi from lib" }'
& .\lib.ps1
"after & : [$libVar]"
. .\lib.ps1
"after . : [$libVar]"
Get-Greeting
```

## Execution policy

Execution policy decides whether **script files** (`.ps1`, `.psm1`, profiles, `.ps1xml`) may run. It does not affect commands you type.

| Policy | Meaning |
|---|---|
| `Restricted` | No scripts. Default on Windows **client** for 5.1 |
| `RemoteSigned` | Local scripts run; files carrying a Mark of the Web (downloaded) must be signed. Default on Windows **Server**, and for pwsh on Windows |
| `AllSigned` | Every script must be signed by a trusted publisher |
| `Unrestricted` | Everything runs; downloaded files prompt. Effective on Linux/macOS, where policy is not enforced |
| `Bypass` | Nothing blocked, no prompts. For automation that hosts PowerShell |
| `Undefined` | Nothing set at this scope |

Scopes, highest precedence first: `MachinePolicy`, `UserPolicy` (both from Group Policy), `Process`, `CurrentUser`, `LocalMachine`. `Get-ExecutionPolicy -List` shows all of them.

```powershell
Get-ExecutionPolicy -List
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser   # no admin needed
pwsh -ExecutionPolicy Bypass -File .\build.ps1         # Process scope, this run only
Unblock-File .\downloaded.ps1                           # removes the Zone.Identifier stream
```

> **Execution policy is not a security boundary.** Microsoft says so in `about_Execution_Policies`. Anyone can bypass it with `-ExecutionPolicy Bypass`, by piping script text into `powershell -`, or with `Invoke-Expression (Get-Content x.ps1 -Raw)`. It is a safety belt against running scripts by accident. Real controls are App Control for Business (WDAC) or AppLocker (which put PowerShell into Constrained Language Mode), signing enforced by policy, and logging (module 13).

## Profiles

A profile is a script that runs when a session starts (unless `-NoProfile`). There are four, per host:

| `$PROFILE.` property | Applies to |
|---|---|
| `AllUsersAllHosts` | all users, all hosts |
| `AllUsersCurrentHost` | all users, this host (console, VS Code) |
| `CurrentUserAllHosts` | you, all hosts |
| `CurrentUserCurrentHost` | you, this host (what `$PROFILE` alone gives) |

5.1 keeps them under `Documents\WindowsPowerShell`, 7 under `Documents\PowerShell`, so the two do not share profiles. Typical contents: `Set-PSReadLineOption`, aliases, a `prompt` function, `Import-Module`. Keep it fast. **Automation should always use `-NoProfile`** so a developer's profile cannot change a build's behaviour.

```powershell
if (-not (Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force }
code $PROFILE
# inside:
Set-PSReadLineOption -PredictionSource History
function prompt { "PS $($executionContext.SessionState.Path.CurrentLocation)> " }
```

## Exercise: dot-source vs call

`tool.ps1` sets `$count = 5`. Print `[]` after running it with `&`, and `[5]` after dot-sourcing it.

```powershell exercise id=dot-source
Set-Content -Path tool.ps1 -Value '$count = 5'
# TODO: run with & then print "[$count]"; dot-source then print "[$count]"
```

```text expect id=dot-source
[]
[5]
```

```powershell solution id=dot-source
Set-Content -Path tool.ps1 -Value '$count = 5'
& .\tool.ps1
"[$count]"
. .\tool.ps1
"[$count]"
```

## Interview check

**Q: Is execution policy a security feature?**
> No, it is a safety feature. It prevents accidental execution of unsigned or downloaded scripts, but any user can bypass it (`-ExecutionPolicy Bypass`, `Invoke-Expression`, piping to stdin). Use WDAC/AppLocker with Constrained Language Mode, signing and logging for real controls.

**Q: What is the difference between `& .\x.ps1` and `. .\x.ps1`?**
> `&` runs it in a child scope, so its variables and functions vanish afterwards. Dot-sourcing runs it in the caller's scope, so definitions persist; that is how you load a library of functions into a session or profile.

**Q: What is RemoteSigned and how does PowerShell know a file is remote?**
> Local scripts run unsigned; scripts from the internet must be signed. Windows marks downloaded files with a `Zone.Identifier` alternate data stream (Mark of the Web); `Unblock-File` removes it.

**Q: Why use `-NoProfile` in CI?**
> Profiles are per-user scripts that can define aliases, change preferences or import modules. A build should be reproducible and fast, independent of whoever's account it runs under.

**Q: Which execution policy scope wins?**
> Group Policy scopes (MachinePolicy, then UserPolicy) override everything; then Process, CurrentUser and LocalMachine. The effective policy is the first scope that is not Undefined.
