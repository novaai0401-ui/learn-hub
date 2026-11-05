---
title: Credentials, SecureString and secret management
description: PSCredential, what SecureString does and does not protect, DPAPI and Export-Clixml, the SecretManagement module, and handling secrets in automation.
minutes: 15
objectives:
  - Accept credentials correctly in functions
  - Explain the real protection (and limits) of SecureString
  - Store and retrieve secrets with SecretManagement or a vault
---

## Explain it like I'm 10

Scripts often need passwords or tokens. This lesson covers PowerShell's credential object, what SecureString really protects, saving secrets safely on Windows, and using a proper secret vault.

Think of a key to the school's sports shed. You can keep it in a locked pocket (SecureString), but the moment you use it to open the door, it is in your hand. You can lock it in a drawer only you can open (DPAPI). Best of all, the caretaker keeps keys in a safe and hands them out when needed (a vault).

Tiny example: $cred = Get-Credential stores a user name and a protected password. $cred | Export-Clixml cred.xml saves it so only the same user on the same computer can read it. Get-Secret -Name ApiKey reads from a registered vault.

Where the picture stops working: SecureString mainly hides secrets in memory; on Linux and Mac it is not encrypted at all.

Words to know:
- **PSCredential**: an object holding a user name and password.
- **SecureString**: a string type meant to keep text out of plain memory.
- **DPAPI**: Windows data protection tied to a user and machine.
- **Export-Clixml**: saves objects to XML, protecting SecureStrings on Windows.
- **SecretManagement**: a module for reading secrets from vaults.
- **Vault**: a secure store for secrets.

## PSCredential

A `PSCredential` holds a user name and a **SecureString** password. Functions should take `[PSCredential]` (PSSA rule `PSUsePSCredentialType`), never a plain `[string] $Password`.

```powershell run
$secure = ConvertTo-SecureString 'P@ss-demo-only' -AsPlainText -Force     # demo only: the plain text is in this script
$cred = [pscredential]::new('svc-deploy', $secure)
$cred.UserName
$cred.Password.GetType().Name
$cred.Password.Length
"$($cred.Password)"                                  # ToString does not reveal it
$cred.GetNetworkCredential().Password                 # but any code holding the object can
```

```powershell
function Connect-Thing {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]
        [System.Management.Automation.PSCredential]
        [System.Management.Automation.Credential()]          # lets callers pass a user name and get a prompt
        $Credential = [System.Management.Automation.PSCredential]::Empty
    )
}
Connect-Thing -Credential (Get-Credential)                     # interactive only
```

## What SecureString really protects

* On **Windows / .NET Framework**, the string is encrypted in memory with DPAPI and can be zeroed, so it does not sit in clear text in a memory dump or in `$Error`/logs/transcripts by accident.
* On **.NET Core on Linux/macOS** there is **no** in-memory encryption; it is just obfuscated bytes. Microsoft's guidance (the `SecureString` API docs) is to not use it for new development.
* It never protects against code running in your session: `GetNetworkCredential().Password` or `[Runtime.InteropServices.Marshal]::PtrToStringBSTR(...)` turns it back into plain text.
* `ConvertTo-SecureString 'x' -AsPlainText -Force` in a script means the secret is already in the script file; PSSA flags it.

Its real value is **avoiding accidental exposure**: it does not print, does not serialize to JSON, and is not shown in `Format-List` output.

## DPAPI and Export-Clixml

On Windows, `ConvertFrom-SecureString` (without `-Key`) and `Export-Clixml` encrypt with **DPAPI**, bound to the **current user on the current machine**. The file is useless to other users or on other machines, which is good for a scheduled task's own credential and bad for anything shared.

```powershell
Get-Credential | Export-Clixml -Path "$env:LOCALAPPDATA\deploy.cred.xml"    # run once as the service account
$cred = Import-Clixml -Path "$env:LOCALAPPDATA\deploy.cred.xml"            # later, same user and machine
```

On Linux/macOS, `Export-Clixml` of a SecureString is **not encrypted** (only obfuscated). Using `-Key` with a byte array gives portable AES encryption, but then you have a key-management problem: where do you keep the key?

## SecretManagement and vaults

`Microsoft.PowerShell.SecretManagement` is a common front end; vault extensions plug in behind it: `SecretStore` (local, encrypted file), Azure Key Vault (`Az.KeyVault`), HashiCorp Vault, KeePass, 1Password, CredMan and others.

```powershell
Install-PSResource Microsoft.PowerShell.SecretManagement, Microsoft.PowerShell.SecretStore
Register-SecretVault -Name Local -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault
Set-Secret -Name DbPassword -Secret (Read-Host -AsSecureString)
$pw = Get-Secret -Name DbPassword                 # SecureString
$plain = Get-Secret -Name ApiToken -AsPlainText    # only at the point of use

# Azure Key Vault directly, with a managed identity / workload identity (no secret to bootstrap)
Connect-AzAccount -Identity
$token = Get-AzKeyVaultSecret -VaultName kv-prod -Name ApiToken -AsPlainText
```

In CI/CD the platform is the vault: GitHub Actions secrets, Azure DevOps variable groups linked to Key Vault, Kubernetes Secrets mounted as files or env vars, Harness secrets. Prefer **federated identity** (OIDC from GitHub Actions to Azure/AWS, workload identity in Kubernetes) so there is no long-lived secret at all.

## Keeping secrets out of logs

```powershell run
function Write-SafeLog([string] $Message, [string[]] $Secrets) {
    foreach ($s in $Secrets) { if ($s) { $Message = $Message.Replace($s, '***') } }
    "LOG: $Message"
}
$token = 'ghp_demo123'
Write-SafeLog "calling api with token $token" -Secrets $token
$headers = @{ Authorization = "Bearer $token" }
$masked = @{}
foreach ($k in $headers.Keys) { $masked[$k] = if ($k -match 'auth|token|secret|key') { '***' } else { $headers[$k] } }
"headers: $(($masked.Keys | ForEach-Object { "$_=$($masked[$_])" }) -join ';')"
```

Also: `Start-Transcript` and script block logging record what you type and run, so never put secrets on the command line; pass them through environment variables or files with tight permissions; avoid `-Verbose` output that dumps request objects with headers.

## Exercise: credential parameter

Write `New-Connection` that takes a mandatory `[pscredential] $Credential` and a `-Server`, and returns `user@server (password length N)` without ever outputting the password.

```powershell exercise id=cred
function New-Connection {
    # TODO
}
$c = [pscredential]::new('app', (ConvertTo-SecureString 'abcdef' -AsPlainText -Force))
New-Connection -Server db01 -Credential $c
```

```text expect id=cred
app@db01 (password length 6)
```

```powershell solution id=cred
function New-Connection {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [string] $Server,
        [Parameter(Mandatory)] [pscredential] $Credential
    )
    "$($Credential.UserName)@$Server (password length $($Credential.Password.Length))"
}
$c = [pscredential]::new('app', (ConvertTo-SecureString 'abcdef' -AsPlainText -Force))
New-Connection -Server db01 -Credential $c
```

## Exercise: redact a connection string

Replace the values of `Password=` and `Pwd=` (case-insensitive, up to `;` or end) with `***`.

```powershell exercise id=redact
$cs = 'Server=db1;Database=shop;User Id=app;Password=s3cr3t;Encrypt=true'
$cs2 = 'server=db2;pwd=hunter2'
# TODO
```

```text expect id=redact
Server=db1;Database=shop;User Id=app;Password=***;Encrypt=true
server=db2;pwd=***
```

```powershell solution id=redact
$cs = 'Server=db1;Database=shop;User Id=app;Password=s3cr3t;Encrypt=true'
$cs2 = 'server=db2;pwd=hunter2'
foreach ($s in $cs, $cs2) { $s -replace '(password|pwd)=[^;]*', '$1=***' }
```

## Interview check

**Q: Is SecureString secure?**
> It reduces accidental exposure (not printed, not serialized, encrypted in memory with DPAPI on Windows), but anyone with code in your session can recover it, and on Linux/macOS .NET it is not encrypted at all. Microsoft does not recommend it for new code; the real answer is not holding long-lived secrets: vaults, managed identities, short-lived tokens.

**Q: How do you store a credential for a scheduled task?**
> Best: run the task as a gMSA or use a managed identity so there is no password. Otherwise, as that account, `Export-Clixml` a PSCredential (DPAPI, user+machine bound), or store it in a vault via SecretManagement.

**Q: Why should functions take PSCredential and not a string password?**
> It keeps the password out of command lines, history and logs, integrates with `Get-Credential` and vaults, and is what PSSA enforces. Plain strings leak everywhere.

**Q: What does Export-Clixml do with a credential on Windows vs Linux?**
> On Windows it DPAPI-encrypts the password for the current user and machine. On Linux/macOS it is only obfuscated, so do not rely on it there.

**Q: How do you keep secrets out of CI logs?**
> Use the platform's secret store (which masks known values), mask derived values (`::add-mask::`), never pass secrets as command-line arguments, avoid echoing request headers or verbose dumps, and redact in your own logging helpers.
