---
title: Modules, manifests and the PowerShell Gallery
description: Script modules (.psm1), manifests (.psd1), exporting, PSModulePath and autoloading, module scope, versioning, and publishing and installing from the PowerShell Gallery.
minutes: 16
objectives:
  - Build a script module with a manifest
  - Explain PSModulePath, autoloading and module scope
  - Install, pin and publish modules with PowerShellGet / PSResourceGet
---

## Explain it like I'm 10

A module is a package of PowerShell functions you can share and load by name. A manifest file describes the module, and PowerShell can find and load modules automatically when you use one of their commands.

Think of a toolbox with a label on the lid. The label (manifest) says the name, version, author and which tools are for public use. When you ask for a hammer, PowerShell knows which toolbox in the cupboard holds it and opens that box for you.

Tiny example: put function Get-Hello { 'hi' } in Hello.psm1, add Export-ModuleMember Get-Hello, save it in a folder named Hello on the module path, and simply typing Get-Hello loads it. Install-Module downloads shared modules from the PowerShell Gallery.

Words to know:
- **Module**: a package of commands loaded by name.
- **.psm1**: a script module file.
- **.psd1 (manifest)**: a file describing a module's version and exports.
- **Export**: making a function visible outside the module.
- **PSModulePath**: the list of folders searched for modules.
- **Autoloading**: loading a module automatically when its command is used.
- **PowerShell Gallery**: the public online library of modules.

## Module types

| Type | File | Contents |
|---|---|---|
| Script module | `.psm1` | PowerShell functions, variables, aliases |
| Binary module | `.dll` | Compiled C# cmdlets |
| Manifest | `.psd1` | A data file describing the module: version, dependencies, exports, metadata |
| Dynamic module | in memory | `New-Module -ScriptBlock { }` |

A real module is a folder named after the module containing `Name.psd1` and `Name.psm1` (and often `Public/`, `Private/` folders of `.ps1` files that the `.psm1` dot-sources).

```text
MyTools/
  MyTools.psd1
  MyTools.psm1
  Public/Get-Greeting.ps1
  Private/Format-Name.ps1
  en-US/about_MyTools.help.txt
```

## Build one

```powershell run
New-Item -ItemType Directory -Name MyTools | Out-Null
@'
$script:callCount = 0                       # module-scoped state

function Format-Name([string] $n) { $n.Trim().ToUpper() }   # private helper

function Get-Greeting {
    [CmdletBinding()]
    param([Parameter(Mandatory)] [string] $Name)
    $script:callCount++
    "Hello, $(Format-Name $Name)! (call $script:callCount)"
}

Export-ModuleMember -Function Get-Greeting
'@ | Set-Content -Path MyTools\MyTools.psm1

New-ModuleManifest -Path MyTools\MyTools.psd1 -RootModule MyTools.psm1 -ModuleVersion 1.2.0 `
    -FunctionsToExport Get-Greeting -CmdletsToExport @() -VariablesToExport @() -AliasesToExport @() `
    -Author 'Learner' -Description 'Demo module'

$m = Import-Module .\MyTools\MyTools.psd1 -PassThru
"$($m.Name) $($m.Version)"
(Get-Command -Module MyTools).Name -join ','
Get-Greeting -Name ' ada '
Get-Greeting -Name bo
[bool](Get-Command Format-Name -ErrorAction SilentlyContinue)
$null -eq $callCount                        # module state is not visible outside
(Test-ModuleManifest .\MyTools\MyTools.psd1).ExportedFunctions.Keys -join ','
Remove-Module MyTools
```

### Exports

* Without a manifest, everything in the `.psm1` is exported unless `Export-ModuleMember` restricts it.
* With a manifest, `FunctionsToExport` filters what the `.psm1` exports. **List names explicitly**; never `'*'`. Explicit lists let autoloading discover commands without importing the module, which is much faster.
* `RequiredModules`, `PowerShellVersion`, `CompatiblePSEditions`, `NestedModules`, `ScriptsToProcess`, `FormatsToProcess`, `TypesToProcess`, `PrivateData.PSData` (tags, project URI, release notes, prerelease) are the other important keys.

## PSModulePath and autoloading

`$env:PSModulePath` is a list of folders searched for modules. Typical entries:

| | Windows PowerShell 5.1 | PowerShell 7 |
|---|---|---|
| Current user | `Documents\WindowsPowerShell\Modules` | `Documents\PowerShell\Modules` |
| All users | `C:\Program Files\WindowsPowerShell\Modules` | `C:\Program Files\PowerShell\Modules` |
| Built-in | `C:\Windows\System32\WindowsPowerShell\v1.0\Modules` | `$PSHOME\Modules` (and the 5.1 paths, for compatibility) |

Since PowerShell 3, calling a command from a module in PSModulePath **autoloads** it. `$PSModuleAutoLoadingPreference` controls this. `Import-Module -Force` reloads (needed after editing a `.psm1`), but **classes** defined in a module cannot be reloaded in the same session; start a new one.

```powershell
$env:PSModulePath -split [IO.Path]::PathSeparator
Get-Module -ListAvailable Pester | Select-Object Name, Version, Path
Import-Module Pester -MinimumVersion 5.5 -MaximumVersion 5.99
#Requires -Modules @{ ModuleName = 'Az.Accounts'; ModuleVersion = '3.0.0' }
```

## The PowerShell Gallery

The Gallery (powershellgallery.com) is the public NuGet-based repository. Two client generations:

| | PowerShellGet 2.x (classic) | Microsoft.PowerShell.PSResourceGet (1.x, ships with 7.4+) |
|---|---|---|
| Install | `Install-Module Pester -Scope CurrentUser` | `Install-PSResource Pester -Scope CurrentUser` |
| Find | `Find-Module` | `Find-PSResource` |
| Update | `Update-Module` | `Update-PSResource` |
| Save offline | `Save-Module -Path` | `Save-PSResource -Path` |
| Publish | `Publish-Module -Path ./MyTools -NuGetApiKey $key` | `Publish-PSResource -Path ./MyTools -ApiKey $key` |
| Version ranges | `-RequiredVersion`, `-MinimumVersion` | NuGet ranges `-Version '[5.5,6.0)'` |

```powershell
Set-PSResourceRepository -Name PSGallery -Trusted       # avoid the untrusted-repo prompt in CI
Install-PSResource -Name Pester -Version '[5.5.0, 6.0.0)' -Scope CurrentUser -TrustRepository
Register-PSResourceRepository -Name Internal -Uri https://pkgs.dev.azure.com/org/_packaging/ps/nuget/v3/index.json
Save-PSResource -Name PSScriptAnalyzer -Path ./vendor -IncludeXml   # vendor modules for air-gapped agents
```

Production practice: pin versions in CI (a `RequiredModules` list or a `requirements.psd1` read by your bootstrap script), mirror the Gallery in an internal feed (Azure Artifacts, Artifactory, Nexus), and review modules before trusting them; Gallery packages are third-party code that runs with your privileges.

## Exercise: build and import a module

Create module `MathKit` with `Add-Numbers` (exported) and `Get-Secret` (private). Import it and print the exported command names, then `Add-Numbers 2 3`, then whether `Get-Secret` is callable.

```powershell exercise id=mathkit
New-Item -ItemType Directory -Name MathKit | Out-Null
@'
function Add-Numbers($a, $b) { $a + $b }
function Get-Secret { 'hidden' }
# TODO: export only Add-Numbers
'@ | Set-Content MathKit\MathKit.psm1
Import-Module .\MathKit\MathKit.psm1
(Get-Command -Module MathKit).Name -join ','
Add-Numbers 2 3
[bool](Get-Command Get-Secret -ErrorAction SilentlyContinue)
```

```text expect id=mathkit
Add-Numbers
5
False
```

```powershell solution id=mathkit
New-Item -ItemType Directory -Name MathKit | Out-Null
@'
function Add-Numbers($a, $b) { $a + $b }
function Get-Secret { 'hidden' }
Export-ModuleMember -Function Add-Numbers
'@ | Set-Content MathKit\MathKit.psm1
Import-Module .\MathKit\MathKit.psm1
(Get-Command -Module MathKit).Name -join ','
Add-Numbers 2 3
[bool](Get-Command Get-Secret -ErrorAction SilentlyContinue)
```

## Interview check

**Q: psm1 vs psd1?**
> `.psm1` is the script module code. `.psd1` is the manifest: metadata (version, author, GUID), dependencies, supported editions, and explicit export lists. Publishing to the Gallery requires a manifest.

**Q: Why list functions explicitly in FunctionsToExport instead of '*'?**
> Explicit lists make autoloading and command discovery work without loading the module (fast), prevent accidentally exporting helpers, and document the public API.

**Q: How does module autoloading work?**
> When you call an unknown command, PowerShell searches modules in `$env:PSModulePath` (using cached export info from manifests) and imports the one that exports it.

**Q: What is module scope and why does it matter?**
> A module has its own session state: its `$script:` variables are private to it, and callers' variables (including some preference variables) do not leak in. It isolates state but explains why `$VerbosePreference` set by the caller may not affect module functions.

**Q: How do you manage module dependencies reproducibly in CI?**
> Pin versions (`Install-PSResource -Version '[x,y)'` or `RequiredVersion`), install from a trusted internal mirror, cache or vendor them with `Save-PSResource`, and declare them in `RequiredModules`/`#Requires -Modules` so missing dependencies fail fast.
