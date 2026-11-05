---
title: Greedy algorithms
description: When greedy is correct, exchange arguments, and classics like stock buy/sell, jump game, gas station, task scheduling and Kadane.
minutes: 15
objectives:
  - Prove a greedy choice with an exchange argument or stays-ahead argument
  - Solve jump game, gas station and best time to buy and sell stock in O(n)
  - Recognise when greedy fails and DP is needed
---

## Explain it like I'm 10

A greedy algorithm makes the best-looking choice at each step and never looks back. It is fast, but only correct for certain problems, so you must be able to argue why.

**Picture it:** giving change with coins 1, 5 and 10. Always grabbing the largest coin that fits gives the fewest coins. But with coins 1, 3 and 4, making 6 greedily gives 4 + 1 + 1 (three coins), while 3 + 3 is two. Greedy is not always right.

**Tiny example:** jump game [2, 3, 1, 1, 4]: from each square you can jump up to its number. Track the furthest reachable square; it reaches the end, so the answer is yes. Kadane's method for the biggest sum stretch: keep a running sum, and restart when it drops below zero.

**Words to know:**
- **Greedy**: choosing the locally best option each step.
- **Exchange argument**: proof that swapping any optimal choice for the greedy one is no worse.
- **Jump game**: can you reach the end given jump lengths.
- **Gas station**: find a start point to complete a circuit.
- **Task scheduler**: order tasks with cool-downs to finish fastest.
- **Kadane's algorithm**: maximum subarray sum in one pass.

## The greedy contract

A greedy algorithm makes the locally best choice and never undoes it. It is correct only if you can show one of these:

- **Exchange argument**: any optimal solution can be transformed, step by step, into the greedy one without getting worse.
- **Greedy stays ahead**: after each step, greedy's partial solution is at least as good as any other's.

If you can't argue it, test small counterexamples. Coin change with `[1, 3, 4]` defeats the "take the largest coin" greedy at amount 6.

```js run
// Best time to buy and sell stock (one transaction): track the min so far.
function maxProfit(p) { let lo = Infinity, best = 0; for (const x of p) { lo = Math.min(lo, x); best = Math.max(best, x - lo); } return best; }
// Unlimited transactions: take every positive daily delta (greedy is optimal: any profit decomposes into daily rises)
function maxProfitMany(p) { let s = 0; for (let i = 1; i < p.length; i++) s += Math.max(0, p[i] - p[i - 1]); return s; }
// Kadane: max subarray sum; extend or restart
function kadane(a) { let cur = -Infinity, best = -Infinity; for (const x of a) { cur = Math.max(x, cur + x); best = Math.max(best, cur); } return best; }
console.log(maxProfit([7, 1, 5, 3, 6, 4]), maxProfit([7, 6, 4, 3, 1]), maxProfitMany([7, 1, 5, 3, 6, 4]), kadane([-2, 1, -3, 4, -1, 2, 1, -5, 4]), kadane([-3, -1]));
```

## Exercise: jump game I and II

1. `canJump(a)`: `a[i]` is the maximum jump length from i. Can you reach the end? Track the farthest reachable index.
2. `minJumps(a)`: the minimum number of jumps to reach the last index. It's a BFS by "levels" of reach: when i passes the current level's end, take a jump and extend the end to the farthest point seen. O(n).

```js exercise id=dsa-jump-game
function canJump(a) { return false; }
function minJumps(a) { return 0; }
console.log(canJump([2, 3, 1, 1, 4]), canJump([3, 2, 1, 0, 4]), canJump([0]), canJump([2, 0, 0]));
console.log(minJumps([2, 3, 1, 1, 4]), minJumps([2, 3, 0, 1, 4]), minJumps([0]), minJumps([1, 1, 1, 1]));
```

```text expect id=dsa-jump-game
true false true true
2 2 0 3
```

```js solution id=dsa-jump-game
function canJump(a) {
  let far = 0;
  for (let i = 0; i < a.length; i++) { if (i > far) return false; far = Math.max(far, i + a[i]); }
  return true;
}
function minJumps(a) {
  let jumps = 0, end = 0, far = 0;
  for (let i = 0; i < a.length - 1; i++) {
    far = Math.max(far, i + a[i]);
    if (i === end) { jumps++; end = far; }
  }
  return jumps;
}
console.log(canJump([2, 3, 1, 1, 4]), canJump([3, 2, 1, 0, 4]), canJump([0]), canJump([2, 0, 0]));
console.log(minJumps([2, 3, 1, 1, 4]), minJumps([2, 3, 0, 1, 4]), minJumps([0]), minJumps([1, 1, 1, 1]));
```

## Exercise: gas station

Return the start index for completing the circuit, or −1. If the total gas is less than the total cost, it's impossible. Otherwise, whenever the running tank drops below 0, no station from the current start up to here can be the start, so restart at i + 1. One pass, O(n).

```js exercise id=dsa-gas-station
function canCompleteCircuit(gas, cost) {
  return -1;
}
console.log(canCompleteCircuit([1, 2, 3, 4, 5], [3, 4, 5, 1, 2]));
console.log(canCompleteCircuit([2, 3, 4], [3, 4, 3]));
console.log(canCompleteCircuit([5], [4]));
console.log(canCompleteCircuit([3, 1, 1], [1, 2, 2]));
```

```text expect id=dsa-gas-station
3
-1
0
0
```

```js solution id=dsa-gas-station
function canCompleteCircuit(gas, cost) {
  let total = 0, tank = 0, start = 0;
  for (let i = 0; i < gas.length; i++) {
    const d = gas[i] - cost[i];
    total += d; tank += d;
    if (tank < 0) { start = i + 1; tank = 0; }
  }
  return total < 0 ? -1 : start;
}
console.log(canCompleteCircuit([1, 2, 3, 4, 5], [3, 4, 5, 1, 2]));
console.log(canCompleteCircuit([2, 3, 4], [3, 4, 3]));
console.log(canCompleteCircuit([5], [4]));
console.log(canCompleteCircuit([3, 1, 1], [1, 2, 2]));
```

## Exercise: task scheduler

There are tasks (letters) and a cooldown n between identical tasks. What is the minimum number of time slots? Let `maxF` be the highest frequency and `countMax` the number of tasks with that frequency. The formula is `max(tasks.length, (maxF - 1) * (n + 1) + countMax)`. Explain why: the most frequent task forms `maxF − 1` frames of width n + 1, plus a final partial frame.

```js exercise id=dsa-task-scheduler
function leastInterval(tasks, n) {
  return 0;
}
console.log(leastInterval([..."AAABBB"], 2), leastInterval([..."AAABBB"], 0), leastInterval([..."AAAAAABCDEFG"], 2), leastInterval([..."ABCABD"], 2));
```

```text expect id=dsa-task-scheduler
8 6 16 6
```

```js solution id=dsa-task-scheduler
function leastInterval(tasks, n) {
  const f = new Map();
  for (const t of tasks) f.set(t, (f.get(t) || 0) + 1);
  const maxF = Math.max(...f.values());
  const countMax = [...f.values()].filter((v) => v === maxF).length;
  return Math.max(tasks.length, (maxF - 1) * (n + 1) + countMax);
}
console.log(leastInterval([..."AAABBB"], 2), leastInterval([..."AAABBB"], 0), leastInterval([..."AAAAAABCDEFG"], 2), leastInterval([..."ABCABD"], 2));
```

## Interview check

**Q: How do you justify a greedy solution in an interview?**
> Give an exchange argument. Take any optimal solution that differs from greedy at the first choice, and show that swapping in greedy's choice keeps it valid and no worse. Repeat until it matches greedy. If you can't, look for a counterexample, and fall back to DP.

**Q: Why is the gas-station restart rule valid?**
> If the tank goes negative at i starting from s, then every intermediate start k in (s, i] also fails at or before i. Arriving at k from s gave a non-negative tank, so starting fresh at k has even less. So the next candidate is i + 1, and one pass suffices once the total is ≥ 0.

**Q: Kadane's algorithm: greedy or DP?**
> Both views work. As DP, `best ending at i = max(a[i], best ending at i−1 + a[i])`. It's greedy in that you drop a negative running prefix. O(n) time, O(1) space. Initialise to −∞ (or a[0]) so that all-negative arrays work.

**Q: Fractional vs 0/1 knapsack?**
> Fractional knapsack is greedy: sort by value/weight and take greedily, splitting the last item, O(n log n). In 0/1 knapsack you can't split, the greedy order fails, and you need DP.

**Q: Huffman coding: why is greedy optimal?**
> Always merging the two least frequent symbols is safe by an exchange argument. In some optimal tree, the two rarest symbols are the deepest siblings. A min-heap gives O(n log n). It is a classic example of greedy plus a priority queue.
