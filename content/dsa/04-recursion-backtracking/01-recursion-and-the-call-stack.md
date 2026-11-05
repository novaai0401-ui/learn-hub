---
title: Recursion and the call stack
description: Base cases, trusting the recursive leap, stack depth limits in JavaScript, and converting recursion to iteration.
minutes: 13
objectives:
  - Write recursive functions with correct base cases and progress
  - Analyse recursive time with recursion trees and space with depth
  - Convert recursion to an explicit stack when depth is unbounded
---

## Explain it like I'm 10

Recursion is when a function solves a problem by calling itself on a smaller version. Each call waits on a stack until the smaller one finishes.

**Picture it:** Russian nesting dolls. To find the tiniest doll, you open one, and inside is a smaller doll to open the same way. When you reach the smallest doll (the base case), you stop and start closing them back up. If there are too many dolls, your table runs out of room: in JavaScript that is a stack overflow.

**Tiny example:** Tower of Hanoi with 3 discs takes 7 moves; with n discs, 2 to the n minus 1. Flattening [1, [2, [3]]] to depth 1 gives [1, 2, [3]].

You can always turn recursion into a loop with your own stack, which avoids the depth limit.

**Words to know:**
- **Recursion**: a function calling itself.
- **Base case**: the input simple enough to answer directly.
- **Recursive case**: the step that shrinks the problem and calls again.
- **Call stack**: the list of calls waiting to finish.
- **Stack overflow**: running out of call-stack space.
- **Iterative**: using loops instead of self-calls.

## Three questions for every recursive function

1. **Base case.** What input is trivially solved?
2. **Progress.** Does every call move strictly toward a base case?
3. **Combine.** Assume the recursive call is correct for the smaller input (the "leap of faith"). How do you build the answer from it?

```js run
const pow = (x, n) => {             // fast exponentiation: O(log n)
  if (n === 0) return 1;
  const half = pow(x, Math.floor(n / 2));
  return n % 2 ? half * half * x : half * half;
};
console.log(pow(2, 10), pow(3, 13), pow(5, 0));

const flatten = (a) => a.reduce((acc, x) => acc.concat(Array.isArray(x) ? flatten(x) : [x]), []);
console.log(JSON.stringify(flatten([1, [2, [3, [4]], 5], []])));
```

## Stack depth in JavaScript

Every call pushes a frame. V8's default stack allows on the order of **~10,000 frames**; the exact number depends on frame size and the platform. Beyond that you get `RangeError: Maximum call stack size exceeded`. Proper tail calls are in the ES2015 spec, but only Safari's JavaScriptCore implements them. V8 and SpiderMonkey do not, so **don't rely on tail-call optimisation in JavaScript**.

```js run
function depth(n) { return n === 0 ? 0 : 1 + depth(n - 1); }
let ok = 0;
for (const n of [1000, 5000]) { try { depth(n); ok++; } catch { } }
console.log("depths that succeeded:", ok);
try { depth(1e7); } catch (e) { console.log(e.name); }
```

The usual fix is an **explicit stack** (iterative DFS), which lives on the heap and is limited only by memory.

## Exercise: recursive and iterative flatten with depth

Write `flatDepth(arr, d)`, which mirrors `Array.prototype.flat(d)`, recursively. Then write `flatIter(arr)`, which fully flattens using an explicit stack and keeps the order.

```js exercise id=dsa-flat-depth
function flatDepth(arr, d = 1) {
  return arr;
}
function flatIter(arr) {
  return arr;
}
const x = [1, [2, [3, [4, [5]]]], 6];
console.log(JSON.stringify(flatDepth(x, 1)));
console.log(JSON.stringify(flatDepth(x, 2)));
console.log(JSON.stringify(flatDepth(x, Infinity)));
console.log(JSON.stringify(flatIter(x)));
console.log(JSON.stringify(flatIter([])));
```

```text expect id=dsa-flat-depth
[1,2,[3,[4,[5]]],6]
[1,2,3,[4,[5]],6]
[1,2,3,4,5,6]
[1,2,3,4,5,6]
[]
```

```js solution id=dsa-flat-depth
function flatDepth(arr, d = 1) {
  const out = [];
  for (const v of arr) {
    if (Array.isArray(v) && d > 0) out.push(...flatDepth(v, d - 1));
    else out.push(v);
  }
  return out;
}
function flatIter(arr) {
  const stack = [...arr].reverse(), out = [];
  while (stack.length) {
    const v = stack.pop();
    if (Array.isArray(v)) for (let i = v.length - 1; i >= 0; i--) stack.push(v[i]);
    else out.push(v);
  }
  return out;
}
const x = [1, [2, [3, [4, [5]]]], 6];
console.log(JSON.stringify(flatDepth(x, 1)));
console.log(JSON.stringify(flatDepth(x, 2)));
console.log(JSON.stringify(flatDepth(x, Infinity)));
console.log(JSON.stringify(flatIter(x)));
console.log(JSON.stringify(flatIter([])));
```

## Exercise: Tower of Hanoi move count and moves

Return the list of moves `"A->C"` to move n disks from A to C using B. The recurrence is T(n) = 2T(n−1) + 1, so 2ⁿ − 1 moves. Print the moves for n = 2 and the counts for n = 1..5.

```js exercise id=dsa-hanoi
function hanoi(n, from = "A", to = "C", via = "B", out = []) {
  return out;
}
console.log(hanoi(2).join(" "));
console.log([1, 2, 3, 4, 5].map((n) => hanoi(n).length).join(","));
```

```text expect id=dsa-hanoi
A->B A->C B->C
1,3,7,15,31
```

```js solution id=dsa-hanoi
function hanoi(n, from = "A", to = "C", via = "B", out = []) {
  if (n === 0) return out;
  hanoi(n - 1, from, via, to, out);
  out.push(`${from}->${to}`);
  hanoi(n - 1, via, to, from, out);
  return out;
}
console.log(hanoi(2).join(" "));
console.log([1, 2, 3, 4, 5].map((n) => hanoi(n).length).join(","));
```

## Complexity

- Fast power: O(log n) time, O(log n) stack.
- Flatten: O(total elements) time. The recursive version uses stack proportional to the nesting depth, and the iterative version uses heap memory instead.
- Hanoi: O(2ⁿ) time, O(n) stack depth.

## Interview check

**Q: Does JavaScript optimise tail calls?**
> Only Safari's JavaScriptCore implements ES2015 proper tail calls. V8 (Chrome, Node) and SpiderMonkey don't. Treat deep recursion as an overflow risk and convert it to a loop or an explicit stack.

**Q: How do you compute the space of a recursive algorithm?**
> Maximum recursion depth × frame size, plus any data structures. It is *not* the total number of calls. Naive fib(n) makes O(φⁿ) calls but only reaches depth n.

**Q: What is the time complexity of `pow(x, n)` with halving?**
> O(log n) multiplications. Calling `pow(x, n/2)` twice instead of reusing `half` makes it T(n) = 2T(n/2) + 1 = O(n), which is a common mistake.

**Q: When does recursion beat iteration in an interview?**
> For trees, divide and conquer, and backtracking. The recursive code mirrors the structure and is less bug-prone. Mention the depth bound: O(log n) for balanced input is safe, and for skewed input you should explain the iterative fallback.

**Q: What is the bug in `arr.slice(1)` recursion like `sum(a) = a[0] + sum(a.slice(1))`?**
> Each slice copies O(n), so the total is O(n²) time and O(n²) allocated memory. Pass an index instead.
