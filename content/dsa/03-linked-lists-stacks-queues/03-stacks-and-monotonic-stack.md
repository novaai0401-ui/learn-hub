---
title: Stacks and the monotonic stack
description: LIFO uses, valid parentheses, min stack, and monotonic stacks for next-greater, daily temperatures and largest rectangle.
minutes: 15
objectives:
  - Use a stack for matching, undo and expression problems
  - Design an O(1) min stack
  - Apply a monotonic stack to next-greater-element problems in O(n)
---

## Explain it like I'm 10

A stack is a pile where you add and remove only at the top: last in, first out. A monotonic stack is a stack kept in sorted order, which is great for "next bigger thing" questions.

**Picture it:** a stack of plates: you take the top one. For brackets, every opening bracket is a plate; a closing bracket must match the top plate, or the brackets are wrong. For the monotonic version, imagine children in a queue waiting to see over a wall; when a taller child arrives, every shorter child in front is now blocked, so they leave the stack with their answer: "the next taller one is this child".

**Tiny example:** daily temperatures [70, 72, 68, 75]. Day 1 waits 1 day for a warmer one (72). Day 2 waits 2 days (75). Day 3 waits 1 day. Day 4 has none, so 0.

**Words to know:**
- **Stack**: last in, first out.
- **Push / pop**: add to the top / remove from the top.
- **LIFO**: last in, first out.
- **Min stack**: a stack that can also report its smallest item instantly.
- **Monotonic stack**: a stack kept always increasing or always decreasing.
- **Next greater element**: the first later item that is larger.
- **Histogram**: bars of different heights; find the largest rectangle under them.

## Stack basics

In JavaScript an array is the stack: `push` and `pop` are amortized O(1). Stacks model **nesting** (brackets, HTML tags, call frames), **undo**, and **deferred work** (iterative DFS).

```js run
function isValid(s) {
  const pair = { ")": "(", "]": "[", "}": "{" };
  const st = [];
  for (const c of s) {
    if (c in pair) { if (st.pop() !== pair[c]) return false; }
    else st.push(c);
  }
  return st.length === 0;
}
for (const s of ["()[]{}", "([)]", "{[]}", "(", "]"]) console.log(s, isValid(s));
```

## Monotonic stack

Keep the stack's values strictly decreasing (or increasing). When a new element breaks the order, pop. **Each popped element has just found its "next greater" element.** Each index is pushed and popped once, so the whole scan is O(n).

```text
 temps: 73 74 75 71 69 72 76 73
 at 72: stack (indices of) [75,71,69] -> pop 69 (ans 1 day), pop 71 (ans 2 days), push 72
```

## Exercise: min stack

Support `push`, `pop`, `top` and `getMin`, all O(1). Store pairs `[value, minSoFar]`.

```js exercise id=dsa-min-stack
class MinStack {
  constructor() { this.s = []; }
  push(x) {}
  pop() {}
  top() { return undefined; }
  getMin() { return undefined; }
}
const m = new MinStack();
m.push(-2); m.push(0); m.push(-3);
console.log(m.getMin());
m.pop();
console.log(m.top(), m.getMin());
m.push(-5); m.push(4);
console.log(m.getMin(), m.top());
```

```text expect id=dsa-min-stack
-3
0 -2
-5 4
```

```js solution id=dsa-min-stack
class MinStack {
  constructor() { this.s = []; }
  push(x) { const min = this.s.length ? Math.min(x, this.s[this.s.length - 1][1]) : x; this.s.push([x, min]); }
  pop() { this.s.pop(); }
  top() { return this.s[this.s.length - 1][0]; }
  getMin() { return this.s[this.s.length - 1][1]; }
}
const m = new MinStack();
m.push(-2); m.push(0); m.push(-3);
console.log(m.getMin());
m.pop();
console.log(m.top(), m.getMin());
m.push(-5); m.push(4);
console.log(m.getMin(), m.top());
```

## Exercise: daily temperatures

For each day, how many days until a warmer one? Use 0 if never. Keep a stack of indices with decreasing temperatures.

```js exercise id=dsa-daily-temps
function dailyTemperatures(t) {
  return [];
}
console.log(JSON.stringify(dailyTemperatures([73, 74, 75, 71, 69, 72, 76, 73])));
console.log(JSON.stringify(dailyTemperatures([30, 40, 50, 60])));
console.log(JSON.stringify(dailyTemperatures([60, 50, 40])));
```

```text expect id=dsa-daily-temps
[1,1,4,2,1,1,0,0]
[1,1,1,0]
[0,0,0]
```

```js solution id=dsa-daily-temps
function dailyTemperatures(t) {
  const ans = new Array(t.length).fill(0), st = [];
  for (let i = 0; i < t.length; i++) {
    while (st.length && t[st[st.length - 1]] < t[i]) { const j = st.pop(); ans[j] = i - j; }
    st.push(i);
  }
  return ans;
}
console.log(JSON.stringify(dailyTemperatures([73, 74, 75, 71, 69, 72, 76, 73])));
console.log(JSON.stringify(dailyTemperatures([30, 40, 50, 60])));
console.log(JSON.stringify(dailyTemperatures([60, 50, 40])));
```

## Exercise: largest rectangle in histogram

Keep an increasing stack of bar indices. When bar i is shorter than the top, pop the top. Its height spans from the new stack top + 1 to i − 1. Append a sentinel 0 so everything is flushed at the end. O(n).

```js exercise id=dsa-largest-rectangle
function largestRectangle(h) {
  return 0;
}
console.log(largestRectangle([2, 1, 5, 6, 2, 3]));
console.log(largestRectangle([2, 4]));
console.log(largestRectangle([6, 2, 5, 4, 5, 1, 6]));
console.log(largestRectangle([1, 1, 1, 1]));
```

```text expect id=dsa-largest-rectangle
10
4
12
4
```

```js solution id=dsa-largest-rectangle
function largestRectangle(h) {
  const st = [];
  let best = 0;
  for (let i = 0; i <= h.length; i++) {
    const cur = i === h.length ? 0 : h[i];
    while (st.length && h[st[st.length - 1]] > cur) {
      const height = h[st.pop()];
      const left = st.length ? st[st.length - 1] + 1 : 0;
      best = Math.max(best, height * (i - left));
    }
    st.push(i);
  }
  return best;
}
console.log(largestRectangle([2, 1, 5, 6, 2, 3]));
console.log(largestRectangle([2, 4]));
console.log(largestRectangle([6, 2, 5, 4, 5, 1, 6]));
console.log(largestRectangle([1, 1, 1, 1]));
```

## Interview check

**Q: Why is a monotonic stack O(n) when it has a nested while loop?**
> Each index is pushed exactly once and popped at most once, so the total pops across the whole run are at most n. The work is amortized O(1) per element.

**Q: How do you choose increasing or decreasing?**
> For the next *greater* element, keep a decreasing stack (pop when a bigger value arrives). For the next *smaller* element (as in histogram), keep an increasing stack. Strict versus non-strict comparisons decide how duplicates are handled.

**Q: Can you build a min stack without storing pairs?**
> Yes. Use a second stack that pushes x only when x ≤ the current min, and pops when the popped value equals its top. Or store `2x − min` encodings when x is a new min (the "trick" version), which is O(1) extra space but has overflow risks.

**Q: Where do stacks show up in front-end work?**
> Undo/redo (two stacks), the browser history API, parsing HTML/JSX or matching brackets in an editor, and converting recursive tree walks to iterative ones to avoid stack overflow.

**Q: Next greater element in a circular array?**
> Iterate i from 0 to 2n − 1, using `i % n`, with the same decreasing stack. Only push indices during the first pass. Still O(n).
