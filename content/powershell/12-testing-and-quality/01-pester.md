---
title: Testing with Pester 5
description: Pester 5 structure (Describe/Context/It, BeforeAll/BeforeEach), Should assertions, the discovery and run phases, mocking with Mock and Should -Invoke, TestDrive, data-driven tests, and CI output.
minutes: 18
objectives:
  - Write Pester 5 tests with correct setup placement
  - Mock commands and assert calls
  - Run Pester in CI with code coverage and NUnit/JUnit output
---

## Explain it like I'm 10

Pester is PowerShell's testing framework. You write small checks, like "this function should return 5", and Pester runs them and reports which pass and which fail. It can also fake commands so tests do not touch real systems.

Think of a toy factory quality check. Each toy goes through checks: "wheels turn", "lights work". If testing the lights would use real batteries, you plug in a pretend battery instead. That pretend battery is a mock.

Tiny example: Describe 'Add' { It 'adds 2 and 3' { Add 2 3 | Should -Be 5 } }. Running Invoke-Pester prints one passing test. Mock Remove-Item lets you test a cleanup function without deleting anything, then Should -Invoke Remove-Item -Times 1 checks it was called.

Pester 5 first discovers tests, then runs them, which changes where setup code must go.

Words to know:
- **Pester**: the standard PowerShell test framework.
- **Describe / Context / It**: group, sub-group, and single test.
- **Should**: an assertion that checks a value.
- **BeforeAll / BeforeEach**: setup code run once or before each test.
- **Mock**: a fake version of a command for testing.
- **TestDrive**: a temporary folder that tests can safely use.
- **Discovery / run phase**: Pester's two passes over a test file.

> Windows ships **Pester 3.4** inside Windows PowerShell 5.1, which has a different, incompatible syntax. Always `Install-PSResource Pester` (or `Install-Module Pester -Force -SkipPublisherCheck`) to get **Pester 5.x** and `Import-Module Pester -MinimumVersion 5.0`. Because the cell runner may have only the old in-box version, the runnable cells below use a ~40-line mini Pester written in PowerShell that implements the same `Describe`/`It`/`Should`/`Mock` ideas. The static fences are real Pester 5 code.

## Anatomy of a Pester 5 test file

```powershell
# Get-Greeting.Tests.ps1
BeforeAll {
    . $PSScriptRoot/Get-Greeting.ps1          # load code under test in BeforeAll, not at top level
}

Describe 'Get-Greeting' {
    Context 'with a name' {
        It 'greets the person' {
            Get-Greeting -Name Ada | Should -Be 'Hello, Ada!'
        }
        It 'trims whitespace' {
            Get-Greeting -Name '  Bo ' | Should -BeExactly 'Hello, Bo!'
        }
    }

    Context 'validation' {
        It 'rejects an empty name' {
            { Get-Greeting -Name '' } | Should -Throw -ErrorId 'ParameterArgumentValidationError*'
        }
    }

    It 'returns <Expected> for <Name>' -ForEach @(
        @{ Name = 'x'; Expected = 'Hello, x!' }
        @{ Name = 'y'; Expected = 'Hello, y!' }
    ) {
        Get-Greeting -Name $Name | Should -Be $Expected
    }
}
```

### Discovery vs run: the Pester 5 rule

Pester 5 runs a file **twice**: a **discovery** phase that only collects `Describe`/`It` blocks, then a **run** phase. Code placed directly inside `Describe` (outside `It`, `BeforeAll`, `BeforeEach`...) runs during discovery, and variables it sets are **not available** in `It`. That is the number one Pester 4 to 5 migration bug.

| Block | Runs |
|---|---|
| `BeforeAll` / `AfterAll` | once per containing block |
| `BeforeEach` / `AfterEach` | around each `It` in the block and children |
| `BeforeDiscovery` | during discovery: generate data for `-ForEach` |

### Assertions

`Should -Be` (case-insensitive equality), `-BeExactly`, `-BeGreaterThan`, `-BeLessOrEqual`, `-BeLike`, `-Match`, `-Contain` (collection contains), `-BeNullOrEmpty`, `-BeOfType`, `-HaveCount`, `-Exist` (path), `-FileContentMatch`, `-Throw`, `-Invoke`; negate with `-Not`. Pester 6.0 (GA July 2026, still supports Windows PowerShell 5.1) is largely backwards compatible with 5.x and adds standalone `Should-*` assertion commands; it removes the long-deprecated `Assert-MockCalled`/`Assert-VerifiableMock` in favour of `Should -Invoke`/`Should -InvokeVerifiable`. Pin the major version you test with (`-Version '[5.7,6.0)'` or `'[6.0,7.0)'`).

### Mocking

```powershell
Describe 'Restart-AppPool' {
    BeforeAll {
        . $PSScriptRoot/Restart-AppPool.ps1
        Mock Restart-WebAppPool { }                                 # replace the real command
        Mock Get-Date { [datetime]'2024-01-01' }
        Mock Write-Log { } -ParameterFilter { $Level -eq 'Error' }  # only when filter matches
    }
    It 'restarts each pool once' {
        Restart-AppPool -Name a, b
        Should -Invoke Restart-WebAppPool -Times 2 -Exactly
        Should -Invoke Restart-WebAppPool -Times 1 -ParameterFilter { $Name -eq 'a' }
    }
    It 'never logs errors on success' {
        Restart-AppPool -Name a
        Should -Invoke Write-Log -Times 0 -ParameterFilter { $Level -eq 'Error' }
    }
}
```

* Mocks are scoped to the block they are defined in.
* To mock a command called **inside a module**, use `Mock -ModuleName MyModule Get-Thing { }`, or test private functions with `InModuleScope MyModule { }`.
* You can only mock commands, not .NET methods: wrap `[IO.File]::Exists($p)` in a small function so it can be mocked.

### TestDrive and TestRegistry

`TestDrive:` (`$TestDrive`) is a temp folder per `Describe`/`Context`, deleted afterwards; `TestRegistry:` is the registry equivalent. Use them for file-system tests instead of real paths.

### Running in CI

```powershell
$cfg = New-PesterConfiguration
$cfg.Run.Path = './tests'
$cfg.Run.Exit = $true                         # non-zero exit code on failures
$cfg.Output.Verbosity = 'Detailed'
$cfg.TestResult.Enabled = $true
$cfg.TestResult.OutputFormat = 'JUnitXml'     # or NUnitXml / NUnit3
$cfg.TestResult.OutputPath = 'out/test-results.xml'
$cfg.CodeCoverage.Enabled = $true
$cfg.CodeCoverage.Path = './src'
$cfg.CodeCoverage.OutputFormat = 'JaCoCo'     # or CoverageGutters / Cobertura (5.7+)
$cfg.CodeCoverage.CoveragePercentTarget = 80
Invoke-Pester -Configuration $cfg
```

`Invoke-Pester -Path ./tests -Output Detailed -CI` is the short form (`-CI` enables exit code and NUnit results).

## A runnable mini Pester

This shows what Pester does: collect blocks, run them with setup, record pass/fail, and record calls to mocks so you can assert on them.

```powershell run
$script:results = [System.Collections.Generic.List[string]]::new()
$script:calls = @{}
function Describe([string] $Name, [scriptblock] $Body) { $script:suite = $Name; & $Body }
function It([string] $Name, [scriptblock] $Body) {
    try { & $Body; $script:results.Add("[+] $script:suite $Name") }
    catch { $script:results.Add("[-] $script:suite $Name : $($_.Exception.Message)") }
}
function Should-Be($Actual, $Expected) { if ($Actual -ne $Expected) { throw "Expected '$Expected' but got '$Actual'" } }
function Mock([string] $Command, [scriptblock] $With) {
    $script:calls[$Command] = 0
    $wrapper = [scriptblock]::Create("`$script:calls['$Command']++; & { $With } @args")
    Set-Item -Path "Function:\script:$Command" -Value $wrapper
}
function Should-Invoke([string] $Command, [int] $Times) {
    if ($script:calls[$Command] -ne $Times) { throw "Expected $Command to be called $Times times, was $($script:calls[$Command])" }
}

# --- code under test ---
function Get-Greeting([string] $Name) { "Hello, $($Name.Trim())!" }
function Send-Alert([string] $Msg) { throw 'would page someone for real' }
function Test-Disk([int[]] $FreePct) { foreach ($p in $FreePct) { if ($p -lt 10) { Send-Alert "disk at $p%" } } }

# --- tests ---
Describe 'Get-Greeting' {
    It 'greets' { Should-Be (Get-Greeting 'Ada') 'Hello, Ada!' }
    It 'trims' { Should-Be (Get-Greeting ' Bo ') 'Hello, Bo!' }
    It 'shows a failure' { Should-Be (Get-Greeting 'Cy') 'Hi, Cy!' }
}
Describe 'Test-Disk' {
    Mock Send-Alert { }
    It 'alerts once for one low disk' { Test-Disk 50, 5, 80; Should-Invoke Send-Alert 1 }
}
$script:results
"passed $(@($script:results | Where-Object { $_.StartsWith('[+]') }).Count) of $($script:results.Count)"
```

Real Pester differs in many details (discovery phase, scoping, rich assertions and reports), but the core idea of Mock is the same: replace a command with a stub for the scope of the test and count invocations.

## Exercise: write the assertions

Using the mini framework in the hidden setup (`Describe`, `It`, `Should-Be`, `Should-Throw`), test `ConvertTo-Celsius` with two cases: 212 gives 100, and -40 gives -40; and a third test that a non-number input throws. Print the results.

```powershell exercise id=pester-mini
function ConvertTo-Celsius([double] $F) { ($F - 32) * 5 / 9 }
Describe 'ConvertTo-Celsius' {
    # TODO: three It blocks
}
$script:results
```

```text expect id=pester-mini
[+] ConvertTo-Celsius boils at 100
[+] ConvertTo-Celsius -40 is the same in both
[+] ConvertTo-Celsius rejects text
```

```powershell solution id=pester-mini
function ConvertTo-Celsius([double] $F) { ($F - 32) * 5 / 9 }
Describe 'ConvertTo-Celsius' {
    It 'boils at 100' { Should-Be (ConvertTo-Celsius 212) 100 }
    It '-40 is the same in both' { Should-Be (ConvertTo-Celsius -40) -40 }
    It 'rejects text' { Should-Throw { ConvertTo-Celsius 'abc' } }
}
$script:results
```

## Interview check

**Q: What changed in Pester 5 that breaks Pester 4 tests?**
> The discovery/run split: code directly in `Describe` runs only at discovery, so setup must move into `BeforeAll`/`BeforeEach`, and data for `-ForEach`/`-TestCases` into `BeforeDiscovery`. Assertions use `Should -Be` (dash syntax), mocks are block-scoped, and `Assert-MockCalled` became `Should -Invoke`.

**Q: How do you mock a command used inside a module?**
> `Mock -ModuleName MyModule CommandName { ... }`, because the module resolves commands in its own scope. Use `InModuleScope` to call private functions directly.

**Q: How do you test code that calls .NET static methods?**
> Wrap the call in a small PowerShell function and mock that function; Pester can only mock commands.

**Q: How do you run Pester in CI?**
> `New-PesterConfiguration` with `Run.Exit = $true`, test results in NUnit/JUnit XML for the CI system to display, and code coverage (JaCoCo/Cobertura) with a target percentage. Install a pinned Pester 5 first, because Windows ships 3.4.

**Q: What is TestDrive?**
> A per-block temporary PSDrive (folder) that Pester creates and deletes automatically, for isolated file-system tests.

```powershell setup
$script:results = [System.Collections.Generic.List[string]]::new()
function Describe([string] $Name, [scriptblock] $Body) { $script:suite = $Name; & $Body }
function It([string] $Name, [scriptblock] $Body) {
    try { & $Body; $script:results.Add("[+] $script:suite $Name") }
    catch { $script:results.Add("[-] $script:suite $Name : $($_.Exception.Message)") }
}
function Should-Be($Actual, $Expected) { if ($Actual -ne $Expected) { throw "Expected '$Expected' but got '$Actual'" } }
function Should-Throw([scriptblock] $Code) {
    $threw = $false
    try { & $Code } catch { $threw = $true }
    if (-not $threw) { throw 'Expected an exception' }
}
```
