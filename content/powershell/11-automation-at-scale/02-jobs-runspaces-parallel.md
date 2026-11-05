---
title: Jobs, runspaces and ForEach-Object -Parallel
description: Start-Job (process), Start-ThreadJob (thread), raw runspaces and RunspacePool, ForEach-Object -Parallel in PowerShell 7, $using, throttling, thread safety and when parallelism helps.
minutes: 16
objectives:
  - Choose between background jobs, thread jobs, runspaces and -Parallel
  - Pass data in with $using or arguments and collect results
  - Avoid shared-state bugs and over-parallelising
---

## Explain it like I'm 10

When work is slow, like checking 100 servers, doing several pieces at once can save time. PowerShell offers background jobs in separate processes, lighter thread jobs, runspaces, and ForEach-Object -Parallel in PowerShell 7.

Think of washing up after a party. One person washing every plate takes ages. You can hire helpers from another house (process jobs, slow to arrive), or ask people already in the kitchen (threads, quick to start). Too many helpers fight over one sink, so you limit how many work at once.

Tiny example: 1..10 | ForEach-Object -Parallel { Start-Sleep 1; $_ } -ThrottleLimit 5 takes about 2 seconds instead of 10. Inside the block you must use $using:name to read an outside variable.

Threads sharing one list can corrupt it, so shared data needs thread-safe collections.

Words to know:
- **Start-Job**: runs work in a separate background process.
- **Start-ThreadJob**: runs work on a thread in the same process.
- **Runspace / RunspacePool**: PowerShell's engine instance, and a pool of them.
- **ForEach-Object -Parallel**: runs a block for many items at once.
- **Throttle limit**: the maximum number of tasks at the same time.
- **Thread safety**: code that works correctly when used by many threads.

## Options

| Mechanism | Isolation | Startup cost | Availability |
|---|---|---|---|
| `Start-Job` | Separate **process**, results serialized | High (~0.5-1 s per job) | 5.1 and 7 |
| `Start-ThreadJob` | Separate runspace on a **thread** in your process | Low | 7 built-in; 5.1 via the ThreadJob module |
| `ForEach-Object -Parallel` | Runspace pool, one runspace per item, throttled | Low | **7.0+ only** |
| `[runspacefactory]::CreateRunspacePool()` | Manual runspaces | Lowest, most code | 5.1 and 7 |
| `Invoke-Command -ComputerName a,b,c` | Remote runspaces | n/a | parallel fan-out across machines |

Parallelism helps for **I/O-bound** work (HTTP calls, remote machines, file copies over the network). For short CPU work on small data, the runspace overhead makes it slower.

## Background jobs

```powershell run
$job = Start-Job -ScriptBlock { param($n) 1..$n | ForEach-Object { $_ * $_ } } -ArgumentList 4
$null = Wait-Job $job
$job.State
(Receive-Job $job) -join ','
Remove-Job $job
```

`Receive-Job` returns deserialized output (and errors). Use `-Keep` to read again. `Get-Job`, `Stop-Job`, `Wait-Job -Timeout`, and `Start-Job -InitializationScript` are the rest of the API. Jobs die with the session that created them; for anything that must survive, use a scheduled task or a real job system.

## ForEach-Object -Parallel (PowerShell 7)

```powershell
$urls = Get-Content urls.txt
$results = $urls | ForEach-Object -Parallel {
    $r = Invoke-WebRequest -Uri $_ -Method Head -TimeoutSec 10 -SkipHttpErrorCheck
    [pscustomobject]@{ Url = $_; Status = $r.StatusCode }
} -ThrottleLimit 10                     # default 5

$prefix = 'job'
1..20 | ForEach-Object -Parallel { "$using:prefix-$_" } -ThrottleLimit 4 -AsJob | Receive-Job -Wait
```

* Each iteration runs in its own runspace: no access to your variables (use `$using:`), functions or modules unless re-imported or redefined inside.
* Output order is **not** guaranteed; sort or key your results.
* `$using:` variables are references to the same object for reference types: mutating a shared hashtable from many threads is a race. Use `[System.Collections.Concurrent.ConcurrentDictionary[string,int]]`/`ConcurrentBag` or just return results and aggregate afterwards.
* `-TimeoutSeconds`, `-AsJob`, and `-UseNewRunspace` (7.1+: since 7.1 runspaces are reused from a pool by default; this switch restores one fresh runspace per iteration).

## Runspaces by hand (works on 5.1 and 7)

This is what `-Parallel` and thread jobs do under the hood:

```powershell run
$pool = [runspacefactory]::CreateRunspacePool(1, 3)
$pool.Open()
$work = foreach ($n in 1..6) {
    $ps = [powershell]::Create()
    $ps.RunspacePool = $pool
    [void]$ps.AddScript({ param($x) [pscustomobject]@{ N = $x; Square = $x * $x } }).AddArgument($n)
    [pscustomobject]@{ PS = $ps; Handle = $ps.BeginInvoke() }
}
$results = foreach ($w in $work) { $w.PS.EndInvoke($w.Handle); $w.PS.Dispose() }
$pool.Close(); $pool.Dispose()
($results | Sort-Object N | ForEach-Object Square) -join ','
```

`BeginInvoke` starts work asynchronously on a pool thread; `EndInvoke` waits for and returns the output. Errors land in `$ps.Streams.Error` (check `$ps.HadErrors`).

## Thread safety demo

```powershell run
$shared = [System.Collections.Concurrent.ConcurrentDictionary[string, int]]::new()
$pool = [runspacefactory]::CreateRunspacePool(1, 4); $pool.Open()
$jobs = foreach ($w in 'a', 'b', 'a', 'c', 'a', 'b') {
    $ps = [powershell]::Create(); $ps.RunspacePool = $pool
    [void]$ps.AddScript({ param($word, $dict) [void]$dict.AddOrUpdate($word, 1, [Func[string, int, int]] { param($k, $v) $v + 1 }) }).AddArgument($w).AddArgument($shared)
    [pscustomobject]@{ PS = $ps; H = $ps.BeginInvoke() }
}
foreach ($j in $jobs) { [void]$j.PS.EndInvoke($j.H); $j.PS.Dispose() }
$pool.Close()
($shared.Keys | Sort-Object | ForEach-Object { "$_=$($shared[$_])" }) -join ' '
```

`AddOrUpdate` is atomic. With a plain `@{}` and `$h[$w]++` from several threads, increments can be lost (and `Hashtable` is only safe for one writer).

## Exercise: parallel squares with a runspace pool

Using a runspace pool of size 2, compute `$x * 10` for 1..5 in parallel, return objects with `N` and `V`, and print the values in N order joined by commas.

```powershell exercise id=pool
$pool = [runspacefactory]::CreateRunspacePool(1, 2)
$pool.Open()
# TODO: create one [powershell] per number with BeginInvoke, collect with EndInvoke
$pool.Close()
```

```text expect id=pool
10,20,30,40,50
```

```powershell solution id=pool
$pool = [runspacefactory]::CreateRunspacePool(1, 2)
$pool.Open()
$work = foreach ($n in 1..5) {
    $ps = [powershell]::Create(); $ps.RunspacePool = $pool
    [void]$ps.AddScript({ param($x) [pscustomobject]@{ N = $x; V = $x * 10 } }).AddArgument($n)
    [pscustomobject]@{ PS = $ps; H = $ps.BeginInvoke() }
}
$out = foreach ($w in $work) { $w.PS.EndInvoke($w.H); $w.PS.Dispose() }
($out | Sort-Object N | ForEach-Object V) -join ','
$pool.Close()
```

## Exercise: background job

Start a job that returns the sum of 1..100, wait for it, and print the state and the result.

```powershell exercise id=job
# TODO
```

```text expect id=job
Completed
5050
```

```powershell solution id=job
$j = Start-Job -ScriptBlock { (1..100 | Measure-Object -Sum).Sum }
$null = Wait-Job $j
$j.State
Receive-Job $j
Remove-Job $j
```

## Interview check

**Q: Start-Job vs Start-ThreadJob vs ForEach-Object -Parallel?**
> Start-Job uses a child process: strong isolation, slow startup, serialized results. Thread jobs and -Parallel use runspaces on threads in the same process: fast and objects are live, but shared state must be thread-safe. -Parallel is PowerShell 7 only and throttles via a pool (default 5).

**Q: Why can't my -Parallel script block see my function or variable?**
> Each iteration runs in a fresh runspace. Pass values with `$using:`; for functions, pass their definition (`$using:fnDef` with `${function:Get-X}.ToString()`) and recreate it, or put them in a module and import it inside.

**Q: When does parallelism make a script slower?**
> When work per item is tiny or CPU-bound: runspace creation, marshalling and throttling cost more than the work. Measure with `Measure-Command`. It shines for I/O waits.

**Q: How do you avoid race conditions in parallel PowerShell?**
> Prefer returning results and aggregating after the parallel stage. If you must share, use concurrent collections (`ConcurrentDictionary`, `ConcurrentBag`) or locks (`[System.Threading.Monitor]`), never a plain hashtable or `+=` on a shared array.

**Q: How would you run something on 500 servers quickly?**
> `Invoke-Command -ComputerName $servers -ThrottleLimit 50 -ScriptBlock {...} -ErrorVariable failed`: fan-out is built in, results include `PSComputerName`, and unreachable hosts become non-terminating errors to report and retry.
