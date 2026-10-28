# PowerShell track audit (2026-10-27)

Auditor: independent pass under `audit-brief.md`. The runtime was Windows PowerShell 5.1.26100 (`powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File cell.ps1`, UTF-8 with BOM, fresh temp folder), the way the verifier runs it. pwsh 7 is not installed and was not downloaded, so 7.x parity was reviewed against Microsoft Learn's "Differences between Windows PowerShell 5.1 and PowerShell 7.x", the 7.x cmdlet references and the support-lifecycle page, not executed. All 45 original lessons were read in full (prose, static fences, cells, exercises, interview checks), and every `run` cell was executed and its output compared with the prose.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 34 (31 + 3 added) | 34 | 0 | 0 | 100% |
| Senior | 15 (13 + 2 added) | 15 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 27 (25 + 2 added) | 27 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 31/31 C = 100% (fact errors found, fixed in round 1, see below) | 13/13 C = 100% | 20/20 = 100% | 25/25 = 100% | not trusted; re-run after fixes |
| 1, after checklist additions (before fill) | 34 items: 31 C / 1 P (A3, JSON number types covered, ISO-date to DateTime conversion on 7 absent) / 2 M (A1 debugging, A2 $ErrorView/Get-Error) = 91.2% | 15 items: 13 C / 2 P (A4 performance measurement: one interview sentence in 11/02; A5 lifecycle: 7.4 presented as current LTS with no end date) = 86.7% | 100% | 25/27 = 92.6% (A6, A7 missing) | |
| 2, after fill and re-grade | 34/34 = 100% | 15/15 = 100% | 20/20 = 100% | 27/27 = 100% | 45 lessons, 84 exercises, 84 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Two loop rounds. No item short of Covered after round 2.

## Per-item grades (final)

Paths are `content/powershell/<module>/<lesson>`.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Objects not text, formatting at the end | C | 01/01 "The one-sentence answer", "Commands emit objects" |
| 2 | 5.1 vs 7 | C | 01/01 table (lifecycle corrected), 09/02 encodings table, 09/03 JSON tables |
| 3 | Cmdlets, Verb-Noun, resolution order | C | 01/02 "Command types", "Verb-Noun" |
| 4 | Get-Help/Command/Member | C | 01/02 all sections, unrolling trap cell |
| 5 | Running scripts, execution policy, profiles | C | 01/03 |
| 6 | Streaming, unrolling, binding, streams | C | 02/01 |
| 7 | Where/Select/Sort | C | 02/02 (stability claim corrected) |
| 8 | Group/Measure/ForEach variants | C | 02/03 loop table and cells |
| 9 | Variables, types, conversion, $null | C | 03/01 |
| 10 | Strings, quoting, here-strings | C | 03/02 |
| 11 | -f, culture, objects to text | C | 03/03 culture section |
| 12 | Comparison, -like, -match | C | 04/01 |
| 13 | -contains/-in/-split/-join/-replace | C | 04/02 (incl. .Split 5.1/7 gotcha) |
| 14 | Logical/arith/special, splatting, 7 operators | C | 04/03 |
| 15 | Arrays, +=, List[T] | C | 05/01 |
| 16 | Hashtables, [ordered] | C | 05/02 |
| 17 | pscustomobject, Add-Member, Compare-Object | C | 05/03 |
| 18 | Loops, labels, ForEach-Object return trap | C | 06/01 |
| 19 | switch | C | 06/02 |
| 20 | Functions, output semantics | C | 07/01 |
| 21 | Advanced functions, validation, sets | C | 07/02 |
| 22 | begin/process/end/clean | C | 07/03 |
| 23 | ShouldProcess | C | 07/04 |
| 24 | Scopes, closures, StrictMode | C | 07/05 |
| 25 | Terminating vs non-terminating, ErrorRecord | C | 08/01 (`$?` cell fixed) |
| 26 | try/catch/finally/throw/trap, exit codes | C | 08/02 (skeleton bug fixed) |
| 27 | Providers, paths | C | 09/01 |
| 28 | Content and encodings | C | 09/02 |
| 29 | CSV and JSON | C | 09/03 |
| 30 | XML | C | 09/04 |
| 31 | Regex, Select-String | C | 09/05 |
| A1 | Debugging (breakpoints, -Action, call stack, Wait-Debugger, Debug-Runspace) | C | 08/03 "Breakpoints: three kinds", "Debugging code you cannot run interactively", run cells, bp-writes |
| A2 | $ErrorView ConciseView vs NormalView, Get-Error, assert on identity | C | 08/03 "Reading errors: 5.1 vs 7", err-identity |
| A3 | ConvertFrom-Json types and dates 5.1 vs 7, ConvertTo-Json escaping/dates | C | 09/03 new type table, -DateKind, corrected escaping bullet |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Modules | C | 10/01 |
| 2 | Gallery, PSResourceGet | C | 10/01 client table |
| 3 | Classes, enums | C | 10/02 |
| 4 | Remoting | C | 11/01 (PSSerializer and runspace cells) |
| 5 | Jobs, runspaces, -Parallel | C | 11/02 (UseNewRunspace version fixed) |
| 6 | REST | C | 11/03 (retry version fixed) |
| 7 | Registry/services/CIM | C | 11/04 |
| 8 | Pester 5 | C | 12/01 (Pester 6 GA and Cobertura version corrected) |
| 9 | PSScriptAnalyzer, AST | C | 12/02 |
| 10 | CI/CD | C | 12/03 (container image guidance corrected) |
| 11 | Credentials, SecretManagement | C | 13/01 |
| 12 | Injection, CLM, AMSI, logging | C | 13/02 |
| 13 | Performance idioms | C | 02/02, 05/01, 05/02, 06/02, 09/02, 08/03 |
| A4 | Measuring performance | C | 08/03 "Measuring performance" |
| A5 | 7.x lifecycle | C | 01/01 table and Q2, 14/01 Q2 |

### Top 20
All 20 graded C from 14/01 (answers with follow-ups) plus the lesson listed per question in `audit/topics/powershell.md`; each source lesson passage was read and survives the follow-ups.

### Hands-on
All 25 original tasks have checked exercises (ids listed in the checklist); A6 `bp-writes` and A7 `err-identity` added in 08/03.

## Fact and behaviour corrections

1. 01/01, 14/01: 7.4 described as a current LTS with no end date. Fixed per the Microsoft Learn lifecycle page: 7.6 LTS (18 Mar 2026, .NET 10, to Nov 2028) is current; 7.4 LTS and 7.5 Stable end support 10 Nov 2026.
2. 11/02: `-UseNewRunspace` said "7.4+"; it was introduced in 7.1 (when runspace reuse became the default).
3. 11/03: built-in retries said "7.1+"; `-MaximumRetryCount`/`-RetryIntervalSec` are 7.0. Added that they retry on 304 and 400-599 and honour Retry-After.
4. 12/01: "Pester 6 (in preview)"; Pester 6.0.0 went GA in July 2026 (6.0.1 current). Cobertura coverage output said "5.5+"; it arrived in 5.7.0.
5. 12/03: Tekton/Harness steps used `mcr.microsoft.com/powershell:lts-*` images; Microsoft now ships pwsh in the .NET SDK images and recommends building your own image. Snippets and interview answer updated.
6. 09/03: 5.1 escaping shown as a garbled `<`; corrected to `<`, `>`, `'`, `&`, plus 7's `-EscapeHandling`. Added the ConvertFrom-Json type table (Int32/Int64, Decimal/Double/BigInteger, ISO strings to DateTime on 7, `-DateKind` 7.5+) and that `-AsHashtable` returns an OrderedHashtable since 7.3.
7. 04/03: character ranges `'a'..'e'` said "PowerShell 7"; they arrived in 6.0.
8. 02/02: claimed Sort-Object is stable. Running the 05/03 cell on 5.1 reordered two tied objects (`cache,web01` for input order web01, cache), so the claim is false on 5.1; prose corrected (7 has `-Stable`; add a tie-breaker key).
9. 08/02 script skeleton: `Write-Error` inside `catch` with `$ErrorActionPreference = 'Stop'` throws, so `exit 1` never ran. Added `-ErrorAction Continue`.
10. 03/01: `$n = 7.6` comment called the result "banker's rounding"; 7.6 is not a midpoint. Comment corrected.

### Cell output vs prose (all run cells executed)
- 05/01: `,1 | ForEach-Object { $_.GetType().Name }` printed `Int32` while the comment said "a one-element array" (the pipeline unrolled it). Changed to `(,1).GetType().Name` (Object[]).
- 08/01: `"last command succeeded: $?"` printed `True` after a failing `Get-Item`, because the preceding string statement reset `$?`. Now captured immediately (`$ok = $?`), prints False.
- All other run cells matched their prose.

### 5.1 vs 7 risk review (cells judged risky, and outcome)
| Cell | Risk | Outcome |
|---|---|---|
| 09/03 `$svc \| ConvertTo-Json` | nested plain `@{}` (`probe`) with two keys: key order comes from string hash codes, which are randomized per process on .NET Core, so 7 could print `timeout` before `path` | fixed: nested `[ordered]` |
| 05/03 Get-Health sort | tie on `LatencyMs` plus non-stable sort | fixed: distinct values |
| 09/03 ConvertFrom-Json cells | Int32 vs Int64, dates to DateTime on 7 | safe: cells compare and do arithmetic, never print type names or date strings |
| 09/03 depth cell | 7.1+ warns on truncation | safe: `-WarningAction SilentlyContinue`, compressed output identical |
| 09/03, 05/03 CSV | 5.1 #TYPE header, quoting | safe: `-NoTypeInformation`, 7 still quotes all fields by default |
| 09/02 encodings, 11/01 remote-data | ANSI vs UTF-8 defaults | safe: ASCII-only content (identical bytes), exact-byte cells use .NET encodings |
| 03/03 `-f` with F1/F2/`0.0` | .NET Core 3.0+ exact formatting differs from .NET Framework for non-representable midpoints | safe: 2.25 is exact, 7.26/12.345/3.14159 are not near a midpoint after rounding |
| 12/02 AST variables `Sort-Object -Unique` | NLS (5.1) vs ICU (7) collation of `_` | safe: underscore sorts before letters in both |
| 12/02 mini analyzer `$findings \| Sort-Object` | NLS ignores apostrophes, ICU does not | safe: strings diverge at `%` vs `l`, same order either way |
| 14/02 P9 `-split '\|'` | empty-match splitting | same algorithm on both (7 empty strings at both ends) |
| 05/02 modify-while-enumerating | Hashtable versioning on .NET Core | Hashtable (not Dictionary) still bumps version on overwrite: InvalidOperationException on both |
| 07/02, 08/03 error-ID cells | error formatting (ConciseView) | safe: print FullyQualifiedErrorId / exception type only |
| 02/01 streams cell | InformationRecord capture with default preference | same on both |
| 07/04 WhatIf cells | host-written "What if:" text | same message format on both; Reset-Workspace prints a temp path (run cell, not compared) |

### Expected outputs checked by hand
log-names, type-names, unroll, top-two, calc-prop, dept-totals, word-freq, convert, ports (80+443+8080+22 = 8625), align (column widths counted), vtag, classify, connstr, mask, fizz, status-class, fmt-size, csv-report (Sales 87.5 rounds to even 88), json-patch, fix-age (cutoff 2024-02-23), fix-null, flags (1+4+16 = 21), account (100 - 30.5 = 69.5), emails, desired, msi, slug, bp-writes (3 writes), err-identity. All solutions and expects encode correct behaviour; none needed changing.

## Checklist additions
See "Auditor additions" in `audit/topics/powershell.md`: A1-A3 (core), A4-A5 (senior), A6-A7 (hands-on), all filled by the new lesson 08/03 "Debugging, error views and measuring performance" (2 exercises, 5 run cells, 5 interview Q&A) and edits to 09/03, 01/01, 14/01, 12/01.
