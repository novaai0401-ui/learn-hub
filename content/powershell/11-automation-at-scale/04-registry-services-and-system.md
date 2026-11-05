---
title: Registry, services, processes and CIM
description: Reading and writing the registry through its provider, managing services and processes, CIM/WMI queries, scheduled tasks and event logs, with idempotent desired-state scripts.
minutes: 15
objectives:
  - Read and write registry keys and values
  - Manage services and processes safely
  - Query CIM and write idempotent configuration scripts
---

## Explain it like I'm 10

PowerShell can manage a Windows machine: read and change registry settings, start and stop services, look at processes, query system information through CIM, and create scheduled tasks. Good scripts check first, then only change what is different.

Think of a house caretaker with a checklist: "heating set to 20, front light off, bins out on Monday". The caretaker checks each item and only fixes what is wrong. Doing the checklist twice does no harm, because the house already matches.

Tiny example: Get-ItemProperty HKLM:\SOFTWARE\MyApp reads registry values. Get-Service Spooler shows the print service; Set-Service Spooler -StartupType Manual changes it. Get-CimInstance Win32_OperatingSystem shows the Windows version.

Words to know:
- **Registry**: Windows' database of settings, browsed as HKLM: and HKCU:.
- **Service**: a background program Windows manages, like the print spooler.
- **Process**: a running program.
- **CIM / WMI**: standard ways to query system information.
- **Scheduled task**: a job Windows runs at set times.
- **Event log**: Windows' system log store.
- **Idempotent / desired state**: test, then set, so repeat runs change nothing.

> System state (services, registry, processes) differs on every machine, so these commands are shown in static fences. The runnable cells model the important pattern, idempotent "test then set", against an in-memory registry.

## Registry

The registry provider exposes `HKLM:` and `HKCU:`. **Keys** are items (folders); **values** are item properties.

```powershell
Get-ChildItem HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall |
    Get-ItemProperty | Where-Object DisplayName -like '*Git*' | Select-Object DisplayName, DisplayVersion

Get-ItemPropertyValue -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -Name CurrentBuild

$key = 'HKCU:\Software\Contoso\Agent'
if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
New-ItemProperty -Path $key -Name LogLevel -Value 2 -PropertyType DWord -Force | Out-Null   # create or overwrite, typed
Set-ItemProperty -Path $key -Name Endpoint -Value 'https://agent.contoso.com'
Remove-ItemProperty -Path $key -Name Obsolete -ErrorAction SilentlyContinue
Remove-Item -Path $key -Recurse        # delete the key
```

Value types for `-PropertyType`: `String`, `ExpandString`, `Binary`, `DWord`, `MultiString`, `QWord`. 64-bit vs 32-bit views: 32-bit apps land under `HKLM:\SOFTWARE\WOW6432Node`. Remote registry: `Invoke-Command` and run the same commands there. Writing `HKLM` needs elevation; check with `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')` or `#Requires -RunAsAdministrator`.

## Services

```powershell
Get-Service | Where-Object { $_.Status -eq 'Running' -and $_.StartType -eq 'Automatic' }
Get-Service -Name W3SVC | Restart-Service -Force -PassThru
Set-Service -Name Spooler -StartupType Disabled
Stop-Service -Name MyAgent -NoWait; (Get-Service MyAgent).WaitForStatus('Stopped', '00:00:30')
New-Service -Name MyAgent -BinaryPathName 'C:\Agent\agent.exe --service' -StartupType Automatic -Credential $gmsaCred
Get-CimInstance Win32_Service -Filter "Name='MyAgent'" | Select-Object Name, StartName, PathName, ProcessId
```

`Get-Service` does not expose the account a service runs as on 5.1; CIM's `Win32_Service` does (`StartName`). PowerShell 7 adds `-Credential`/`Remove-Service` and properties like `UserName`, `BinaryPathName`.

## Processes

```powershell
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 Name, Id, @{ n = 'MB'; e = { [math]::Round($_.WorkingSet64 / 1MB) } }
Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process -Force
$p = Start-Process -FilePath msiexec.exe -ArgumentList '/i', 'agent.msi', '/qn', '/norestart' -Wait -PassThru -NoNewWindow
if ($p.ExitCode -notin 0, 3010) { throw "install failed: $($p.ExitCode)" }      # 3010 = success, reboot required
```

`Start-Process -Wait -PassThru` is how you get an installer's exit code; `& .\tool.exe` with `$LASTEXITCODE` is better for console tools whose output you want.

## CIM / WMI

`Get-CimInstance` (WS-Man/DCOM, works in 5.1 and 7) replaced `Get-WmiObject` (removed in 7).

```powershell
Get-CimInstance -ClassName Win32_OperatingSystem | Select-Object Caption, Version, LastBootUpTime
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" |
    Select-Object DeviceID, @{ n = 'FreeGB'; e = { [math]::Round($_.FreeSpace / 1GB, 1) } }
$s = New-CimSession -ComputerName web01, web02          # one session, many queries
Get-CimInstance -CimSession $s -ClassName Win32_ComputerSystem
Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'notepad.exe' }
```

Filter in WQL (`-Filter`), not with `Where-Object`: the filtering then happens on the target.

## Scheduled tasks and event logs

```powershell
$action  = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoProfile -File C:\ops\cleanup.ps1'
$trigger = New-ScheduledTaskTrigger -Daily -At 2am
Register-ScheduledTask -TaskName 'Ops-Cleanup' -Action $action -Trigger $trigger -User 'SYSTEM' -RunLevel Highest

Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 2; StartTime = (Get-Date).AddDays(-1) } -MaxEvents 50
```

`Get-WinEvent -FilterHashtable` filters inside the event log service and is far faster than `Get-EventLog` (removed in 7) or piping to `Where-Object`.

## Idempotency: test, then set

Configuration scripts must be safe to run twice. The pattern (and what DSC formalises as Get/Test/Set):

```powershell run
# In-memory stand-in for a registry key so the pattern is runnable anywhere
$registry = @{ 'HKLM:\SOFTWARE\Contoso' = @{ LogLevel = 1 } }
function Set-RegValueIdempotent([string] $Key, [string] $Name, $Value) {
    if (-not $registry.ContainsKey($Key)) { $registry[$Key] = @{}; "created key $Key" }
    $current = $registry[$Key][$Name]
    if ($current -eq $Value) { "$Name already $Value, no change"; return }
    $registry[$Key][$Name] = $Value
    "$Name changed from [$current] to [$Value]"
}
Set-RegValueIdempotent 'HKLM:\SOFTWARE\Contoso' LogLevel 2
Set-RegValueIdempotent 'HKLM:\SOFTWARE\Contoso' LogLevel 2
Set-RegValueIdempotent 'HKLM:\SOFTWARE\Contoso\Agent' Endpoint 'https://x'
```

Report "changed / not changed" so the pipeline (and Ansible-style tooling calling your script) can show drift.

## Exercise: desired service state

Given the current state of three fake services and the desired state, print the action needed for each (`start NAME`, `stop NAME`, `ok NAME`), sorted by name. Only `Running`/`Stopped` matter.

```powershell exercise id=desired
$current = @{ Spooler = 'Running'; W3SVC = 'Stopped'; MyAgent = 'Running' }
$desired = @{ Spooler = 'Stopped'; W3SVC = 'Running'; MyAgent = 'Running' }
# TODO
```

```text expect id=desired
ok MyAgent
stop Spooler
start W3SVC
```

```powershell solution id=desired
$current = @{ Spooler = 'Running'; W3SVC = 'Stopped'; MyAgent = 'Running' }
$desired = @{ Spooler = 'Stopped'; W3SVC = 'Running'; MyAgent = 'Running' }
foreach ($name in $desired.Keys | Sort-Object) {
    if ($current[$name] -eq $desired[$name]) { "ok $name" }
    elseif ($desired[$name] -eq 'Running') { "start $name" }
    else { "stop $name" }
}
```

## Exercise: installer exit codes

Write `Test-InstallResult` returning `success`, `reboot` or `failed: N` for MSI exit codes (0 success, 3010 and 1641 reboot required), then test it with 0, 3010, 1603.

```powershell exercise id=msi
function Test-InstallResult([int] $Code) {
    # TODO
}
0, 3010, 1603 | ForEach-Object { Test-InstallResult $_ }
```

```text expect id=msi
success
reboot
failed: 1603
```

```powershell solution id=msi
function Test-InstallResult([int] $Code) {
    switch ($Code) {
        0                { 'success'; break }
        { $_ -in 3010, 1641 } { 'reboot'; break }
        default          { "failed: $Code" }
    }
}
0, 3010, 1603 | ForEach-Object { Test-InstallResult $_ }
```

## Interview check

**Q: How do you read and write a registry value in PowerShell?**
> Through the registry provider: `Get-ItemProperty`/`Get-ItemPropertyValue` to read, `New-ItemProperty -PropertyType DWord -Force` or `Set-ItemProperty` to write; keys are items you create with `New-Item -Force` and test with `Test-Path`.

**Q: Get-WmiObject vs Get-CimInstance?**
> `Get-CimInstance` uses WS-Man (or DCOM via session options), supports CIM sessions and works in PowerShell 7; `Get-WmiObject` is DCOM-only, legacy, and removed in 7.

**Q: How do you get an installer's exit code?**
> `Start-Process -FilePath ... -Wait -PassThru` and read `.ExitCode` (treat 3010/1641 as success-with-reboot for MSI). For console tools, call with `&` and check `$LASTEXITCODE`.

**Q: What makes a configuration script idempotent?**
> It tests current state before changing anything and only changes what differs, so running it repeatedly converges to the same state with no side effects. It should report what changed.

**Q: How do you query event logs efficiently?**
> `Get-WinEvent -FilterHashtable @{LogName=...; Id=...; Level=...; StartTime=...}` or `-FilterXPath`, which filter in the event log service; avoid fetching everything and filtering with `Where-Object`.
