---
title: Remoting over WinRM and SSH
description: Invoke-Command, PSSessions, Enter-PSSession, fan-out, serialization and deserialized objects, $using, the double-hop problem, JEA, and SSH remoting in PowerShell 7.
minutes: 16
objectives:
  - Run commands on many machines with Invoke-Command and sessions
  - Explain serialization and deserialized objects
  - Explain the double-hop problem, CredSSP alternatives and JEA
---

## Explain it like I'm 10

Remoting lets you run PowerShell commands on other computers, one or hundreds at once. Results come back as copies of objects that can no longer do things, only show their values.

Think of asking classmates in other rooms to measure their desks. You send the same instruction to every room at once and they send back written answers. You get the numbers, but you cannot use the paper to move their desk. Also, a classmate cannot pass your hall pass on to a third room, which is the "double hop" problem.

Tiny example: Invoke-Command -ComputerName web1, web2 -ScriptBlock { Get-Service w32time } returns service info from both machines, each tagged with PSComputerName. Calling .Stop() on the returned object does not work, because it is a deserialized copy.

Words to know:
- **Remoting**: running commands on other computers.
- **Invoke-Command**: runs a script block on one or more computers.
- **PSSession**: a lasting connection to another computer.
- **Enter-PSSession**: an interactive remote prompt.
- **Serialization**: turning objects into data to send, losing their methods.
- **Double hop**: credentials not passing from the remote computer to a third one.
- **JEA**: Just Enough Administration, limited remote roles.

> Remoting needs real remote machines, WinRM listeners or SSH servers, which a sandboxed cell cannot reach. The commands below are real and current; the runnable cells use local runspaces and `PSSerializer` to demonstrate the mechanisms faithfully.

## The model

PowerShell remoting runs a **remote runspace** on the target and streams **serialized objects** back. Two transports:

| | WinRM (WS-Management) | SSH (PowerShell 6+) |
|---|---|---|
| Ports | 5985 HTTP, 5986 HTTPS | 22 |
| Auth | Kerberos (domain), NTLM, CredSSP, certificates | SSH keys, passwords |
| Platforms | Windows (target) | Windows, Linux, macOS |
| Setup | `Enable-PSRemoting -Force` (on by default on Windows Server) | `sshd` with a `Subsystem powershell` line |
| Parameters | `-ComputerName`, `-Credential` | `-HostName`, `-UserName`, `-KeyFilePath` |

WinRM over HTTP is still encrypted at the message level with Kerberos/NTLM; use HTTPS for workgroup/NTLM scenarios or untrusted networks. `TrustedHosts` is only for non-domain machines and weakens authentication; avoid `*`.

```powershell
# One-off command, fan-out in parallel (default throttle 32)
Invoke-Command -ComputerName web01, web02, web03 -ScriptBlock { Get-Service W3SVC } -ThrottleLimit 16

# Persistent session: reuse connection and state
$s = New-PSSession -ComputerName web01 -Credential (Get-Credential)
Invoke-Command -Session $s -ScriptBlock { $cache = Get-ChildItem C:\inetpub }
Invoke-Command -Session $s -ScriptBlock { $cache.Count }          # state kept
Copy-Item -Path .\app.zip -Destination C:\deploy\ -ToSession $s
Remove-PSSession $s

# Interactive
Enter-PSSession -ComputerName web01      # prompt becomes [web01]: PS>
Exit-PSSession

# SSH transport (PowerShell 7)
Invoke-Command -HostName ubuntu@10.0.0.5 -KeyFilePath ~/.ssh/id_ed25519 -ScriptBlock { uname -a }
$s = New-PSSession -HostName ubuntu@10.0.0.5

# Pass local values
$threshold = 90
Invoke-Command -ComputerName web01 -ScriptBlock { param($t) Get-Volume | Where-Object { $_.SizeRemaining -lt $t } } -ArgumentList $threshold
Invoke-Command -ComputerName web01 -ScriptBlock { Get-Volume | Where-Object SizeRemaining -lt $using:threshold }

# Run a local script file remotely
Invoke-Command -ComputerName (Get-Content servers.txt) -FilePath .\Audit.ps1 -ErrorAction SilentlyContinue -ErrorVariable failed
```

Results carry a `PSComputerName` property so you can tell which machine produced each object. Unreachable machines produce non-terminating errors, so one dead server does not kill a fan-out; collect them with `-ErrorVariable`.

## Serialization: deserialized objects

Objects returned over remoting (and from jobs) are **serialized to CLIXML** and rebuilt as property bags of type `Deserialized.<Type>`. Properties survive (to a depth of 1 by default for nested objects); **methods do not**, and live references (a process handle, a service controller) are gone.

```powershell run
$item = New-Item -ItemType File -Name demo.txt
$xml = [System.Management.Automation.PSSerializer]::Serialize($item)
$copy = [System.Management.Automation.PSSerializer]::Deserialize($xml)
$item.pstypenames[0]
$copy.pstypenames[0]
$copy.Name
[bool]($item | Get-Member -Name Delete -MemberType Method)
[bool]($copy | Get-Member -Name Delete -MemberType Method)
```

So `Invoke-Command { Get-Service spooler } | ForEach-Object { $_.Stop() }` fails: do the work **inside** the script block, return only data. Filter remotely, too: `Invoke-Command { Get-Process | Where-Object CPU -gt 100 }` sends less over the wire than filtering locally.

## A runnable model of fan-out

`Invoke-Command` with `-ComputerName` runs each target's script block in a separate remote runspace. Local runspaces show the same isolation: the code cannot see your variables, values must be passed in, and what comes back is output, not live state.

```powershell run
$targets = 'web01', 'web02', 'db01'
$threshold = 40
$results = foreach ($t in $targets) {
    $ps = [powershell]::Create()
    [void]$ps.AddScript({
        param($Computer, $Threshold)
        $load = $Computer.Length * 9                        # stand-in for a remote measurement
        [pscustomobject]@{ PSComputerName = $Computer; Load = $load; Hot = $load -gt $Threshold; SeesCaller = $null -ne $targets }
    }).AddArgument($t).AddArgument($threshold)
    $ps.Invoke()
    $ps.Dispose()
}
$results | Sort-Object PSComputerName | ForEach-Object { '{0} load={1} hot={2} seesCallerVars={3}' -f $_.PSComputerName, $_.Load, $_.Hot, $_.SeesCaller }
```

## The double hop

You remote into `web01` with Kerberos, and from there try to reach `\\fileserver\share`: access denied. Your credentials were not delegated to `web01`, so it cannot authenticate as you to a **second** hop.

Fixes, best first:

1. **Resource-based Kerberos constrained delegation**: on the file server's computer object, `Set-ADComputer fileserver -PrincipalsAllowedToDelegateToAccount (Get-ADComputer web01)`.
2. Pass a credential explicitly to the second hop inside the script block (`New-PSDrive -Credential $using:cred ...`).
3. Do the second-hop work from your machine instead.
4. **CredSSP** (`-Authentication CredSSP`) works but sends reusable credentials to the first server; avoid it on anything that could be compromised.
5. JEA endpoints with a gMSA/virtual account that has the needed rights.

## Just Enough Administration (JEA)

JEA endpoints restrict what a remote user can do: a **role capability file** (`.psrc`) lists allowed cmdlets, parameters and values, and a **session configuration** (`.pssc`) maps AD groups to roles and runs as a temporary virtual account. Users connect with `Enter-PSSession -ConfigurationName HelpDesk` and get a `NoLanguage` session where only the allowed commands exist.

```powershell
New-PSRoleCapabilityFile -Path .\HelpDesk.psrc -VisibleCmdlets @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'Spooler' } }
New-PSSessionConfigurationFile -Path .\HelpDesk.pssc -SessionType RestrictedRemoteServer -RunAsVirtualAccount `
    -RoleDefinitions @{ 'CONTOSO\HelpDesk' = @{ RoleCapabilities = 'HelpDesk' } } -TranscriptDirectory C:\JEA\Transcripts
Register-PSSessionConfiguration -Name HelpDesk -Path .\HelpDesk.pssc
```

## Exercise: work inside, return data

Deserialized results have no methods, so do the work where the live objects exist: inside the runspace, list the `.txt` files, compute each `Name` and `Length` inside a runspace and return only plain data. Print `name length` sorted by name.

```powershell exercise id=remote-data
Set-Content a.txt 'hello'; Set-Content bb.txt 'hi'
$dir = (Get-Location).ProviderPath
$ps = [powershell]::Create()
# TODO: AddScript that takes $Dir, lists *.txt there, outputs [pscustomobject]@{Name; Length}; AddArgument($dir)
$out = $ps.Invoke(); $ps.Dispose()
$out | Sort-Object Name | ForEach-Object { "$($_.Name) $($_.Length)" }
```

```text expect id=remote-data
a.txt 7
bb.txt 4
```

```powershell solution id=remote-data
Set-Content a.txt 'hello'; Set-Content bb.txt 'hi'
$dir = (Get-Location).ProviderPath
$ps = [powershell]::Create()
[void]$ps.AddScript({
    param($Dir)
    Get-ChildItem -Path $Dir -Filter *.txt | ForEach-Object { [pscustomobject]@{ Name = $_.Name; Length = $_.Length } }
}).AddArgument($dir)
$out = $ps.Invoke(); $ps.Dispose()
$out | Sort-Object Name | ForEach-Object { "$($_.Name) $($_.Length)" }
```

`Set-Content` adds a CRLF on Windows, so `hello` is 7 bytes and `hi` is 4. (On Linux the newline is LF and the sizes would be 6 and 3.)

## Interview check

**Q: Invoke-Command vs Enter-PSSession vs New-PSSession?**
> `Invoke-Command` runs a script block on one or many machines (in parallel) and returns objects; `Enter-PSSession` is interactive one-to-one; `New-PSSession` creates a persistent session you reuse with either, keeping state and avoiding reconnect cost.

**Q: What are deserialized objects?**
> Remote output is serialized to CLIXML and rebuilt as `Deserialized.*` property bags: properties only (limited depth), no methods, no live handles. Do the work remotely and return data.

**Q: What is the double-hop problem and how do you solve it?**
> With Kerberos, a remote session cannot use your credentials to reach a third machine. Prefer resource-based Kerberos constrained delegation, or pass explicit credentials for the second hop; CredSSP works but exposes credentials on the first server.

**Q: WinRM vs SSH remoting?**
> WinRM: Windows-native, Kerberos-integrated, ports 5985/5986, JEA support. SSH: cross-platform (PowerShell 7), key-based auth, port 22, uses `-HostName`/`-UserName`. Many cross-platform shops standardise on SSH.

**Q: What is JEA?**
> Just Enough Administration: constrained remoting endpoints that expose only specific commands and parameters, run as a virtual or group-managed account, and transcript every session. It implements least privilege for operators.
