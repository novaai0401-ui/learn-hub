# PowerShell track: topic checklist (acceptance test)

Sources consulted:
- Microsoft Learn, PowerShell docs: about_Pipelines, about_Functions_Advanced, about_Functions_Advanced_Parameters, about_Functions_CmdletBindingAttribute, about_Try_Catch_Finally, about_Preference_Variables, about_Scopes, about_Execution_Policies, about_Profiles, about_Remote, about_Classes, about_Character_Encoding, about_Language_Modes, about_Logging_Windows, What's New in PowerShell 7.x, Differences between Windows PowerShell 5.1 and PowerShell 7 (https://learn.microsoft.com/powershell/)
- PowerShell Team blog, "Announcing PowerShell 7.6 (LTS) GA" (March 18, 2026, built on .NET 10) (https://devblogs.microsoft.com/powershell/)
- Pester 5 docs: discovery and run, mocking, configuration, code coverage (https://pester.dev/docs/)
- PSScriptAnalyzer rules reference (https://learn.microsoft.com/powershell/utility-modules/psscriptanalyzer/rules/readme)
- Microsoft.PowerShell.PSResourceGet and SecretManagement docs (https://learn.microsoft.com/powershell/gallery/ , https://learn.microsoft.com/powershell/utility-modules/secretmanagement/overview)
- Mathieu Buisson, "My favorite PowerShell interview questions" (https://mathieubuisson.github.io/powershell-interview-questions)
- Adaface, PowerShell interview questions (https://www.adaface.com/blog/powershell-interview-questions)
- Guru99, Top 40 PowerShell interview questions (2026) (https://www.guru99.com/powershell-interview-questions.html)
- Hipeople, Top 50 PowerShell interview questions (https://hipeople.io/interview-questions/powershell-interview-questions)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/powershell/<module>/<lesson>`.
Runtime note: cells run on pwsh 7 if installed, else Windows PowerShell 5.1; this machine verifies on 5.1.26100. All cells were written to give identical output on both; 7-only features are in static fences with 5.1 equivalents in runnable ones.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What PowerShell is: objects not text, .NET, formatting at the end | 01/01 | Covered |
| 2 | Windows PowerShell 5.1 vs PowerShell 7 (runtime, LTS, defaults, new syntax, compat layer) | 01/01, 09/02, 09/03 | Covered |
| 3 | Cmdlets, Verb-Noun, approved verbs, command types and resolution order | 01/02 | Covered |
| 4 | Get-Help, Get-Command, Get-Member | 01/02 | Covered |
| 5 | Running scripts, call vs dot-source, execution policy, profiles | 01/03 | Covered |
| 6 | Pipeline streaming, unrolling, ByValue/ByPropertyName binding, streams and redirection | 02/01 | Covered |
| 7 | Where-Object, Select-Object (calculated properties, ExpandProperty), Sort-Object | 02/02 | Covered |
| 8 | Group-Object, Measure-Object, ForEach-Object vs foreach vs .ForEach(), member enumeration | 02/03 | Covered |
| 9 | Variables, type constraints, casting, accelerators, left-operand conversion, $null rules, automatic variables | 03/01 | Covered |
| 10 | Strings: single vs double quotes, $(), here-strings, escapes, string methods | 03/02 | Covered |
| 11 | -f formatting, culture, objects to text | 03/03 | Covered |
| 12 | Comparison operators, -like, -match/$Matches, collection filtering | 04/01 | Covered |
| 13 | -contains/-in, -split, -join, -replace (captures, escaping) | 04/02 | Covered |
| 14 | Logical/arithmetic operators, (), $(), @(), splatting, 7-only operators | 04/03 | Covered |
| 15 | Arrays, += cost, List[T] | 05/01 | Covered |
| 16 | Hashtables, [ordered], lookups, enumeration | 05/02 | Covered |
| 17 | [pscustomobject], Add-Member, PSTypeName, Compare-Object | 05/03 | Covered |
| 18 | if/loops/break/continue/labels, ForEach-Object return trap | 06/01 | Covered |
| 19 | switch (-wildcard, -regex, -file, arrays, all-matches rule) | 06/02 | Covered |
| 20 | Functions, param blocks, switches, output semantics, return | 07/01 | Covered |
| 21 | Advanced functions: CmdletBinding, Parameter attributes, parameter sets, validation, $PSBoundParameters | 07/02 | Covered |
| 22 | Pipeline input, begin/process/end/clean, $input, filters | 07/03 | Covered |
| 23 | ShouldProcess, -WhatIf/-Confirm, ConfirmImpact | 07/04 | Covered |
| 24 | Scopes, script blocks, closures, StrictMode, $using | 07/05 | Covered |
| 25 | Terminating vs non-terminating, -ErrorAction, $ErrorActionPreference, $Error, ErrorRecord | 08/01 | Covered |
| 26 | try/catch/finally, throw, rethrow, Write-Error vs ThrowTerminatingError, trap, exit codes | 08/02 | Covered |
| 27 | Providers, paths, Test-Path/Join-Path/Split-Path, -LiteralPath | 09/01 | Covered |
| 28 | Get-Content/Set-Content/Out-File, encodings and BOMs | 09/02 | Covered |
| 29 | CSV and JSON | 09/03 | Covered |
| 30 | XML | 09/04 | Covered |
| 31 | Regex and Select-String | 09/05 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Modules: psm1/psd1, exports, PSModulePath, autoloading, module scope | 10/01 | Covered |
| 2 | PowerShell Gallery, PowerShellGet vs PSResourceGet, pinning and internal feeds (static) | 10/01 | Covered |
| 3 | Classes, inheritance, interfaces, enums/[Flags], classes-in-modules limits, custom validation attributes | 10/02 | Covered |
| 4 | Remoting: WinRM vs SSH, sessions, fan-out, deserialization, double hop, JEA (static + runspace model) | 11/01 | Covered |
| 5 | Jobs, thread jobs, runspace pools, ForEach-Object -Parallel, thread safety | 11/02 | Covered |
| 6 | REST: Invoke-RestMethod/WebRequest, bodies, errors, pagination, retries, 5.1 vs 7 (static + fake transport) | 11/03 | Covered |
| 7 | Registry, services, processes, CIM, scheduled tasks, event logs, idempotency (static + simulation) | 11/04 | Covered |
| 8 | Pester 5: structure, discovery/run, Mock/Should -Invoke, TestDrive, CI config (static + mini-Pester simulation) | 12/01 | Covered |
| 9 | PSScriptAnalyzer: rules, settings, suppression; the AST | 12/02 | Covered |
| 10 | CI/CD scripts: fail fast, native exit codes, argument passing, GitHub Actions, Azure Pipelines, Tekton, Harness | 12/03 | Covered |
| 11 | Credentials, SecureString caveats, DPAPI/Export-Clixml, SecretManagement, vaults, log redaction | 13/01 | Covered |
| 12 | Injection (Invoke-Expression), CLM/WDAC/AppLocker, AMSI, logging, signing, v2 downgrade | 13/02 | Covered |
| 13 | Performance: filter left, += vs List, .Where(), switch -File, ReadCount, hashtable joins | 02/02, 05/01, 05/02, 06/02, 09/02 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | What is PowerShell; how is it different from cmd/bash? | https://www.guru99.com/powershell-interview-questions.html | 01/01, 14/04 |
| 2 | Windows PowerShell vs PowerShell Core/7? | https://hipeople.io/interview-questions/powershell-interview-questions | 01/01, 14/01 |
| 3 | How does the pipeline pass objects and bind parameters? | https://mathieubuisson.github.io/powershell-interview-questions | 02/01 |
| 4 | What does Get-Member do? | https://www.guru99.com/powershell-interview-questions.html | 01/02 |
| 5 | What are execution policies? | https://www.adaface.com/blog/powershell-interview-questions | 01/03 |
| 6 | Terminating vs non-terminating errors; try/catch | https://www.adaface.com/blog/powershell-interview-questions | 08/01, 08/02 |
| 7 | How do you write an advanced function / CmdletBinding? | https://mathieubuisson.github.io/powershell-interview-questions | 07/02 |
| 8 | begin/process/end and pipeline input | https://mathieubuisson.github.io/powershell-interview-questions | 07/03 |
| 9 | How do you implement -WhatIf? | https://learn.microsoft.com/powershell/scripting/learn/deep-dives/everything-about-shouldprocess | 07/04 |
| 10 | Variable scopes | https://www.guru99.com/powershell-interview-questions.html | 07/05 |
| 11 | Single vs double quotes, here-strings | https://www.guru99.com/powershell-interview-questions.html | 03/02 |
| 12 | Comparison operators (-eq, -like, -match, -contains) | https://www.adaface.com/blog/powershell-interview-questions | 04/01, 04/02 |
| 13 | Arrays vs ArrayList vs List; hashtables | https://hipeople.io/interview-questions/powershell-interview-questions | 05/01, 05/02 |
| 14 | Working with CSV/JSON/XML | https://www.adaface.com/blog/powershell-interview-questions | 09/03, 09/04 |
| 15 | PowerShell remoting and Invoke-Command | https://www.guru99.com/powershell-interview-questions.html | 11/01 |
| 16 | Background jobs and parallelism | https://hipeople.io/interview-questions/powershell-interview-questions | 11/02 |
| 17 | Modules: creating and importing | https://www.adaface.com/blog/powershell-interview-questions | 10/01 |
| 18 | Handling credentials securely | https://hipeople.io/interview-questions/powershell-interview-questions | 13/01 |
| 19 | Testing scripts (Pester) and maintainability | https://www.adaface.com/blog/powershell-interview-questions | 12/01, 12/02 |
| 20 | Error logging/notification in automated scripts; CI usage | https://www.adaface.com/blog/powershell-interview-questions | 08/02, 12/03 |

All 20 are answered in depth in 14/01, with follow-ups.

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | List files by property, not text | 01/01 (exercise log-names) |
| 2 | Bind pipeline input by property name | 02/01 (bypropname), 07/03 (summarise) |
| 3 | Filter/sort/group a dataset; word frequency | 02/02, 02/03 (dept-totals, word-freq) |
| 4 | Parse a connection string; mask secrets with -replace | 04/02 (connstr, mask), 13/01 (redact) |
| 5 | Build collections efficiently (List[T]) | 05/01 (evens) |
| 6 | Count with a hashtable; merge config with defaults | 05/02 (count-status, merge) |
| 7 | Parse an INI file with switch -Regex -File | 06/02 (ini) |
| 8 | Advanced function with validation and parameter sets | 07/02 (validated, psets) |
| 9 | Function supporting both pipeline and array input | 07/03 (slug) |
| 10 | Implement -WhatIf | 07/04 (whatif) |
| 11 | Partial-failure handling with -ErrorVariable; cleanup with finally | 08/01 (partial), 08/02 (finally) |
| 12 | Edit a file in place; write exact bytes/encodings | 09/02 (inplace, lf) |
| 13 | CSV report; patch JSON config | 09/03 (csv-report, json-patch) |
| 14 | Bump a namespaced csproj version | 09/04 (bump) |
| 15 | Parse logs into objects with regex | 09/05 (slowest) |
| 16 | Build and import a module | 10/01 (mathkit) |
| 17 | Write a class and a flags enum | 10/02 (account, flags) |
| 18 | Parallel work with a runspace pool; background job | 11/02 (pool, job) |
| 19 | REST pagination and request body | 11/03 (pages, body) |
| 20 | Desired-state service reconciliation | 11/04 (desired) |
| 21 | Pester-style tests; AST lint rule | 12/01 (pester-mini), 12/02 (find-iex) |
| 22 | CI step failing on native exit codes; artifact retention | 12/03 (step, cleanup) |
| 23 | Remove an Invoke-Expression injection | 13/02 (noiex) |
| 24 | Fix-this-script round | 14/03 (fix-age, fix-leak, fix-null) |
| 25 | Translate a bash pipeline | 14/04 (translate, sete) |

## Counts
Author: Core 31/31, Senior 13/13, Top-20 20/20, Hands-on 25/25. After the audit (with additions below): Core 34/34, Senior 15/15, Top-20 20/20, Hands-on 27/27.

## Auditor additions

Added by the independent audit (2026-10-27) after checking the list against Microsoft Learn (Differences between Windows PowerShell 5.1 and PowerShell 7.x; PowerShell Support Lifecycle; ConvertFrom-Json / ConvertTo-Json / ForEach-Object / Invoke-RestMethod / Set-PSBreakpoint references), the Pester release history on the PowerShell Gallery (5.7.x, 6.0.0 GA July 2026), Guru99's 2026 PowerShell interview list and an assessment question bank asking about "logging and debugging in a complex script".

| # | Area | Item | Lesson | Status |
|---|---|---|---|---|
| A1 | Core 32 | Debugging: line/command/variable breakpoints, -Action tracepoints, call stack, Wait-Debugger / Enter-PSHostProcess / Debug-Runspace, Set-PSDebug | 08/03 | Covered |
| A2 | Core 33 | Error display 5.1 vs 7 ($ErrorView NormalView vs ConciseView, Get-Error) and asserting on error identity instead of text | 08/03 | Covered |
| A3 | Core 34 | ConvertFrom-Json type differences 5.1 vs 7 (Int32/Int64, Decimal/Double/BigInteger, ISO date strings become DateTime on 7, -DateKind 7.5+) and ConvertTo-Json escaping/date format | 09/03 | Covered |
| A4 | Senior 14 | Measuring performance (Measure-Command, Stopwatch, warm-up, version-dependent results such as 7.5's faster array +=) | 08/03 | Covered |
| A5 | Senior 15 | PowerShell 7 support lifecycle: 7.6 LTS current (.NET 10), 7.4 LTS and 7.5 Stable end support 10 Nov 2026; Pester 6 GA | 01/01, 14/01, 12/01 | Covered |
| A6 | Hands-on 26 | Trace variable writes with a breakpoint action | 08/03 (bp-writes) | Covered |
| A7 | Hands-on 27 | Assert on FullyQualifiedErrorId / exception type so output is identical on 5.1 and 7 | 08/03 (err-identity) | Covered |
