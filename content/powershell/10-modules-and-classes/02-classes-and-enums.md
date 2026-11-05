---
title: Classes and enums
description: PowerShell 5+ classes (properties, constructors, methods, static members, inheritance, interfaces), enums and [Flags], and when classes are or are not the right tool.
minutes: 15
objectives:
  - Define classes with typed properties, constructors and methods
  - Use inheritance, static members and enums
  - Know the limitations of classes in modules
---

## Explain it like I'm 10

Classes let you define your own types, with properties, constructors and methods, much like in C# or Java. Enums define a fixed list of named choices. They are useful sometimes, but PowerShell often works fine with simpler objects.

Think of a cookie cutter. The class is the cutter shape: "a Pet has a Name and can Speak". Each cookie you cut is an object. An enum is a short menu of allowed choices, like Small, Medium, Large, so nobody can order "Gigantic".

Tiny example: class Pet { [string]$Name; [string] Speak() { return "I am $($this.Name)" } }. $p = [Pet]::new(); $p.Name = 'Rex'; $p.Speak() gives I am Rex. enum Size { Small; Medium; Large } makes [Size]::Large.

Classes inside modules have loading quirks that surprise people.

Words to know:
- **Class**: a blueprint for objects.
- **Constructor**: code that runs when an object is created.
- **Method**: an action an object can perform.
- **Static member**: belongs to the class itself, not one object.
- **Inheritance**: a class built on another class.
- **Interface**: a promise that a class provides certain methods.
- **Enum / [Flags]**: named constants, and a version that allows combining several.

## A class

```powershell run
class Server {
    [string] $Name
    [int] $Cpu
    hidden [string] $Secret = 'x'
    static [int] $Created = 0

    Server([string] $name, [int] $cpu) {
        $this.Name = $name
        $this.Cpu = $cpu
        [Server]::Created++
    }

    [string] Describe() { return "$($this.Name) ($($this.Cpu) cpu)" }
    [bool] IsLarge() { return $this.Cpu -ge 8 }
    [string] ToString() { return $this.Name }
}
$a = [Server]::new('web01', 4)
$b = [Server]::new('db01', 16)
$a.Describe()
$b.IsLarge()
"$a and $b"
[Server]::Created
($a | Get-Member -MemberType Property).Name -join ','
```

Rules that differ from functions:

* Methods must declare a return type and use `return`; **only** the `return` value is output (no accidental pipeline leakage). `[void]` methods return nothing.
* Variables in methods must be declared/assigned locally; use `$this` for members and `$script:` deliberately.
* Typed properties convert on assignment (`$a.Cpu = '8'` stores 8).
* `hidden` hides a member from `Get-Member` and tab completion (it is still accessible).

## Inheritance, overloads, interfaces

```powershell run
class Animal {
    [string] $Name
    Animal([string] $n) { $this.Name = $n }
    [string] Speak() { return '...' }
    [string] Intro() { return "$($this.Name) says $($this.Speak())" }
}
class Dog : Animal {
    Dog([string] $n) : base($n) { }
    [string] Speak() { return 'woof' }
}
class Version2 : System.IComparable {
    [int] $Major; [int] $Minor
    Version2([int] $ma, [int] $mi) { $this.Major = $ma; $this.Minor = $mi }
    [int] CompareTo([object] $o) { return ($this.Major * 1000 + $this.Minor) - ($o.Major * 1000 + $o.Minor) }
    [string] ToString() { return "$($this.Major).$($this.Minor)" }
}
[Dog]::new('Rex').Intro()
([Dog]::new('Rex')) -is [Animal]
(@([Version2]::new(1, 10), [Version2]::new(1, 2), [Version2]::new(0, 9)) | Sort-Object) -join ' '
```

Implementing `IComparable` makes `Sort-Object` and `-gt` work on your type.

## Enums

```powershell run
enum DeployStage { Dev; Test; Prod }
[DeployStage]::Prod
[int][DeployStage]::Test
[DeployStage]'prod'                         # case-insensitive parse
[enum]::GetNames([DeployStage]) -join ','
[Flags()] enum Perm { None = 0; Read = 1; Write = 2; Execute = 4 }
$p = [Perm]::Read -bor [Perm]::Write
$p
$p.HasFlag([Perm]::Write)
[int]$p
function Set-Stage([DeployStage] $Env) { "deploying to $Env" }
Set-Stage -Env Test
try { Set-Stage -Env Staging } catch { 'rejected: not a DeployStage value' }
```

An enum parameter type gives you validation and tab completion like `ValidateSet`, plus a real type.

## Classes in modules: the gotchas

* Classes in a module are only visible to callers who load it with **`using module MyModule`** (at the top of the script), not `Import-Module`.
* `using module` is processed at **parse time**, so the module must exist before the script runs.
* Classes cannot be **reloaded** in a session; after editing, start a new session (a major reason teams keep classes small or use C# for complex types).
* PowerShell classes cannot easily be used across runspaces (`-Parallel` and some jobs) because the type is tied to the runspace that defined it.
* For simple data, `[pscustomobject]` with a `PSTypeName` is often enough. Use classes for DSC resources, custom validation/transformation attributes, `IComparable`/`IEquatable` behaviour, or strongly typed models.

```powershell
using module ./MyModels/MyModels.psm1      # must be the first statement
[Server]::new('web01', 4)

class ValidateHostnameAttribute : System.Management.Automation.ValidateArgumentsAttribute {
    [void] Validate([object] $arguments, [System.Management.Automation.EngineIntrinsics] $engine) {
        if ($arguments -notmatch '^[a-z0-9-]{1,63}$') { throw "Invalid host name '$arguments'" }
    }
}
function Test-Host { param([ValidateHostname()] [string] $Name) $Name }
```

## Exercise: a bank account class

Write class `Account` with `[string] $Owner`, `[decimal] $Balance` (start 0), methods `Deposit([decimal])` and `Withdraw([decimal])` (throw `'insufficient funds'` if not enough), and `ToString()` returning `Owner: Balance`.

```powershell exercise id=account
# TODO: class Account
$acc = [Account]::new('ada')
$acc.Deposit(100)
$acc.Withdraw(30.5)
"$acc"
try { $acc.Withdraw(500) } catch { $_.Exception.Message }
```

```text expect id=account
ada: 69.5
insufficient funds
```

```powershell solution id=account
class Account {
    [string] $Owner
    [decimal] $Balance = 0
    Account([string] $owner) { $this.Owner = $owner }
    [void] Deposit([decimal] $amount) { $this.Balance += $amount }
    [void] Withdraw([decimal] $amount) {
        if ($amount -gt $this.Balance) { throw 'insufficient funds' }
        $this.Balance -= $amount
    }
    [string] ToString() { return "$($this.Owner): $($this.Balance)" }
}
$acc = [Account]::new('ada')
$acc.Deposit(100)
$acc.Withdraw(30.5)
"$acc"
try { $acc.Withdraw(500) } catch { $_.Exception.Message }
```

A `throw 'text'` inside a PowerShell class method reaches the caller as a `RuntimeException` with your message (unlike .NET methods, whose exceptions arrive wrapped in a `MethodInvocationException`).

## Exercise: flags enum

Define `[Flags()] enum Day { Mon = 1; Tue = 2; Wed = 4; Thu = 8; Fri = 16 }`, combine Mon, Wed and Fri, then print the combined value, its integer and whether it includes Tue.

```powershell exercise id=flags
# TODO
```

```text expect id=flags
Mon, Wed, Fri
21
False
```

```powershell solution id=flags
[Flags()] enum Day { Mon = 1; Tue = 2; Wed = 4; Thu = 8; Fri = 16 }
$d = [Day]::Mon -bor [Day]::Wed -bor [Day]::Fri
"$d"
[int]$d
$d.HasFlag([Day]::Tue)
```

## Interview check

**Q: What do PowerShell classes give you over pscustomobject?**
> Typed properties with conversion, constructors, methods with strict return semantics, static members, inheritance, interface implementation, and real .NET types usable in parameter declarations and `-is` checks.

**Q: Why might a class not be found after `Import-Module`?**
> Classes are exported only through `using module`, which is resolved at parse time. `Import-Module` exposes functions, not class types.

**Q: How does output differ in class methods?**
> Only the `return` value is output; other expressions are discarded, and the method must declare its return type (or `[void]`). Functions, by contrast, output everything uncaptured.

**Q: How do you make an enum work as flags?**
> Mark it `[Flags()]`, give members powers-of-two values, combine with `-bor`, test with `.HasFlag()` or `-band`. ToString prints `Read, Write`.

**Q: What are the main limitations of classes?**
> No reloading in the same session, parse-time `using module` requirement, awkward across runspaces, and no access modifiers beyond `hidden`. Complex types are often better as C# compiled into a binary module or via `Add-Type`.
