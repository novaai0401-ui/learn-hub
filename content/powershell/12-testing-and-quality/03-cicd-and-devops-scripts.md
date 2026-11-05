---
title: PowerShell in CI/CD and DevOps automation
description: Writing build and deploy scripts that behave in pipelines (exit codes, native commands, logging, secrets), running pwsh in GitHub Actions, Azure Pipelines, Tekton and Harness, and common automation scripts.
minutes: 17
objectives:
  - Write pipeline-safe scripts (fail fast, exit codes, non-interactive)
  - Call native tools correctly, including argument passing
  - Run PowerShell steps in common CI/CD systems
---

## Explain it like I'm 10

CI/CD systems automatically build, test and deploy code. PowerShell scripts that run there must follow a few rules: fail with the right exit code, handle outside programs carefully, log clearly, and never leak secrets.

Think of a relay race. Each runner (pipeline step) must clearly hand over the baton or clearly drop it. If a runner trips but still waves "all fine", the team keeps running towards a wrong finish. A script must say "I failed" with a non-zero exit code.

Tiny example: after running git, check $LASTEXITCODE; if it is not 0, write an error and exit 1. In GitHub Actions a step can use shell: pwsh. A small script can bump a version from 1.2.3 to 1.2.4 and group changelog lines by type.

Words to know:
- **CI/CD**: continuous integration and delivery, automatic build, test and deploy.
- **Pipeline (CI)**: a series of automated steps, different from the PowerShell pipeline.
- **Exit code**: the number a script returns; 0 means success.
- **Native command**: an outside program like git or dotnet.
- **Secret**: a password or token that must be hidden in logs.
- **GitHub Actions, Azure Pipelines, Tekton, Harness**: popular CI/CD systems.

## The pipeline-safe script contract

1. **Non-interactive**: no `Read-Host`, `Get-Credential` prompts or confirmation prompts; run with `-NoProfile -NonInteractive`.
2. **Fail fast**: `$ErrorActionPreference = 'Stop'`, `Set-StrictMode -Version Latest`.
3. **Native exit codes checked**: `$LASTEXITCODE` after every external tool (or `$PSNativeCommandUseErrorActionPreference = $true` on 7.4+).
4. **Exit code is the contract**: `exit 0` on success, non-zero on failure. A `-File` script with an unhandled terminating error exits 1; `-Command` scripts are subtler (they return the status of the last command).
5. **Parameters, not edits**: `param()` with validation and defaults from environment variables.
6. **Logs to stdout/stderr**, structured where possible; no `Write-Host` colour tricks that CI cannot render (or use the CI's own logging commands).
7. **Secrets from the platform**, never in the repo, never echoed.

```powershell
#Requires -Version 7.2
[CmdletBinding()]
param(
    [ValidateSet('dev', 'staging', 'prod')] [string] $Environment = $env:DEPLOY_ENV,
    [string] $ImageTag = $env:GITHUB_SHA,
    [switch] $DryRun
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true          # 7.4+: non-zero exit from kubectl/helm throws

Write-Host "::group::Deploying $ImageTag to $Environment"   # GitHub Actions log grouping
try {
    helm upgrade --install shop ./chart --namespace "shop-$Environment" --set "image.tag=$ImageTag" --wait --timeout 5m @(if ($DryRun) { '--dry-run' })
    kubectl rollout status deployment/shop -n "shop-$Environment" --timeout=120s
}
catch {
    Write-Host "::error::Deployment failed: $($_.Exception.Message)"
    kubectl get events -n "shop-$Environment" --sort-by=.lastTimestamp | Select-Object -Last 20
    exit 1
}
finally { Write-Host '::endgroup::' }
```

## Native commands: arguments and exit codes

PowerShell passes each argument to a native program as a separate argv element. Pitfalls:

* Arrays expand to multiple arguments: `$args = @('build', '-c', 'Release'); & dotnet @args`.
* Embedded quotes: before 7.3 PowerShell did not escape inner `"` for native programs, so `git commit -m 'say "hi"'` broke. 7.3+ fixes it (`$PSNativeCommandArgumentPassing = 'Standard'`, 'Windows' on Windows for compatibility with some legacy programs).
* `--%` (stop-parsing token) passes the rest of the line verbatim, for tools with odd syntax (`icacls`, `msiexec`).
* Native stderr: on 5.1, `2>&1` wraps stderr lines in `ErrorRecord`s and, with `$ErrorActionPreference = 'Stop'`, can **abort** your script just because git printed progress to stderr. 7.2+ no longer treats redirected native stderr as errors. Prefer checking `$LASTEXITCODE` and leaving stderr alone.

```powershell run
function Invoke-Native {
    param([Parameter(Mandatory)] [string] $FilePath, [string[]] $ArgumentList = @())
    $output = & $FilePath @ArgumentList
    $code = $LASTEXITCODE
    [pscustomobject]@{ ExitCode = $code; Output = ($output -join "`n") }
}
$ok = Invoke-Native cmd.exe '/c', 'echo built'
$bad = Invoke-Native cmd.exe '/c', 'exit 7'
"ok: code=$($ok.ExitCode) out=$($ok.Output.Trim())"
"bad: code=$($bad.ExitCode)"
if ($bad.ExitCode -ne 0) { 'a real script would: throw "step failed with exit code 7"' }
```

## Running pwsh in CI systems

```yaml
# GitHub Actions: shell: pwsh is available on all hosted runners (Windows, Ubuntu, macOS)
- name: Test
  shell: pwsh
  run: |
    Install-PSResource Pester -Version '[5.5,6.0)' -TrustRepository
    Invoke-Pester ./tests -CI
# shell: powershell = Windows PowerShell 5.1 (Windows runners only)
```

```yaml
# Azure Pipelines
- task: PowerShell@2
  inputs:
    pwsh: true
    filePath: build/deploy.ps1
    arguments: -Environment staging
    errorActionPreference: stop
    failOnStderr: false
```

```yaml
# Tekton Task step (Kubernetes / OpenShift Pipelines): run pwsh from a container image that has it.
# Microsoft now ships pwsh inside the .NET SDK images (mcr.microsoft.com/dotnet/sdk) and recommends
# building and maintaining your own image for production; the old mcr.microsoft.com/powershell tags are not current.
steps:
  - name: deploy
    image: registry.internal/ci/pwsh:7.6        # your own image, e.g. FROM mcr.microsoft.com/dotnet/sdk:10.0
    script: |
      #!/usr/bin/env pwsh
      $ErrorActionPreference = 'Stop'
      ./scripts/deploy.ps1 -Environment $(params.env)
```

```yaml
# Harness: a Run step with shell: Pwsh (or a ShellScript step on a Windows delegate with PowerShell)
- step:
    type: Run
    name: smoke-tests
    spec:
      shell: Pwsh
      image: registry.internal/ci/pwsh:7.6
      command: ./tests/smoke.ps1 -BaseUrl <+pipeline.variables.baseUrl>
```

Logging commands: GitHub Actions uses `::error::`, `::warning::`, `::group::`, `::add-mask::`, and files `$env:GITHUB_OUTPUT`/`$env:GITHUB_ENV` for passing values (`"version=1.2.3" >> $env:GITHUB_OUTPUT`); Azure Pipelines uses `##vso[task.setvariable variable=x;issecret=true]value` and `##vso[task.logissue type=error]msg`.

## Typical DevOps scripts

```powershell
# Bump a version and tag (git + semver)
$current = [version]((git describe --tags --abbrev=0) -replace '^v')
$next = [version]::new($current.Major, $current.Minor, $current.Build + 1)
git tag "v$next"; git push origin "v$next"

# Clean old artifacts, keep the newest 5
Get-ChildItem ./artifacts -Filter *.zip | Sort-Object LastWriteTime -Descending | Select-Object -Skip 5 | Remove-Item -WhatIf:$DryRun

# Wait for a health endpoint with timeout
$deadline = (Get-Date).AddMinutes(3)
do {
    try { if ((Invoke-WebRequest "$url/health" -TimeoutSec 5 -SkipHttpErrorCheck).StatusCode -eq 200) { break } } catch { }
    Start-Sleep -Seconds 5
} while ((Get-Date) -lt $deadline)
if ((Get-Date) -ge $deadline) { throw 'service never became healthy' }

# Render a config template from environment
$template = Get-Content ./appsettings.template.json -Raw
$ExecutionContext.InvokeCommand.ExpandString($template) | Set-Content ./appsettings.json   # careful: only with trusted templates
```

## Runnable: version bump and changelog grouping

```powershell run
$tags = 'v1.2.0', 'v1.10.1', 'v1.9.3', 'v0.9.0'
$latest = $tags | ForEach-Object { [version]($_ -replace '^v') } | Sort-Object -Descending | Select-Object -First 1
"latest: $latest"
$commits = 'feat: add cart', 'fix: null price', 'chore: deps', 'feat!: new auth', 'fix: typo'
$bump = if ($commits -match '^\w+!:') { 'major' } elseif ($commits -match '^feat:') { 'minor' } else { 'patch' }
$next = switch ($bump) {
    'major' { [version]::new($latest.Major + 1, 0, 0) }
    'minor' { [version]::new($latest.Major, $latest.Minor + 1, 0) }
    'patch' { [version]::new($latest.Major, $latest.Minor, $latest.Build + 1) }
}
"bump: $bump -> v$next"
$commits | Group-Object { ($_ -split ':')[0].TrimEnd('!') } | Sort-Object Name | ForEach-Object { "$($_.Name): $($_.Count)" }
```

Sorting `[version]` objects gives `1.10.1` as latest; sorting the tag strings would wrongly pick `v1.9.3`.

## Exercise: keep the newest N artifacts

Create the artifact files with the given write times, then print the names that a cleanup keeping the 2 newest would delete, oldest first. (Use `-WhatIf` style: just print names.)

```powershell exercise id=cleanup
$times = @{ 'b1.zip' = '2024-01-01'; 'b2.zip' = '2024-02-01'; 'b3.zip' = '2024-03-01'; 'b4.zip' = '2024-04-01'; 'notes.txt' = '2023-01-01' }
foreach ($n in $times.Keys) { $f = New-Item -ItemType File -Name $n; $f.LastWriteTime = [datetime]$times[$n] }
# TODO: *.zip, newest first, skip 2, print oldest first
```

```text expect id=cleanup
b1.zip
b2.zip
```

```powershell solution id=cleanup
$times = @{ 'b1.zip' = '2024-01-01'; 'b2.zip' = '2024-02-01'; 'b3.zip' = '2024-03-01'; 'b4.zip' = '2024-04-01'; 'notes.txt' = '2023-01-01' }
foreach ($n in $times.Keys) { $f = New-Item -ItemType File -Name $n; $f.LastWriteTime = [datetime]$times[$n] }
Get-ChildItem -Filter *.zip | Sort-Object LastWriteTime -Descending | Select-Object -Skip 2 |
    Sort-Object LastWriteTime | ForEach-Object Name
```

## Exercise: fail the step on a native error

Write `Invoke-Step` that runs a script block calling a native tool, and throws `step '<name>' failed with exit code N` when `$LASTEXITCODE` is non-zero. Run two steps; catch and print the error.

```powershell exercise id=step
function Invoke-Step([string] $Name, [scriptblock] $Action) {
    # TODO: run, check $LASTEXITCODE, print "step '<name>' ok" on success
}
try {
    Invoke-Step 'build' { cmd /c "exit 0" }
    Invoke-Step 'test' { cmd /c "exit 3" }
    'not reached'
} catch { $_.Exception.Message }
```

```text expect id=step
step 'build' ok
step 'test' failed with exit code 3
```

```powershell solution id=step
function Invoke-Step([string] $Name, [scriptblock] $Action) {
    & $Action
    if ($LASTEXITCODE -ne 0) { throw "step '$Name' failed with exit code $LASTEXITCODE" }
    "step '$Name' ok"
}
try {
    Invoke-Step 'build' { cmd /c "exit 0" }
    Invoke-Step 'test' { cmd /c "exit 3" }
    'not reached'
} catch { $_.Exception.Message }
```

## Interview check

**Q: Your PowerShell CI step shows red errors but the job is green. Why?**
> Non-terminating errors do not change the exit code, and native tool failures only set `$LASTEXITCODE`. Set `$ErrorActionPreference = 'Stop'`, check `$LASTEXITCODE` (or use `$PSNativeCommandUseErrorActionPreference` on 7.4+), and `exit 1` on failure.

**Q: Why did my 5.1 script fail when git wrote progress to stderr?**
> With `2>&1` (or some hosts capturing stderr) Windows PowerShell wraps native stderr lines as ErrorRecords; with `ErrorActionPreference = 'Stop'` the first one terminates the script. Do not redirect native stderr into the error stream on 5.1; rely on exit codes. PowerShell 7.2+ changed this.

**Q: How do you pass secrets to a PowerShell step?**
> From the CI secret store as environment variables (masked by the platform), read with `$env:NAME`, never echoed or written to files; or fetch at runtime from a vault (Azure Key Vault, HashiCorp Vault) with a federated identity. Mask derived values (`::add-mask::`).

**Q: `-File` vs `-Command` for CI?**
> `-File` binds script parameters and propagates `exit N` and unhandled errors as the process exit code reliably. `-Command` returns 1/0 based on the last command's success unless you call `exit` explicitly, which surprises people.

**Q: How do you run PowerShell in a Linux-based pipeline like Tekton?**
> Use an image that contains pwsh (the .NET SDK images include it; for production build and patch your own, pinned to 7.6 LTS) for the step, with a `#!/usr/bin/env pwsh` script or `pwsh -File`. Code must avoid Windows-only cmdlets, use `Join-Path` and case-correct file names, and write LF line endings where shell tools read the files.
