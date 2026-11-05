---
title: Recursion, backtracking and memoization
description: Base cases and the recursion limit, backtracking for subsets and permutations, top-down memoization and bottom-up DP.
minutes: 15
objectives:
  - Write recursive functions with clear base cases
  - Generate subsets/permutations with backtracking
  - Convert exponential recursion to polynomial with memoization or tabulation
---

## Explain it like I'm 10

Recursion is a function solving a problem by calling itself on a smaller version, until it reaches a tiny case it can answer directly. Backtracking tries a choice, undoes it, and tries others. Memoization remembers smaller answers so they are never worked out twice.

Think of nesting dolls. To count them, open the outer one and count the dolls inside: the same job on a smaller doll, until you reach the one that does not open (the base case). Backtracking is exploring a maze: take a turn, and at a dead end step back and try the next. Memoization is writing "exit is 3 steps away" on the wall of each room you visit.

Tiny example: Fibonacci without memory makes over 20,000 calls for the 20th number; with a cache each number is worked out once. The subsets of 1, 2, 3 number 8. Making 11 from coins 1, 2 and 5 needs at least 3 coins: 5, 5, 1.

Words to know:
- **Recursion / base case**: self-calling on a smaller problem / the case answered directly.
- **Recursion limit**: Python's cap of about 1000 nested calls.
- **Backtracking**: choose, explore, undo.
- **Memoization**: caching call results.
- **Dynamic programming (DP)**: building answers from saved smaller answers.
- **Top-down / bottom-up**: recursion with a cache / a table filled from the smallest case.
- **Subproblem**: a smaller version of the problem.

## Recursion in Python: mind the limit

Python has no tail-call optimization and a default recursion limit of about 1000 frames.
Deep recursion on big inputs raises `RecursionError`; convert to an explicit stack or loop.

```python run
import sys

def depth(n):
    return 0 if n == 0 else 1 + depth(n - 1)

print(depth(500), sys.getrecursionlimit())
try:
    depth(100_000)
except RecursionError as e:
    print("RecursionError:", str(e)[:40])
```

## Backtracking

Choose, explore, un-choose. Copy the path when recording a result.

```python run
def subsets(nums):
    out, path = [], []
    def go(i):
        if i == len(nums):
            out.append(path.copy())
            return
        go(i + 1)                 # skip nums[i]
        path.append(nums[i])      # choose
        go(i + 1)                 # explore
        path.pop()                # un-choose
    go(0)
    return out

def permutations(nums):
    out = []
    def go(path, remaining):
        if not remaining:
            out.append(path)
            return
        for i, x in enumerate(remaining):
            go(path + [x], remaining[:i] + remaining[i + 1:])
    go([], nums)
    return out

print(subsets([1, 2, 3]))
print(permutations([1, 2, 3]))
```

## Memoization: top-down DP

Naive `fib` is O(2^n) because it recomputes subproblems. Caching makes it O(n).

```python run
from functools import cache

calls = 0
def fib_naive(n):
    global calls
    calls += 1
    return n if n < 2 else fib_naive(n - 1) + fib_naive(n - 2)
fib_naive(20)
print("naive calls:", calls)

@cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
print(fib(90), fib.cache_info().misses)

# Coin change, top-down
def min_coins(coins, amount):
    @cache
    def best(a):
        if a == 0:
            return 0
        if a < 0:
            return float("inf")
        return 1 + min(best(a - c) for c in coins)
    r = best(amount)
    return -1 if r == float("inf") else r

print(min_coins((1, 2, 5), 11), min_coins((2,), 3))
```

## Tabulation: bottom-up DP

Fill a table from small subproblems up: no recursion limit, often O(1)-space variants.

```python run
def climb_stairs(n):              # ways using steps of 1 or 2
    a, b = 1, 1
    for _ in range(n):
        a, b = b, a + b
    return a

def lcs(x, y):                    # longest common subsequence
    dp = [[0] * (len(y) + 1) for _ in range(len(x) + 1)]
    for i in range(1, len(x) + 1):
        for j in range(1, len(y) + 1):
            dp[i][j] = dp[i-1][j-1] + 1 if x[i-1] == y[j-1] else max(dp[i-1][j], dp[i][j-1])
    return dp[-1][-1]

print(climb_stairs(5), climb_stairs(30), lcs("abcde", "ace"))
```

## Exercise 1: generate balanced parentheses

Return all strings of `n` pairs of balanced parentheses, in lexicographic order (`(` before `)`),
via backtracking with open/close counts.

```python exercise id=parens
def gen_parens(n):
    # TODO
    return []

print(gen_parens(1))
print(gen_parens(3))
print(len(gen_parens(5)))
```

```text expect id=parens
['()']
['((()))', '(()())', '(())()', '()(())', '()()()']
42
```

```python solution id=parens
def gen_parens(n):
    out = []
    def go(s, opened, closed):
        if len(s) == 2 * n:
            out.append(s)
            return
        if opened < n:
            go(s + "(", opened + 1, closed)
        if closed < opened:
            go(s + ")", opened, closed + 1)
    go("", 0, 0)
    return out

print(gen_parens(1))
print(gen_parens(3))
print(len(gen_parens(5)))
```

## Exercise 2: house robber

Given house values, return the max you can rob without taking two adjacent houses. Write it
bottom-up with O(1) space.

```python exercise id=robber
def rob(houses):
    # TODO
    return 0

print(rob([1, 2, 3, 1]), rob([2, 7, 9, 3, 1]), rob([]), rob([5]))
```

```text expect id=robber
4 12 0 5
```

```python solution id=robber
def rob(houses):
    take = skip = 0                  # best ending with / without robbing the previous house
    for v in houses:
        take, skip = skip + v, max(take, skip)
    return max(take, skip)

print(rob([1, 2, 3, 1]), rob([2, 7, 9, 3, 1]), rob([]), rob([5]))
```

## Exercise 3: word break with memoization

Return whether `s` can be segmented into dictionary words. Use `@cache` on the start index.

```python exercise id=wordbreak
from functools import cache

def word_break(s, words):
    # TODO
    return False

print(word_break("leetcode", {"leet", "code"}))
print(word_break("applepenapple", {"apple", "pen"}))
print(word_break("catsandog", {"cats", "dog", "sand", "and", "cat"}))
```

```text expect id=wordbreak
True
True
False
```

```python solution id=wordbreak
from functools import cache

def word_break(s, words):
    @cache
    def ok(i):
        if i == len(s):
            return True
        return any(s.startswith(w, i) and ok(i + len(w)) for w in words)
    return ok(0)

print(word_break("leetcode", {"leet", "code"}))
print(word_break("applepenapple", {"apple", "pen"}))
print(word_break("catsandog", {"cats", "dog", "sand", "and", "cat"}))
```

## Interview check

- **Why might a correct recursive solution fail in Python on large input?**
  > The default recursion limit (~1000) and no tail-call optimization cause `RecursionError`; rewrite iteratively or with an explicit stack. Raising the limit risks crashing the C stack.
- **Memoization vs tabulation?**
  > Memoization is top-down recursion plus a cache, computing only needed states; tabulation is bottom-up iteration over all states, avoiding recursion and often allowing space optimization.
- **What makes a problem suitable for DP?**
  > Overlapping subproblems and optimal substructure: the answer is built from answers to smaller instances that repeat.
- **Why `path.copy()` when recording a backtracking result?**
  > `path` is mutated as the search continues; appending it directly would store the same list object repeatedly.
- **Complexity of generating all subsets?**
  > O(n * 2^n): there are 2^n subsets and copying each costs up to O(n).
