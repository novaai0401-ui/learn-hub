---
title: Top 20 PowerShell interview questions, answered in depth
description: The questions that come up most in PowerShell, DevOps and Windows automation interviews, with senior-level answers, follow-ups and runnable proof.
minutes: 25
objectives:
  - Answer the 20 most common PowerShell questions with mechanism and trade-off
  - Anticipate the follow-up question for each
  - Prove key claims with code
---

## Explain it like I'm 10

This lesson gathers the PowerShell questions that come up most in DevOps and Windows automation interviews, with senior-level answers, follow-up questions and small runnable proofs.

Think of the most common questions in a driving test: the examiner will almost always ask about mirrors, signals and parking. Interviewers do the same with PowerShell: objects in the pipeline, error kinds, scopes, arrays and remoting.

Tiny example: "Why is += on an array slow?" A short answer: it copies the whole array each time. A senior answer adds a two-line proof ($b = $a; $a += 2 leaves $b unchanged, because += built a brand-new array) and names a List or loop output as the fix.

Each answer links back to concepts from earlier in the track, so this is a revision map too.

Words to know:
- **Senior-level answer**: explains why, the trade-offs, and where it breaks.
- **Follow-up**: a deeper question that tests real understanding.
- **Runnable proof**: a small piece of code that shows your claim is true.
- **DevOps**: the practice of building, shipping and running software with automation.

Read the question, answer aloud, then compare. Each answer ends with the follow-up an interviewer typically asks next.

### 1. What is PowerShell and how is it different from cmd or bash?
A .NET-based shell and language whose pipeline passes **objects**, not text. cmd and bash pass byte streams that you parse with `findstr`/`grep`/`awk`; PowerShell binds properties and parameters by name and type. It also has a consistent Verb-Noun command model, a full scripting language with exceptions, classes and modules, and remoting. *Follow-up: so when does text still matter?* At the edges: native tools, files and the final display.

### 2. Windows PowerShell 5.1 vs PowerShell 7?
5.1: .NET Framework, Windows-only, in-box, maintenance mode. 7.x: modern .NET, cross-platform, side-by-side, LTS releases tied to .NET LTS (7.6 on .NET 10 is current; 7.4 on .NET 8 and the 7.5 Stable release end support on 10 Nov 2026), UTF-8 (no BOM) defaults, SSH remoting, `-Parallel`, `&&`/`||`, ternary, `??`. *Follow-up: what breaks when migrating?* Removed cmdlets (`Get-WmiObject`, `Get-EventLog`), Windows-only modules (use `-UseWindowsPowerShell`), encoding defaults, JSON date/escaping and array enumeration differences.

### 3. Explain the pipeline and parameter binding.
Objects stream one at a time; each is bound to the next command's parameters **ByValue** (whole object, by type) or **ByPropertyName** (property name or alias matches a parameter). *Follow-up: how do you debug a binding failure?* `Get-Help -Full` (Accept pipeline input), `Get-Member`, `Trace-Command -Name ParameterBinding`.

### 4. What does Get-Member do and why is it central?
Shows the type, properties and methods of objects in the pipeline, which is how you discover what you can filter or select on. *Follow-up: why does `$arr | gm` show the element type?* The pipeline unrolls collections; use `-InputObject`.

### 5. Terminating vs non-terminating errors?
Non-terminating errors (most cmdlet failures per item) are written to the error stream and execution continues; terminating ones (`throw`, .NET exceptions, `-ErrorAction Stop`) unwind to `try/catch`. *Follow-up: why didn't my catch fire?* The error was non-terminating; add `-ErrorAction Stop` or set `$ErrorActionPreference`.

### 6. How do you write an advanced function?
`[CmdletBinding()]`, a `param()` block with `[Parameter()]` attributes, validation attributes, pipeline support via `ValueFromPipeline*` and `begin/process/end`, `SupportsShouldProcess` for changes, comment-based help, output objects. *Follow-up: what does CmdletBinding add?* Common parameters, `$PSCmdlet`, strict binding.

### 7. begin, process, end?
`begin` once before input (pipeline parameters not yet bound), `process` per pipeline object, `end` once after. No blocks means `end`. *Follow-up: support both pipeline and array input?* `[string[]]` with `ValueFromPipeline` and a `foreach` inside `process`.

### 8. What is ShouldProcess and why does it matter?
The mechanism behind `-WhatIf`/`-Confirm`: declare `SupportsShouldProcess`, gate each change with `$PSCmdlet.ShouldProcess(target, action)`. Production tooling that changes state must support a dry run. *Follow-up: when does it prompt automatically?* When `ConfirmImpact >= $ConfirmPreference`.

### 9. Explain scopes.
Global, script, local, private; child scopes read parents' variables (dynamic scoping) but assignments create locals unless you use `$script:`/`$global:`. Modules have their own scope. Remote/parallel code needs `$using:`. *Follow-up: why doesn't my module see `$VerbosePreference`?* Module session state isolation.

### 10. Single vs double quotes, and `$()`?
Single quotes are literal; double quotes expand variables and backtick escapes, but only the variable name, so properties and expressions need `$( )`. *Follow-up: what does `"$user.Name"` print?* The object's string form followed by `.Name`.

### 11. `-eq`, `-like`, `-match`, `-contains`, `-in`?
Equality; wildcard over the whole string; regex anywhere with `$Matches`; collection membership (collection on the left); membership with operands reversed. All case-insensitive by default; `c` prefix for case-sensitive. *Follow-up: what does `1,2,3 -eq 2` return?* `2`: operators filter when the left side is a collection.

### 12. Arrays: why is `+=` slow and what do you use instead?
Arrays are fixed size; `+=` copies, O(n^2) in a loop. Assign loop output directly or use `[System.Collections.Generic.List[T]]`. *Follow-up: why not ArrayList?* Untyped and `.Add()` leaks its index into output.

### 13. Hashtable vs `[ordered]` vs `[pscustomobject]`?
Hashtable: unordered key/value lookup. `[ordered]`: insertion-ordered dictionary. `[pscustomobject]`: an object with properties, the right output type for functions. *Follow-up: why use a hashtable for performance?* O(1) lookups instead of nested `Where-Object` scans.

### 14. How do you handle CSV and JSON?
`Import-Csv`/`Export-Csv -NoTypeInformation` (all values are strings), `ConvertFrom-Json` (PSCustomObjects), `ConvertTo-Json -Depth N -Compress`. *Follow-up: the JSON shows `System.Collections.Hashtable`?* Default depth 2.

### 15. How do you run commands on many remote machines?
`Invoke-Command -ComputerName $list -ScriptBlock {...} -ThrottleLimit N` over WinRM (or `-HostName` over SSH), sessions for reuse, `$using:` for local values, results tagged with `PSComputerName`. *Follow-up: why can't I call methods on the results?* They are deserialized property bags. *And the double hop?* Kerberos delegation; prefer RBCD.

### 16. Jobs vs runspaces vs `-Parallel`?
`Start-Job` = child process (isolated, slow). Thread jobs and `ForEach-Object -Parallel` (7) = runspaces on threads (fast, shared process, thread-safety concerns). Raw runspace pools for full control. *Follow-up: when is parallel slower?* Small CPU-bound items.

### 17. What is execution policy?
A safety feature that controls script loading (Restricted, RemoteSigned, AllSigned, Unrestricted, Bypass) at several scopes, GPO winning. Not a security boundary: trivially bypassed. *Follow-up: then what is a real control?* WDAC/AppLocker with CLM, signing, logging.

### 18. How do you handle credentials securely?
`[PSCredential]` parameters, vaults via SecretManagement or Key Vault, managed identities/gMSAs/OIDC instead of stored secrets, DPAPI `Export-Clixml` only for same-user/machine needs; SecureString limits on Linux. *Follow-up: is SecureString safe?* It prevents accidental exposure only.

### 19. How do you test and lint PowerShell?
Pester 5 (Describe/It/Should, BeforeAll, Mock/Should -Invoke, TestDrive, NUnit/JUnit output, coverage) and PSScriptAnalyzer with a settings file, both in CI on 5.1 and 7 if you support both. *Follow-up: what is the Pester 5 discovery gotcha?* Code directly in Describe runs at discovery only.

### 20. How do you make a script safe for CI/CD?
Non-interactive, `$ErrorActionPreference = 'Stop'`, StrictMode, check `$LASTEXITCODE` for native tools, meaningful `exit` codes, parameters instead of edits, idempotent operations, secrets from the platform, `-NoProfile`. *Follow-up: why is the job green despite errors?* Non-terminating errors and native exit codes do not fail the process by themselves.

## Proof by running

```powershell run
# 3: binding by property name
function Show-It { [CmdletBinding()] param([Parameter(ValueFromPipelineByPropertyName)] [Alias('ComputerName')] $Server) process { "bound $Server" } }
[pscustomobject]@{ ComputerName = 'web01' } | Show-It
# 5: non-terminating vs terminating
try { Get-Item nope -ErrorAction SilentlyContinue; 'continued' } catch { 'caught' }
try { Get-Item nope -ErrorAction Stop } catch { 'caught after Stop' }
# 11: operators filter collections
(1, 2, 3, 2 -eq 2) -join ','
# 12: += creates a new array each time
$a = @(1); $b = $a; $a += 2; "a=$($a -join ',') b=$($b -join ',')"
# 14: depth
@{ a = @{ b = @{ c = 1 } } } | ConvertTo-Json -Compress -WarningAction SilentlyContinue
```

## Exercise: rapid proofs

Print, one per line: the result of `'PowerShell' -like 'power*'`, of `'a','b' -contains 'B'`, of `@(Get-ChildItem -Filter none*).Count`, and the type name of `(1,2) + 3`.

```powershell exercise id=rapid-proof
# TODO: four lines
```

```text expect id=rapid-proof
True
True
0
Object[]
```

```powershell solution id=rapid-proof
'PowerShell' -like 'power*'
'a', 'b' -contains 'B'
@(Get-ChildItem -Filter none*).Count
((1, 2) + 3).GetType().Name
```

## Interview check

**Q: In one sentence, why objects in the pipeline?**
> So commands bind on typed properties instead of parsing text, which makes pipelines robust, composable and locale-independent.

**Q: Name three things that differ between 5.1 and 7 that can break a script.**
> File encoding defaults (ANSI/UTF-16 vs UTF-8 no BOM), removed cmdlets like `Get-WmiObject`, and JSON differences (array enumeration from `ConvertFrom-Json`, date format, escaping). Also 7-only syntax such as `&&` and ternary.

**Q: How do you make a function production-grade?**
> CmdletBinding, typed and validated parameters, pipeline support, ShouldProcess for changes, objects as output, errors via Write-Error/ThrowTerminatingError, comment-based help, Pester tests, PSSA clean.

**Q: What would you check first when a remote fan-out is slow?**
> Throttle limit, filtering remotely instead of locally, session reuse instead of reconnecting, serialization volume (return fewer properties), and slow/unreachable hosts holding the batch (timeouts via session options).

**Q: What is your approach to secrets in PowerShell automation?**
> No secrets in code or command lines; prefer identities (managed identity, gMSA, OIDC); otherwise a vault through SecretManagement or the CI's store; PSCredential parameters; redact logs; rotate.
