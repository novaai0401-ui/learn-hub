---
title: Performance and complexity
description: Big-O of built-in operations, choosing Set/Map over arrays, hidden classes and inline caches, and measuring before optimizing.
minutes: 12
objectives:
  - State the complexity of common array, string, Set and Map operations
  - Replace accidental O(n^2) code with hashing
  - Explain hidden classes, inline caches and what deoptimizes code
---

## Explain it like I'm 10

Some code gets slow when data grows. Big-O is a way to describe how the work grows as the input grows: does doubling the list double the work, or make it four times bigger? Choosing the right tool, like a Set instead of a list for lookups, can turn slow code fast. JavaScript engines also have their own tricks that work best when objects keep a consistent shape.

Think of finding a friend's name. Reading every page of a messy notebook takes longer the more names there are. A phone book index lets you jump straight to the name.

Example: checking whether each of 1,000 numbers is in another list of 1,000 by scanning takes about a million steps. Putting the second list in a Set first takes about 2,000.

**Words to know**
- **Time complexity (Big-O)**: how the amount of work grows with input size, like O(n) or O(n^2).
- **Hashing**: using a key to jump straight to a stored value, as Set and Map do.
- **V8**: the JavaScript engine in Chrome and Node.
- **Hidden class**: the engine's internal record of an object's shape.
- **Inline cache**: the engine remembering where a property was last time to find it faster.

## Cost of common operations

| Operation | Cost |
|---|---|
| `arr[i]`, `push`, `pop` | O(1) amortized |
| `shift`, `unshift`, `splice` in the middle | O(n) (re-index) |
| `includes`, `indexOf`, `find` | O(n) |
| `sort` | O(n log n) |
| `Set.has/add`, `Map.get/set/delete` | O(1) average |
| `{...obj}`, `[...arr]`, `Object.keys` | O(n) |
| string `+` in a loop | ~O(1) amortized (ropes), `join` also fine |

The usual interview bug: `includes` or `find` inside a loop, or spreading the accumulator in `reduce` — both quietly O(n²).

```js run
const a = Array.from({ length: 3000 }, (_, i) => i);
const b = Array.from({ length: 3000 }, (_, i) => i * 2);
let t = performance.now();
const slow = a.filter(x => b.includes(x));
const slowMs = performance.now() - t;
t = performance.now();
const bSet = new Set(b);
const fast = a.filter(x => bSet.has(x));
const fastMs = performance.now() - t;
console.log(`${slow.length === fast.length} set is faster: ${fastMs < slowMs}`);
```

## How V8 makes objects fast

* **Hidden classes (shapes)**: objects created with the same properties in the same order share a shape, so property offsets are known.
* **Inline caches**: a property access site remembers the shape it saw. Monomorphic (one shape) is fastest; megamorphic (many shapes) falls back to slow lookups.
* **Deopts**: adding properties in different orders, `delete obj.prop`, changing a field's type (int to string), or very polymorphic call sites push JIT-compiled code back to the interpreter.

```js
// Prefer: initialize all fields in the constructor, same order, stable types
class Point { constructor(x, y) { this.x = x; this.y = y; } }
// Avoid on hot paths: delete p.x; p.z = "sometimes"; arrays mixing numbers and objects
```

## Measure first

Use the Performance panel (long tasks, flame charts), `performance.mark/measure`, Lighthouse/Web Vitals (LCP, INP, CLS) and React Profiler. In front-end apps the big wins are usually: less JS shipped (code splitting), fewer re-renders, virtualization of long lists, avoiding layout thrashing, and moving CPU work off the main thread (Web Workers).

## Exercise: two-sum in O(n)

Return the indexes `[i, j]` (i < j) of the two numbers that add to `target`, or `null`. One pass with a `Map`.

```js exercise id=two-sum
function twoSum(nums, target) {
  // TODO
  return null;
}
console.log(JSON.stringify(twoSum([2, 7, 11, 15], 9)));
console.log(JSON.stringify(twoSum([3, 2, 4], 6)));
console.log(JSON.stringify(twoSum([1, 2], 10)));
```

```text expect id=two-sum
[0,1]
[1,2]
null
```

```js solution id=two-sum
function twoSum(nums, target) {
  const seen = new Map();          // value -> index
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return null;
}
console.log(JSON.stringify(twoSum([2, 7, 11, 15], 9)));
console.log(JSON.stringify(twoSum([3, 2, 4], 6)));
console.log(JSON.stringify(twoSum([1, 2], 10)));
```

## Exercise: dedupe and index in linear time

`uniqueBy(items, key)` keeps the first item per key value in order; `indexBy(items, key)` returns an object from key to item. Both must be O(n): no `findIndex`/`includes` in the loop and no spreading the accumulator.

```js exercise id=linear-dedupe
function uniqueBy(items, key) { /* TODO */ return items; }
function indexBy(items, key) { /* TODO */ return {}; }
const rows = [{ id: 1, v: "a" }, { id: 2, v: "b" }, { id: 1, v: "c" }, { id: 3, v: "d" }];
console.log(uniqueBy(rows, "id").map(r => r.v).join(""));
console.log(JSON.stringify(indexBy(rows, "v")));
```

```text expect id=linear-dedupe
abd
{"a":{"id":1,"v":"a"},"b":{"id":2,"v":"b"},"c":{"id":1,"v":"c"},"d":{"id":3,"v":"d"}}
```

```js solution id=linear-dedupe
function uniqueBy(items, key) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (seen.has(item[key])) continue;
    seen.add(item[key]);
    out.push(item);
  }
  return out;
}
function indexBy(items, key) {
  const out = {};
  for (const item of items) out[item[key]] = item;
  return out;
}
const rows = [{ id: 1, v: "a" }, { id: 2, v: "b" }, { id: 1, v: "c" }, { id: 3, v: "d" }];
console.log(uniqueBy(rows, "id").map(r => r.v).join(""));
console.log(JSON.stringify(indexBy(rows, "v")));
```

## Interview check

**Q: Why is `arr.shift()` slower than `arr.pop()`?**
> Removing the first element requires shifting every remaining element's index: O(n). `pop` touches only the end. Use an index pointer or a deque for queues.

**Q: What are hidden classes?**
> V8's internal shapes describing an object's property layout. Objects built the same way share one, enabling fast fixed-offset property access and inline caching. Adding/deleting properties inconsistently creates many shapes and slows access.

**Q: How do you find a front-end performance problem?**
> Reproduce, then measure: Performance panel for long tasks and layout, React Profiler for wasted renders, Lighthouse/Web Vitals for user-facing metrics, bundle analyzer for JS size. Optimize the measured bottleneck, then re-measure.

**Q: Is `{...acc, [k]: v}` inside `reduce` a problem?**
> Yes for large inputs: each step copies all previous keys, giving O(n²) time and lots of garbage. Mutate a local accumulator instead; it is not observable outside the reduce.
