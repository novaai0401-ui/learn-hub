---
title: Bash vs PowerShell, and design scenarios
description: A side-by-side translation table, when to pick which shell, and two design questions about building automation tooling at team scale.
minutes: 20
objectives:
  - Translate common bash idioms to PowerShell and back
  - Argue when PowerShell or bash is the better tool
  - Design a maintainable PowerShell automation codebase
---

## Explain it like I'm 10

Many teams use both bash and PowerShell. This lesson compares how each one thinks, translates common tasks between them, explains when to choose which, and walks through two design questions about team-scale automation.

Think of two languages for giving directions. Bash gives directions as written notes you have to read and cut up. PowerShell hands over a map with labelled places. Both get you there; which is easier depends on where you are going and who is coming with you.

Tiny example: "top 3 biggest files". In bash you list, sort by a column and take the head. In PowerShell: Get-ChildItem | Sort-Object Length -Descending | Select-Object -First 3. Same task, text versus objects.

The design questions cover building a shared module for a team and deploying a website to 20 servers without downtime.

Words to know:
- **Mental model**: the basic idea of how a tool thinks.
- **Text pipeline vs object pipeline**: passing lines of text versus passing objects.
- **Translation table**: matching commands across the two shells.
- **Zero-downtime deploy**: updating servers without users seeing an outage.
- **IIS**: Microsoft's web server.

## Mental model

| | bash | PowerShell |
|---|---|---|
| Pipeline carries | bytes / lines of text | .NET objects |
| Commands | separate programs (`grep`, `awk`) with their own flags | cmdlets with a uniform parameter model |
| Variables | strings (arrays as an add-on) | typed .NET values |
| Errors | exit codes, `set -euo pipefail` | error records, terminating vs non-terminating, `try/catch` |
| Quoting | word splitting and globbing on unquoted variables | no word splitting of variables |
| Data formats | `jq`, `yq`, `csvkit` | built in: `ConvertFrom-Json`, `Import-Csv`, `[xml]` |
| Startup | very fast | slower (hundreds of ms) |
| Platform | everywhere, default on Linux | Windows built-in, installable on Linux/macOS |

## Translation table

| Task | bash | PowerShell |
|---|---|---|
| list files | `ls -la` | `Get-ChildItem -Force` |
| recursive find | `find . -name '*.log' -mtime +7` | `Get-ChildItem -Recurse -Filter *.log \| Where-Object LastWriteTime -lt (Get-Date).AddDays(-7)` |
| grep | `grep -rn ERROR .` | `Select-String -Path (Get-ChildItem -Recurse -File) -Pattern ERROR` |
| count lines | `wc -l f` | `(Get-Content f).Count` or `Get-Content f \| Measure-Object -Line` |
| head/tail | `head -5 f`, `tail -f f` | `Get-Content f -TotalCount 5`, `Get-Content f -Tail 10 -Wait` |
| column 2 | `awk '{print $2}'` | `($_ -split '\s+')[1]` or work with object properties |
| sort/uniq -c | `sort \| uniq -c \| sort -rn` | `Group-Object \| Sort-Object Count -Descending` |
| sed replace | `sed -i 's/a/b/g' f` | `(Get-Content f) -replace 'a','b' \| Set-Content f` |
| JSON field | `jq -r .name` | `(Get-Content x.json -Raw \| ConvertFrom-Json).name` |
| env var | `export X=1; echo $X` | `$env:X = '1'; $env:X` |
| exit code | `$?` | `$LASTEXITCODE` (native), `$?` (bool) |
| fail fast | `set -euo pipefail` | `$ErrorActionPreference = 'Stop'; Set-StrictMode -Version Latest` (+ `$PSNativeCommandUseErrorActionPreference`) |
| and/or chain | `make && make test \|\| echo fail` | same in 7; in 5.1 `if ($LASTEXITCODE -eq 0) {...}` |
| here-doc | `cat <<'EOF'` | `@' ... '@` |
| functions | `f() { echo "$1"; }` | `function f($a) { $a }` |
| background | `cmd &`, `wait` | `Start-Job`/`Start-ThreadJob`, `Wait-Job` |
| HTTP | `curl -s url \| jq` | `Invoke-RestMethod url` |

## Runnable comparison: the same task both ways

Task: from an access log, count requests per status code, highest first. In bash: `awk '{print $3}' access.log | sort | uniq -c | sort -rn`. In PowerShell, parse once into objects:

```powershell run
@'
GET /a 200
GET /b 404
POST /c 200
GET /d 500
GET /e 200
GET /f 404
'@ | Set-Content access.log
Get-Content access.log | ForEach-Object {
    $verb, $path, $code = $_ -split ' '
    [pscustomobject]@{ Verb = $verb; Path = $path; Code = [int]$code }
} | Group-Object Code | Sort-Object @{ e = 'Count'; Descending = $true }, @{ e = 'Name'; Descending = $false } |
    ForEach-Object { '{0,3} {1}' -f $_.Count, $_.Name }
```

```bash
# The bash equivalent (shown for comparison)
awk '{print $3}' access.log | sort | uniq -c | sort -rn
```

## When to pick which

* **PowerShell**: Windows administration (AD, Exchange, Intune, registry, services), Azure/M365 (`Az`, `Microsoft.Graph`), anything handling structured data (JSON/CSV/XML/REST), larger tools that need functions, modules, tests, parameter validation and `-WhatIf`.
* **bash**: Linux containers and minimal images (no pwsh installed), glue around Unix tools, init/entrypoint scripts, tiny CI steps where startup time matters, where the team only knows bash.
* In mixed teams: pick one per repository, write cross-platform PowerShell 7 if you need Windows and Linux from the same code, and avoid calling one shell from the other inside the same step.

## Design question 1: a team automation module

*"Your team has 60 loose `.ps1` scripts on a file share. Design what replaces them."*

A strong answer covers:

1. **Packaging**: one or a few script modules in git (`Public/`, `Private/`, `Classes/`, a `.psd1` with explicit `FunctionsToExport`, semantic version), built into an artifact by CI and published to an internal feed (Azure Artifacts/Artifactory) consumed with `Install-PSResource`.
2. **Function standards**: Verb-Noun approved verbs, `[CmdletBinding()]`, validated parameters, pipeline support, `SupportsShouldProcess` for changes, objects as output, comment-based help (`platyPS` to generate docs), consistent error handling.
3. **Quality gates**: PSScriptAnalyzer with a repo settings file, Pester 5 unit tests with mocks, integration tests against a lab, coverage target, running on both 5.1 and 7 if both are supported.
4. **Configuration and secrets**: no hard-coded environments; config in `.psd1` data files loaded with `Import-PowerShellDataFile`, secrets via SecretManagement/Key Vault, identities over passwords.
5. **Execution**: scheduled work via the orchestration platform (Azure Automation, a CI scheduler, Jenkins, Tekton CronJob) instead of a person's desktop; JEA endpoints for operators who need a subset of commands; logging/transcripts centralised.
6. **Change management**: PR reviews, a changelog, deprecation via `[Obsolete()]`-style warnings and aliases for renamed commands.

## Design question 2: zero-downtime IIS deploy across 20 servers

*"Design a PowerShell-based deploy to 20 web servers behind a load balancer without downtime."*

* Rolling batches (e.g. 25%): for each batch, drain from the load balancer (API call), wait for connections to drop, deploy, warm up, health check, re-enable; stop the rollout when a batch fails.
* Remoting with `Invoke-Command -Session` per batch, artifact copied with `Copy-Item -ToSession` and verified by hash, deployed into a new versioned folder, and switched atomically (IIS physical path change or symlink), keeping the previous version for instant rollback.
* Idempotent steps and `-WhatIf` support for a dry run; structured result objects per server; non-zero exit for the pipeline on failure.
* Credentials from the CI secret store or a gMSA; JEA endpoint exposing only the deploy commands.

```powershell run
# Rolling-batch planner with a stop-on-failure rule (simulated health results)
$servers = 1..8 | ForEach-Object { 'web{0:D2}' -f $_ }
$unhealthy = @('web06')
$batchSize = 3
$done = [System.Collections.Generic.List[string]]::new()
for ($i = 0; $i -lt $servers.Count; $i += $batchSize) {
    $batch = $servers[$i..([math]::Min($i + $batchSize, $servers.Count) - 1)]
    $bad = @($batch | Where-Object { $_ -in $unhealthy })
    if ($bad.Count) { "batch $($batch -join ',') FAILED on $($bad -join ','): stopping, rolling back batch"; break }
    $done.AddRange([string[]]$batch)
    "batch $($batch -join ',') ok"
}
"deployed: $($done.Count) of $($servers.Count)"
```

## Exercise: translate a bash pipeline

Translate `cut -d, -f2 users.csv | tail -n +2 | sort | uniq -c | sort -rn | head -2` to PowerShell using `Import-Csv` (the column is `team`). Print `count team` for the top two teams (ties broken by name).

```powershell exercise id=translate
@'
name,team
ana,core
bo,web
cy,core
dee,data
eli,web
fay,core
'@ | Set-Content users.csv
# TODO
```

```text expect id=translate
3 core
2 web
```

```powershell solution id=translate
@'
name,team
ana,core
bo,web
cy,core
dee,data
eli,web
fay,core
'@ | Set-Content users.csv
Import-Csv users.csv | Group-Object team |
    Sort-Object @{ e = 'Count'; Descending = $true }, @{ e = 'Name'; Descending = $false } |
    Select-Object -First 2 | ForEach-Object { "$($_.Count) $($_.Name)" }
```

## Exercise: set -e equivalent

Write the PowerShell equivalent of a bash script with `set -e` that runs two native steps: the first succeeds, the second fails with exit code 4, and a third line must never run. Print `step1 ok`, then the caught message `step2 failed: 4`.

```powershell exercise id=sete
$ErrorActionPreference = 'Stop'
function Step([string] $Name, [int] $Code) {
    cmd /c "exit $Code"
    # TODO: throw "$Name failed: $LASTEXITCODE" when non-zero, else output "$Name ok"
}
try {
    Step step1 0
    Step step2 4
    'step3 should not run'
} catch { $_.Exception.Message }
```

```text expect id=sete
step1 ok
step2 failed: 4
```

```powershell solution id=sete
$ErrorActionPreference = 'Stop'
function Step([string] $Name, [int] $Code) {
    cmd /c "exit $Code"
    if ($LASTEXITCODE -ne 0) { throw "$Name failed: $LASTEXITCODE" }
    "$Name ok"
}
try {
    Step step1 0
    Step step2 4
    'step3 should not run'
} catch { $_.Exception.Message }
```

## Interview check

**Q: What is the fundamental difference between bash and PowerShell pipelines?**
> bash pipes text between independent processes; PowerShell passes .NET objects between cmdlets in one process. That removes parsing but adds startup cost and requires knowing object types.

**Q: What is the PowerShell equivalent of `set -euo pipefail`?**
> `$ErrorActionPreference = 'Stop'` (errors), `Set-StrictMode -Version Latest` (unset variables), and for native commands `$PSNativeCommandUseErrorActionPreference = $true` on 7.4+ or explicit `$LASTEXITCODE` checks.

**Q: When would you still choose bash on a Windows-heavy team?**
> For Linux container entrypoints and minimal images without pwsh, tiny glue steps where pwsh startup dominates, or when the tooling ecosystem (Unix tools) is the point.

**Q: Does PowerShell do word splitting on variables like bash?**
> No. `$path` with spaces is passed as one argument to commands; arrays expand to multiple arguments. You rarely need bash-style defensive quoting, but you do need to understand array splatting to native commands.

**Q: How do you structure a large PowerShell codebase?**
> Modules with explicit exports and versioned manifests, Public/Private folders, standards for advanced functions, PSSA and Pester in CI, published to an internal feed, configuration as data files, secrets from vaults, run from an orchestrator rather than desktops.
