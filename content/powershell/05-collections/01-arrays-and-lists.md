---
title: Arrays and lists
description: Fixed-size arrays, indexing and slicing, why += is slow, generic List[T], and collecting loop output the idiomatic way.
minutes: 14
objectives:
  - Create, index and slice arrays
  - Explain why += on an array is O(n) and what to use instead
  - Use [System.Collections.Generic.List[T]]
---

## Explain it like I'm 10

An array holds several items in order. In PowerShell, arrays have a fixed size, so "adding" one secretly builds a new, bigger array each time. For lists that grow, a List is much faster.

Think of a row of seats at the cinema. The row has a fixed number of seats. If a friend arrives, you cannot add a seat; the whole group has to move to a longer row. Do that for 10,000 friends and it takes ages. A List is like a bench that stretches.

Tiny example: $a = 1,2,3. $a[0] is 1, $a[-1] is 3, $a[0..1] is 1 and 2. $a += 4 copies everything into a new array. $list = [System.Collections.Generic.List[int]]::new(); $list.Add(4) just adds.

The best habit is to let a loop's output become the array: $squares = foreach ($n in 1..3) { $n * $n }.

Words to know:
- **Array**: a fixed-size, ordered collection.
- **Index**: an item's position, starting at 0; negative counts from the end.
- **Slice**: several items picked by a range of indexes.
- **+=**: on arrays, creates a new copy with one extra item.
- **List[T]**: a growable list of type T.
- **Typed array**: an array that only holds one type, like [int[]].

## Arrays

`1, 2, 3` (the comma operator) or `@(1, 2, 3)` creates an `Object[]`. Arrays are **fixed size**.

```powershell run
$a = 'zero', 'one', 'two', 'three', 'four'
$a[0]
$a[-1]                   # last
$a[1..3] -join ','       # slice by range
$a[0, 2, 4] -join ','    # pick indexes
$a.Count; $a.Length
$a[10] -eq $null         # out of range: $null, no error (outside strict mode)
(,1).GetType().Name     # unary comma: a one-element array (piping it would unroll it again)
@().Count
```

## += copies the whole array

Because arrays are fixed size, `$a += $x` allocates a **new** array of size n+1 and copies everything. In a loop that is O(n^2).

```powershell run
$arr = @()
$arr += 1
$copy = $arr
$arr += 2
"arr=$($arr -join ',') copy=$($copy -join ',')"   # copy still points at the old array
[object]::ReferenceEquals($arr, $copy)
```

Better options:

```powershell run
# 1. Let the loop output, assign the result once (idiomatic and fast)
$squares = foreach ($i in 1..5) { $i * $i }
$squares -join ','

# 2. A generic List when you must add conditionally in many places
$list = [System.Collections.Generic.List[int]]::new()
foreach ($i in 1..5) { if ($i % 2) { $list.Add($i) } }
$list -join ','
$list.Count
$list.Remove(3) | Out-Null
$list -join ','
$list.Insert(0, 99)
$list -join ','
```

`::new()` exists since 5.0; older code uses `New-Object 'System.Collections.Generic.List[int]'`. Avoid `[System.Collections.ArrayList]`: its `.Add()` returns the index, which leaks into output unless you write `$null = $al.Add(x)`, and it is untyped. PowerShell 7.5 made `+=` on arrays much faster, but the list or loop-output pattern is still the right answer for portable code.

## Typed arrays and multi-dimensional arrays

```powershell run
[int[]]$nums = 3, 1, 2
[array]::Sort($nums)
$nums -join ','
$grid = New-Object 'int[,]' 2, 3
$grid[1, 2] = 7
$grid[1, 2]
$jag = @(@(1, 2), @(3, 4))
$jag[1][0]
```

## Useful collection operations

```powershell run
$x = 5, 3, 8, 1
($x | Sort-Object) -join ','
[array]::Reverse($x); $x -join ','
$x -contains 8
[array]::IndexOf($x, 3)
($x | Measure-Object -Maximum).Maximum
($x + 10, 11) -join ','        # concatenation creates a new array
```

## Exercise: build efficiently

Build a list of the even numbers from 1 to 20 using a generic `List[int]`, then print its count and its last element.

```powershell exercise id=evens
# TODO
```

```text expect id=evens
10
20
```

```powershell solution id=evens
$evens = [System.Collections.Generic.List[int]]::new()
foreach ($i in 1..20) { if ($i % 2 -eq 0) { $evens.Add($i) } }
$evens.Count
$evens[$evens.Count - 1]
```

## Exercise: slicing

From `$letters = 'a'..'h'` style data (given as an array), print the first three joined with `-`, then the last two joined with `-`, then every second letter joined with nothing.

```powershell exercise id=slices
$letters = 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'
# TODO: three lines
```

```text expect id=slices
a-b-c
g-h
aceg
```

```powershell solution id=slices
$letters = 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'
$letters[0..2] -join '-'
$letters[-2..-1] -join '-'
-join $letters[(0..3 | ForEach-Object { $_ * 2 })]
```

## Interview check

**Q: Why is `+=` on an array slow?**
> Arrays are fixed-size; `+=` allocates a new array and copies every element each time, so a loop of n appends is O(n^2). Assign the loop's output once, or use `List[T]`.

**Q: Why avoid ArrayList?**
> It is non-generic (boxes values) and its `Add` returns the new index, which pollutes function output unless suppressed. `List[T]`'s `Add` returns void.

**Q: What does `$a[-1]` return? `$a[100]`?**
> The last element. Out-of-range indexes return `$null` silently, unless `Set-StrictMode -Version 3` or later is on, which turns that into an error.

**Q: How do you force a single item to be an array?**
> `@(expr)` or the unary comma `,$item`. `@()` is used around command output; the comma is used to stop the pipeline from unrolling a collection you return.

**Q: Are arrays value or reference types?**
> Reference. Assigning `$b = $a` shares the same array; but `+=` creates a new one, so after `$a += 1` the two variables point to different arrays. Use `.Clone()` for a shallow copy.
