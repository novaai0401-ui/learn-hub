---
title: Hardening, logging and injection risks
description: Invoke-Expression and injection, safe dynamic invocation, Constrained Language Mode with WDAC/AppLocker, AMSI, script block and module logging, transcription, code signing and PowerShell 2.0 downgrade attacks.
minutes: 15
objectives:
  - Recognise and fix command injection in PowerShell
  - Explain the defensive layers (CLM, AMSI, logging, signing)
  - Explain why execution policy and obfuscation are not controls
---

## Explain it like I'm 10

PowerShell is powerful, so attackers like it too. This lesson covers code injection through Invoke-Expression, safe alternatives, restricted language modes, Windows defences like AMSI, logging, and code signing.

Think of a school where any note handed to the teacher is read out and obeyed. If a pupil writes their own note saying "and cancel homework", that is injection. Safer schools only accept notes from a fixed list of forms, check signatures, and keep a record of every note read aloud.

Tiny example: Invoke-Expression "Get-Item $userInput" is dangerous: if userInput is "x; Remove-Item C:\data", both commands run. Get-Item -LiteralPath $userInput only ever treats it as a path.

Logging every script block lets defenders see what really ran, even if it was hidden or encoded.

Words to know:
- **Injection**: tricking code into running attacker-supplied commands.
- **Invoke-Expression**: runs a string as code; risky with outside input.
- **Constrained Language Mode**: a restricted mode that blocks risky features.
- **WDAC / AppLocker**: Windows tools that control which code may run.
- **AMSI**: an interface letting antivirus scan scripts before they run.
- **Script block logging / transcription**: recording code and session output.
- **Code signing**: a digital signature proving who wrote a script.
- **Downgrade attack**: using old PowerShell 2.0 to avoid newer defences.

## Injection: Invoke-Expression and friends

`Invoke-Expression` (`iex`) parses a **string as code**. Any user-controlled data in that string can run arbitrary commands. The same applies to `[scriptblock]::Create($text)`, `$ExecutionContext.InvokeCommand.ExpandString($text)`, `Add-Type` with interpolated source, and building `cmd /c` or `bash -c` strings.

```powershell run
function Get-FileLength-Unsafe([string] $Name) { Invoke-Expression "(Get-Item -LiteralPath '$Name').Length" }
function Get-FileLength-Safe([string] $Name) { (Get-Item -LiteralPath $Name -ErrorAction Stop).Length }
Set-Content -Path data.txt -Value 'hello' -NoNewline
Get-FileLength-Unsafe 'data.txt'
Get-FileLength-Safe 'data.txt'
$evil = "data.txt').Length; 'INJECTED CODE RAN'; ('data.txt"
Get-FileLength-Unsafe $evil
try { Get-FileLength-Safe $evil } catch { 'safe version: treated as a literal file name, not found' }
```

Safe patterns for "dynamic" needs:

| Need | Instead of iex |
|---|---|
| Call a command whose name is in a variable | `& $commandName @params` (validate the name against an allow-list) |
| Variable parameters | splatting `@params` |
| Pick behaviour from input | `switch` / hashtable of script blocks |
| Read data | `ConvertFrom-Json`, `Import-PowerShellDataFile` (for `.psd1`, safe: data only) |
| Run a native tool | `& tool.exe $arg1 $arg2` (each argument passed separately) |

```powershell run
$allowed = @{ status = { 'service is up' }; version = { 'v1.2.3' } }
foreach ($action in 'status', 'version', 'rm -rf /') {
    if ($allowed.ContainsKey($action)) { & $allowed[$action] } else { "rejected: $action" }
}
Set-Content settings.psd1 "@{ Name = 'shop'; Replicas = 3 }"
$cfg = Import-PowerShellDataFile settings.psd1
"$($cfg.Name) x$($cfg.Replicas)"
```

`Import-PowerShellDataFile` only allows literal data (no commands), unlike dot-sourcing a `.ps1` config, which executes it.

## Language modes

```powershell run
$ExecutionContext.SessionState.LanguageMode
```

* **FullLanguage**: normal.
* **ConstrainedLanguage (CLM)**: no arbitrary .NET types (only an allow-list), no `Add-Type`, no COM, limited `New-Object`; enforced automatically when **App Control for Business (WDAC)** or **AppLocker** script rules are active, and trusted (allowed/signed) scripts still run in FullLanguage. This blocks most PowerShell malware techniques.
* **RestrictedLanguage** / **NoLanguage**: data sections and JEA endpoints.

Setting `$ExecutionContext.SessionState.LanguageMode` or `__PSLockdownPolicy` by hand is not a security boundary; enforcement must come from WDAC/AppLocker.

## Detection and logging

| Feature | What it records | Enable via |
|---|---|---|
| **Script block logging** | The de-obfuscated code of every script block, event 4104 in `Microsoft-Windows-PowerShell/Operational` | GPO: Turn on PowerShell Script Block Logging |
| Module logging | Pipeline execution details for chosen modules, event 4103 | GPO: Turn on Module Logging |
| Transcription | Full input/output of sessions to files | GPO: Turn on PowerShell Transcription / `Start-Transcript` |
| **AMSI** | Antimalware Scan Interface: script content is passed to the AV (e.g. Defender) before execution, even if it was obfuscated or downloaded in memory | On by default in 5.1+ on Windows 10+ |
| Protected Event Logging | Encrypts logged content with a certificate so secrets in logs are protected | GPO |

PowerShell automatically logs script blocks that look suspicious (warning level) even without the policy. PowerShell 7 has its own policy keys (`PowerShellCore` in the registry / its own ADMX) and on Linux logs to syslog.

## Other hardening points

* **Remove PowerShell 2.0** (`Disable-WindowsOptionalFeature -Online -FeatureName MicrosoftWindowsPowerShellV2Root`; it was removed from recent Windows 11 and Server releases): v2 has no AMSI, no script block logging and no CLM, so `powershell -Version 2` is a downgrade attack.
* **Code signing**: `Set-AuthenticodeSignature -FilePath x.ps1 -Certificate $cert -TimestampServer http://timestamp.digicert.com`, enforce with AllSigned via GPO or with WDAC rules. Check with `Get-AuthenticodeSignature`.
* **Least privilege**: JEA for operators, gMSAs for services, no domain admin in scripts.
* **Do not download and execute** (`iwr ... | iex`): pin and verify (`Get-FileHash -Algorithm SHA256`) or install from a trusted, mirrored repository.
* Execution policy is not on this list on purpose: it is a safety feature, bypassable by design.

```powershell run
Set-Content -Path tool.ps1 -Value "'tool output'"
$expected = (Get-FileHash -Path tool.ps1 -Algorithm SHA256).Hash
$actual = (Get-FileHash -Path tool.ps1 -Algorithm SHA256).Hash
if ($actual -eq $expected) { 'hash verified, running'; & .\tool.ps1 }
Add-Content -Path tool.ps1 -Value "'tampered'"
$actual = (Get-FileHash -Path tool.ps1 -Algorithm SHA256).Hash
if ($actual -ne $expected) { 'hash mismatch, refusing to run' }
"hash length: $($expected.Length) hex chars"
```

## Exercise: remove the injection

`Invoke-Report` builds a command string with `Invoke-Expression`. Rewrite it without `iex`, using an allow-list of report names mapped to script blocks and passing `$Top` as a real parameter. Unknown names must print `unknown report: <name>`.

```powershell exercise id=noiex
function Invoke-Report([string] $Name, [int] $Top = 2) {
    Invoke-Expression "Get-Report-$Name -Top $Top"     # TODO: replace with an allow-list
}
function Get-Report-Sales([int] $Top) { (1..$Top | ForEach-Object { "sale $_" }) -join ',' }
function Get-Report-Users([int] $Top) { (1..$Top | ForEach-Object { "user $_" }) -join ',' }
Invoke-Report -Name Sales
Invoke-Report -Name Users -Top 3
Invoke-Report -Name 'Sales; Remove-Item *'
```

```text expect id=noiex
sale 1,sale 2
user 1,user 2,user 3
unknown report: Sales; Remove-Item *
```

```powershell solution id=noiex
function Get-Report-Sales([int] $Top) { (1..$Top | ForEach-Object { "sale $_" }) -join ',' }
function Get-Report-Users([int] $Top) { (1..$Top | ForEach-Object { "user $_" }) -join ',' }
function Invoke-Report([string] $Name, [int] $Top = 2) {
    $reports = @{ Sales = ${function:Get-Report-Sales}; Users = ${function:Get-Report-Users} }
    if (-not $reports.ContainsKey($Name)) { return "unknown report: $Name" }
    & $reports[$Name] -Top $Top
}
Invoke-Report -Name Sales
Invoke-Report -Name Users -Top 3
Invoke-Report -Name 'Sales; Remove-Item *'
```

`${function:Name}` returns a function's script block, a neat way to build dispatch tables.

## Interview check

**Q: Why is Invoke-Expression dangerous?**
> It executes a string as code, so any untrusted data concatenated into it becomes code (command injection). Use the call operator with validated command names, splatting, dispatch tables, or data parsers instead.

**Q: What is Constrained Language Mode and what enforces it?**
> A restricted language mode that blocks arbitrary .NET, COM and Add-Type. It is enforced system-wide by WDAC (App Control for Business) or AppLocker policies; scripts allowed by the policy run in FullLanguage. Setting it manually is not a security boundary.

**Q: Which PowerShell logging would you turn on for security monitoring?**
> Script block logging (event 4104, records de-obfuscated code), module logging (4103), transcription to a protected share, all forwarded to a SIEM, plus Protected Event Logging if secrets might be logged. AMSI integration with the AV is on by default.

**Q: What is a PowerShell downgrade attack?**
> Running `powershell -Version 2` to use the 2.0 engine, which has no AMSI, script block logging or CLM. Mitigate by removing the PowerShell 2.0 feature (and .NET 3.5 where not needed).

**Q: How do you safely run a script downloaded from the internet in automation?**
> Do not pipe it into `iex`. Download to a file, verify a pinned SHA-256 hash or Authenticode signature (`Get-AuthenticodeSignature`), review it, preferably host it in your own repository, then run it with `-File`.
