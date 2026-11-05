---
title: PSScriptAnalyzer and the AST
description: Linting with PSScriptAnalyzer (rules, severities, settings files, suppression, formatting), and how it works by walking the PowerShell abstract syntax tree, which you can do yourself.
minutes: 15
objectives:
  - Run PSScriptAnalyzer with a settings file in CI
  - Know the rules interviewers mention and how to suppress one properly
  - Parse PowerShell with the AST and write a custom check
---

## Explain it like I'm 10

PSScriptAnalyzer reads your scripts and warns about mistakes and bad habits before you run them. It works by turning code into a tree that describes its structure, which you can also explore yourself.

Think of a spelling and grammar checker for scripts. It does not run your story; it reads it and underlines problems like "you used an unapproved word" or "this variable is never used". To do that, it first breaks each sentence into parts: subject, verb, object.

Tiny example: Invoke-ScriptAnalyzer -Path .\deploy.ps1 might warn that Invoke-Expression is risky or that a variable was assigned but never used. A settings file can choose which rules to run, and a comment can quietly suppress one rule where it is fine.

The tree is called the abstract syntax tree, or AST.

Words to know:
- **Linter**: a tool that checks code for problems without running it.
- **PSScriptAnalyzer**: PowerShell's linter.
- **Rule / severity**: one check, and how serious its warning is.
- **Settings file**: a file choosing rules and options.
- **Suppression**: marking a warning as intentionally ignored.
- **AST (abstract syntax tree)**: a tree describing the structure of code.

## PSScriptAnalyzer

PSScriptAnalyzer (PSSA, module `PSScriptAnalyzer`, 1.2x) is the standard static analyzer for PowerShell, used by the VS Code extension for live squiggles.

```powershell
Install-PSResource PSScriptAnalyzer -Scope CurrentUser
Invoke-ScriptAnalyzer -Path ./src -Recurse                        # all default rules
Invoke-ScriptAnalyzer -Path ./src -Recurse -Severity Error, Warning
Invoke-ScriptAnalyzer -Path ./src -Recurse -Settings ./PSScriptAnalyzerSettings.psd1
Invoke-ScriptAnalyzer -Path ./build.ps1 -Fix                      # auto-fix what it can (aliases, etc.)
Invoke-Formatter -ScriptDefinition (Get-Content ./x.ps1 -Raw) -Settings CodeFormattingOTBS
Get-ScriptAnalyzerRule | Select-Object RuleName, Severity
```

Rules you should be able to name and justify:

| Rule | Why it matters |
|---|---|
| `PSAvoidUsingCmdletAliases` | `ls`, `%`, `?` are unreadable and may not exist on other platforms |
| `PSAvoidUsingWriteHost` | Write-Host output cannot be captured or redirected as data |
| `PSUseApprovedVerbs` | discoverability, Import-Module warnings |
| `PSUseShouldProcessForStateChangingFunctions` | `Remove-/Set-/Stop-` need `-WhatIf` |
| `PSAvoidUsingPlainTextForPassword`, `PSAvoidUsingConvertToSecureStringWithPlainText`, `PSUsePSCredentialType` | credential handling |
| `PSAvoidUsingInvokeExpression` | code injection |
| `PSPossibleIncorrectComparisonWithNull` | `$x -eq $null` with collections |
| `PSAvoidGlobalVars`, `PSUseDeclaredVarsMoreThanAssignments` | scope bugs, typos |
| `PSAvoidUsingPositionalParameters` | readability of shared code |
| `PSUseCompatibleSyntax`, `PSUseCompatibleCommands` | check code runs on 5.1 *and* 7 (configurable targets) |

A settings file checked into the repo:

```powershell
# PSScriptAnalyzerSettings.psd1
@{
    Severity     = @('Error', 'Warning')
    ExcludeRules = @('PSAvoidUsingWriteHost')          # build scripts print progress on purpose
    Rules        = @{
        PSUseCompatibleSyntax = @{ Enable = $true; TargetVersions = @('5.1', '7.4') }
        PSPlaceOpenBrace      = @{ Enable = $true; OnSameLine = $true }
    }
}
```

Suppress a single, justified finding in code rather than globally:

```powershell
function Show-Banner {
    [Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '', Justification = 'Interactive banner only')]
    param()
    Write-Host 'Deploy tool v2' -ForegroundColor Cyan
}
```

Fail CI on findings:

```powershell
$findings = Invoke-ScriptAnalyzer -Path ./src -Recurse -Settings ./PSScriptAnalyzerSettings.psd1
$findings | Format-Table RuleName, Severity, ScriptName, Line -AutoSize
if ($findings | Where-Object Severity -in 'Error', 'Warning') { throw "$($findings.Count) analyzer findings" }
```

## How it works: the AST

PowerShell parses every script into an **abstract syntax tree** (`System.Management.Automation.Language`). PSSA rules are functions that search that tree. You can parse code yourself, without running it:

```powershell run
$code = @'
function Get-Data { param($Path) ls $Path | % { $_.Name } }
function Fetch-Thing { Write-Host 'hi'; if ($x -eq $null) { 'none' } }
$cmd = 'Get-Date'; Invoke-Expression $cmd
'@
$tokens = $null; $errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($code, [ref]$tokens, [ref]$errors)
"parse errors: $($errors.Count)"
$functions = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true)
"functions: $(($functions.Name) -join ', ')"
$commands = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true)
"commands: $(($commands | ForEach-Object { $_.GetCommandName() }) -join ', ')"
"variables: $((($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.VariableExpressionAst] }, $true)).VariablePath.UserPath | Sort-Object -Unique) -join ', ')"
```

Now a mini analyzer with four real PSSA rules:

```powershell run
$code = @'
function Get-Data { param($Path) ls $Path | % { $_.Name } }
function Fetch-Thing { Write-Host 'hi'; if ($x -eq $null) { 'none' } }
'@
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($code, [ref]$t, [ref]$e)
$approved = (Get-Verb).Verb
$findings = [System.Collections.Generic.List[string]]::new()
foreach ($c in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true)) {
    $name = $c.GetCommandName()
    $alias = Get-Alias | Where-Object Name -eq $name
    if ($alias) { $findings.Add("line $($c.Extent.StartLineNumber) PSAvoidUsingCmdletAliases: '$name' -> $($alias.Definition)") }
    if ($name -eq 'Write-Host') { $findings.Add("line $($c.Extent.StartLineNumber) PSAvoidUsingWriteHost") }
}
foreach ($f in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true)) {
    $verb = $f.Name.Split('-')[0]
    if ($verb -notin $approved) { $findings.Add("line $($f.Extent.StartLineNumber) PSUseApprovedVerbs: $($f.Name)") }
}
foreach ($b in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.BinaryExpressionAst] }, $true)) {
    if ($b.Operator -eq 'Ieq' -and $b.Right.Extent.Text -eq '$null') { $findings.Add("line $($b.Extent.StartLineNumber) PSPossibleIncorrectComparisonWithNull: $($b.Extent.Text)") }
}
$findings | Sort-Object
```

`-eq` appears in the AST as `Ieq` (case-insensitive equals); `-ceq` is `Ceq`. The same API powers code generation, refactoring scripts, and security scanners that look for `Invoke-Expression` or download cradles.

## Exercise: find Invoke-Expression

Write a check that reports every `Invoke-Expression` (or its alias `iex`) call as `line N: <command text>`, sorted by line.

```powershell exercise id=find-iex
$code = @'
$a = 1
iex "Get-Date"
Get-ChildItem
Invoke-Expression -Command $userInput
'@
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($code, [ref]$t, [ref]$e)
# TODO: FindAll CommandAst where GetCommandName() is Invoke-Expression or iex
```

```text expect id=find-iex
line 2: iex "Get-Date"
line 4: Invoke-Expression -Command $userInput
```

```powershell solution id=find-iex
$code = @'
$a = 1
iex "Get-Date"
Get-ChildItem
Invoke-Expression -Command $userInput
'@
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($code, [ref]$t, [ref]$e)
$ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true) |
    Where-Object { $_.GetCommandName() -in 'Invoke-Expression', 'iex' } |
    Sort-Object { $_.Extent.StartLineNumber } |
    ForEach-Object { "line $($_.Extent.StartLineNumber): $($_.Extent.Text)" }
```

## Exercise: syntax check without running

Parse the two snippets and print `ok` or `syntax error (line N)` for each, using the `[ref]` errors array (report the line of the first error).

```powershell exercise id=syntax
$snippets = @('Get-Date | Select-Object Year', 'if ($x { "broken" ')
foreach ($s in $snippets) {
    # TODO
}
```

```text expect id=syntax
ok
syntax error (line 1)
```

```powershell solution id=syntax
$snippets = @('Get-Date | Select-Object Year', 'if ($x { "broken" ')
foreach ($s in $snippets) {
    $t = $null; $e = $null
    [void][System.Management.Automation.Language.Parser]::ParseInput($s, [ref]$t, [ref]$e)
    if ($e.Count -eq 0) { 'ok' } else { "syntax error (line $($e[0].Extent.StartLineNumber))" }
}
```

## Interview check

**Q: What is PSScriptAnalyzer and how do you use it in CI?**
> The official static analyzer for PowerShell. Run `Invoke-ScriptAnalyzer -Recurse -Settings repo-settings.psd1` in the pipeline and fail the build on Error/Warning findings; the same settings drive VS Code so developers see issues before pushing.

**Q: How do you suppress a rule correctly?**
> With `[Diagnostics.CodeAnalysis.SuppressMessageAttribute('RuleName', '', Justification = '...')]` on the function or script `param()`, scoped and justified, rather than disabling the rule repo-wide.

**Q: How does PSSA know `ls` is an alias without running code?**
> It parses the script into an AST, finds `CommandAst` nodes and compares names against alias tables. All rules are AST (and token) searches.

**Q: How can you check that a script runs on both 5.1 and 7?**
> Enable `PSUseCompatibleSyntax` and `PSUseCompatibleCommands` with target versions/platforms, and run the Pester suite on both `powershell.exe` and `pwsh` in CI.

**Q: What is the AST useful for beyond linting?**
> Syntax checks without execution, extracting function inventories for docs, automated refactors (rename parameters), security scanning for risky patterns, and building tooling like formatters.
