---
title: Hashtables and ordered dictionaries
description: Creating, reading and modifying hashtables, iteration order, [ordered], lookups, nesting, and enumerating keys safely.
minutes: 13
objectives:
  - Create and modify hashtables
  - Iterate keys and pairs deterministically
  - Use [ordered] and know when order matters
---

## Explain it like I'm 10

A hashtable stores values under keys, like a dictionary stores meanings under words. You look up a value by its key instead of by position.

Think of a coat check at a theatre. You hand over a coat and get ticket number 7. Later you show ticket 7 and get your coat at once, without searching every hook. The hooks are not in any guaranteed order, unless you ask for an "ordered" coat check.

Tiny example: $age = @{ Ana = 10; Leo = 11 }. $age['Ana'] or $age.Ana gives 10. $age.Mia = 9 adds a new key. [ordered]@{ ... } keeps keys in the order you wrote them.

Changing a hashtable while looping over it causes an error, so loop over a copy of its keys instead.

Words to know:
- **Hashtable**: a collection of key and value pairs, written @{ }.
- **Key**: the name you look things up by.
- **Value**: what is stored under a key.
- **[ordered]**: makes a hashtable remember insertion order.
- **Lookup table**: using a hashtable for fast "what goes with this?" checks.
- **Enumerate**: go through items one by one, with .GetEnumerator() for pairs.

## Basics

A hashtable maps keys to values. Keys are **case-insensitive** strings by default.

```powershell run
$h = @{ Name = 'web01'; Port = 443; Tags = @('prod', 'eu') }
$h.Name
$h['Port']
$h.NAME                         # case-insensitive keys
$h.Missing -eq $null            # missing key: $null, no error
$h.Env = 'prod'                 # add
$h['Port'] = 8443               # update
$h.Remove('Tags')
$h.ContainsKey('Tags')
$h.Count
```

## Iteration order is not defined

A `[hashtable]` makes **no** promise about key order, and it can differ between 5.1 and 7. Always sort when order matters, or use `[ordered]`.

```powershell run
$h = @{ zeta = 1; alpha = 2; mid = 3 }
foreach ($k in $h.Keys | Sort-Object) { "$k=$($h[$k])" }
'---'
$h.GetEnumerator() | Sort-Object Value -Descending | ForEach-Object { "$($_.Key)=$($_.Value)" }
'---'
$o = [ordered]@{ zeta = 1; alpha = 2; mid = 3 }
$o.Keys -join ','
$o[0]                            # ordered dictionaries also index by position
$o.GetType().Name
```

`.GetEnumerator()` is needed to pipe pairs: `$h | Where-Object ...` sends the **whole** hashtable as one object, because hashtables are not unrolled by the pipeline.

## Modifying while enumerating

```powershell run
$h = @{ a = 1; b = 2; c = 3 }
$scratch = $h.Clone()
try { foreach ($k in $scratch.Keys) { $scratch[$k] = 0 } } catch { 'error: ' + $_.Exception.GetType().Name }
foreach ($k in @($h.Keys)) { $h[$k] = $h[$k] * 10 }       # copy keys first
($h.Keys | Sort-Object | ForEach-Object { "$_=$($h[$_])" }) -join ' '
```

Changing the collection you are enumerating throws `InvalidOperationException`. Copying keys with `@($h.Keys)` (or `.Clone()`) avoids it. The failing loop runs on a `.Clone()` so its half-done writes (which depend on key order) cannot affect the result.

## Lookup tables

Hashtables turn O(n) searches into O(1) lookups; a common optimisation in scripts that join two data sets.

```powershell run
$users = @(
    [pscustomobject]@{ Id = 1; Name = 'Ana' }
    [pscustomobject]@{ Id = 2; Name = 'Bo' }
)
$orders = @(
    [pscustomobject]@{ OrderId = 'A'; UserId = 2 }
    [pscustomobject]@{ OrderId = 'B'; UserId = 1 }
    [pscustomobject]@{ OrderId = 'C'; UserId = 2 }
)
$byId = @{}
foreach ($u in $users) { $byId[$u.Id] = $u }
foreach ($o in $orders) { "$($o.OrderId) -> $($byId[$o.UserId].Name)" }
```

Note: integer keys are not the same as string keys: `$byId[1]` works, `$byId['1']` returns `$null`.

## Nesting and splatting

```powershell run
$config = @{
    Db  = @{ Host = 'db1'; Port = 5432 }
    Api = @{ Replicas = 3 }
}
$config.Db.Host
$config['Api']['Replicas']
$config.Db.Keys | Sort-Object
```

Converting a hashtable to an object is a cast: `[pscustomobject]$h` (next lesson). Case-sensitive keys need `New-Object System.Collections.Hashtable` with a comparer, or a `Dictionary[string,object]` with `[StringComparer]::Ordinal`.

## Exercise: count occurrences

Count how many times each status appears using a hashtable and print `status=count` sorted by status.

```powershell exercise id=count-status
$statuses = 'ok', 'fail', 'ok', 'skip', 'ok', 'fail'
# TODO
```

```text expect id=count-status
fail=2
ok=3
skip=1
```

```powershell solution id=count-status
$statuses = 'ok', 'fail', 'ok', 'skip', 'ok', 'fail'
$counts = @{}
foreach ($s in $statuses) { $counts[$s] = $counts[$s] + 1 }
$counts.Keys | Sort-Object | ForEach-Object { "$_=$($counts[$_])" }
```

## Exercise: merge with defaults

Merge `$overrides` on top of `$defaults` into a new `[ordered]` dictionary that keeps the defaults' key order, then adds new keys from the overrides. Print `key=value` lines.

```powershell exercise id=merge
$defaults = [ordered]@{ Region = 'eu'; Size = 'small'; Replicas = 1 }
$overrides = @{ Size = 'large'; Debug = $true }
# TODO
```

```text expect id=merge
Region=eu
Size=large
Replicas=1
Debug=True
```

```powershell solution id=merge
$defaults = [ordered]@{ Region = 'eu'; Size = 'small'; Replicas = 1 }
$overrides = @{ Size = 'large'; Debug = $true }
$merged = [ordered]@{}
foreach ($k in $defaults.Keys) { $merged[$k] = $defaults[$k] }
foreach ($k in $overrides.Keys | Sort-Object) { $merged[$k] = $overrides[$k] }
foreach ($k in $merged.Keys) { "$k=$($merged[$k])" }
```

## Interview check

**Q: Is hashtable key order preserved?**
> No. `@{}` is a `System.Collections.Hashtable` with unspecified order. Use `[ordered]@{}` (an `OrderedDictionary`) when order matters, for example for output columns, and sort keys when printing.

**Q: Why does `$h | ForEach-Object { $_.Key }` not work?**
> Hashtables are sent down the pipeline as one object, not enumerated. Use `$h.GetEnumerator()` to stream `DictionaryEntry` pairs, or iterate `$h.Keys`.

**Q: How do you change values while looping over keys?**
> Iterate a copy, `foreach ($k in @($h.Keys))`, otherwise modifying the hashtable during enumeration throws InvalidOperationException.

**Q: Are hashtable keys case-sensitive?**
> Not for `@{}`: PowerShell creates it with a case-insensitive comparer. Also keys are typed, so `1` and `'1'` are different keys.

**Q: How do you speed up joining two lists?**
> Build a hashtable index on the join key from one list (O(n)), then look up each item of the other (O(1) each), instead of nested `Where-Object` (O(n*m)).
