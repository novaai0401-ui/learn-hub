---
title: Big-O for time and space
description: Asymptotic notation, the common growth classes, reading complexity off code, and counting auxiliary space including the call stack.
minutes: 14
objectives:
  - Define O, Omega and Theta and use them precisely
  - Derive time complexity from loops, nested loops and halving
  - Count auxiliary space, including recursion depth and hidden copies
---

## Explain it like I'm 10

Big-O is a way to describe how much slower a program gets as its input gets bigger. It ignores small details and focuses on the overall trend.

**Picture it:** handing out sweets. Giving one to each child in a class of 30 takes 30 steps; with 60 children, 60 steps. That grows in a straight line, called O(n). Making every child shake hands with every other child grows much faster: double the children, about four times the handshakes, called O(n squared). Looking up a name in a sorted register by repeatedly opening the middle grows very slowly, called O(log n).

**Tiny example:** for 1,000 items: O(1) is 1 step, O(log n) about 10, O(n) 1,000, O(n log n) about 10,000, O(n squared) 1,000,000.

Space works the same way, and the pile of unfinished function calls in recursion counts too.

**Words to know:**
- **Big-O**: an upper bound on growth, ignoring constants.
- **n**: the size of the input.
- **Growth class**: a family like constant, logarithmic, linear, quadratic.
- **Auxiliary space**: extra memory beyond the input.
- **Call stack**: memory holding function calls that have not finished yet.

## The notation

- **O(f(n))** is an upper bound: the cost grows no faster than f(n), up to a constant, for large n.
- **Ω(f(n))** is a lower bound.
- **Θ(f(n))** is a tight bound, both O and Ω.

In interviews "O" is used loosely to mean the tight worst-case bound. Be precise when asked. Binary search is O(log n) worst case and Ω(1) best case (the first probe hits).

Drop constants and lower-order terms: 3n² + 10n + 7 is O(n²). Keep **independent variables separate**. Comparing two strings of lengths m and n is O(m·n), not O(n²).

## Growth classes

```text
 class        n = 10     n = 10^3      n = 10^6        example
 O(1)         1          1             1               Map.get, array index
 O(log n)     ~3         ~10           ~20             binary search, heap push
 O(n)         10         10^3          10^6            single scan
 O(n log n)   ~33        ~10^4         ~2*10^7         merge sort, sort()
 O(n^2)       100        10^6          10^12 (too slow) all pairs
 O(2^n)       1024       --            --              all subsets
 O(n!)        3.6*10^6   --            --              all permutations
```

Rule of thumb: about 10⁸ simple operations per second. So n ≤ 10⁵ needs O(n log n) or better, n ≤ 20 permits O(2ⁿ), and n ≤ 10 permits O(n!).

## Reading complexity off code

```js run
let ops = 0;
const n = 1024;
for (let i = 0; i < n; i++) ops++;                    // n
console.log("linear", ops); ops = 0;
for (let i = 1; i < n; i *= 2) ops++;                 // log2 n
console.log("halving", ops); ops = 0;
for (let i = 0; i < n; i++) for (let j = 1; j < n; j *= 2) ops++; // n log n
console.log("n log n", ops); ops = 0;
for (let i = 0; i < 32; i++) for (let j = 0; j < i; j++) ops++;   // triangular, still n^2
console.log("triangular(32)", ops);
```

Hidden costs in JavaScript:

| Operation | Cost |
|---|---|
| `arr.push`/`pop` | amortized O(1) |
| `arr.shift`/`unshift` | O(n), because it reindexes |
| `arr.slice`, `[...arr]`, `concat` | O(k) copy |
| `arr.includes`/`indexOf` | O(n) |
| `str + str` in a loop | can be O(n²) overall in theory; engines use ropes, but don't rely on it |
| `Map`/`Set` get/set/has | O(1) average |
| `arr.sort()` | O(n log n) (V8 uses TimSort since 7.0) |

## Space complexity

**Auxiliary space** is extra memory beyond the input. Count:

- new arrays, maps and strings you allocate
- **recursion depth**: each frame costs memory, so recursive DFS on a path-shaped tree is O(n) space
- copies made by `slice` inside recursion

```js run
function sumRec(a, i = 0) { return i === a.length ? 0 : a[i] + sumRec(a, i + 1); } // O(n) stack
function sumIter(a) { let s = 0; for (const x of a) s += x; return s; }           // O(1)
const a = Array.from({ length: 1000 }, (_, i) => i);
console.log(sumRec(a), sumIter(a));
```

## Exercise: classify the functions

For each function, return its complexity string with exactly one of `"O(1)"`, `"O(log n)"`, `"O(n)"`, `"O(n log n)"`, `"O(n^2)"`. Fill the `answers` object.

```js exercise id=dsa-classify
// f1: for (i=0;i<n;i++) for (j=i;j<n;j++) work()
// f2: while (n > 1) n = Math.floor(n / 2)
// f3: arr.sort((a,b)=>a-b) then one pass
// f4: return arr[arr.length - 1]
// f5: for (const x of arr) set.has(x)
const answers = { f1: "", f2: "", f3: "", f4: "", f5: "" };
console.log(Object.entries(answers).map(([k, v]) => `${k}=${v}`).join(" "));
```

```text expect id=dsa-classify
f1=O(n^2) f2=O(log n) f3=O(n log n) f4=O(1) f5=O(n)
```

```js solution id=dsa-classify
const answers = { f1: "O(n^2)", f2: "O(log n)", f3: "O(n log n)", f4: "O(1)", f5: "O(n)" };
console.log(Object.entries(answers).map(([k, v]) => `${k}=${v}`).join(" "));
```

## Exercise: has duplicate, two ways

Write `hasDupQuadratic(arr)`, which checks all pairs in O(n²) time and O(1) space. Then write `hasDupSet(arr)`, which takes O(n) time and O(n) space. Print both for each test.

```js exercise id=dsa-has-dup
function hasDupQuadratic(arr) { return false; }
function hasDupSet(arr) { return false; }
for (const t of [[1, 2, 3], [1, 2, 1], [], [7, 7]])
  console.log(JSON.stringify(t), hasDupQuadratic(t), hasDupSet(t));
```

```text expect id=dsa-has-dup
[1,2,3] false false
[1,2,1] true true
[] false false
[7,7] true true
```

```js solution id=dsa-has-dup
function hasDupQuadratic(arr) {
  for (let i = 0; i < arr.length; i++)
    for (let j = i + 1; j < arr.length; j++) if (arr[i] === arr[j]) return true;
  return false;
}
function hasDupSet(arr) {
  const seen = new Set();
  for (const x of arr) { if (seen.has(x)) return true; seen.add(x); }
  return false;
}
for (const t of [[1, 2, 3], [1, 2, 1], [], [7, 7]])
  console.log(JSON.stringify(t), hasDupQuadratic(t), hasDupSet(t));
```

A third option is to sort and then compare neighbours. That is O(n log n) time, and the space depends on the sort. It is the right answer when the interviewer says "no extra memory" and mutating the input is allowed.

## Interview check

**Q: Difference between O and Θ?**
> O is an upper bound only, so linear search is also O(n²), which is true but useless. Θ is tight: linear search is Θ(n) in the worst case. Interviewers say O but mean the tight worst case.

**Q: What is the complexity of comparing every character of string a to every character of string b?**
> O(m·n), where m and n are the two lengths. Collapsing it to O(n²) loses information when one string is much shorter.

**Q: Is `arr.shift()` in a BFS loop a problem?**
> Yes, potentially. It is O(n) per call because of reindexing, so BFS becomes O(V²) in the worst case. Use a head index into an array, or a ring buffer. V8 has fast paths for small arrays, but you cannot rely on them in an interview answer.

**Q: How much space does recursive DFS use?**
> O(h), where h is the recursion depth: O(log n) for a balanced tree and O(n) for a skewed one. That is in addition to any visited set.

**Q: Given n ≤ 10⁵, what complexity do you aim for?**
> O(n log n) or O(n). At about 10⁸ simple operations per second, n² = 10¹⁰ is far too slow.
