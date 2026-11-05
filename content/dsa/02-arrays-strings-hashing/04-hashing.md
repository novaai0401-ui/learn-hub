---
title: Hashing
description: How hash tables work, collisions and load factor, Map vs plain objects in JavaScript, and the frequency-count and grouping patterns.
minutes: 15
objectives:
  - Explain hashing, collisions, load factor and resizing
  - Choose between Map, Set and plain objects in JavaScript
  - Solve Two Sum, anagram grouping and longest consecutive sequence in O(n)
---

## Explain it like I'm 10

A hash table lets you store and find things by a key almost instantly. It does this by turning the key into a number that says which slot to look in.

**Picture it:** a cloakroom. You hand over your coat and get ticket number 42; later, the attendant goes straight to hook 42. Sometimes two coats get the same hook number, and the attendant hangs them together and checks both. If too many coats pile up, the cloakroom gets more hooks.

**Tiny example:** Two Sum: numbers [2, 7, 11], target 9. See 2, remember "I need 7". See 7, the table says 7 is wanted, so 2 and 7 is the answer, in one pass.

Grouping words that are anagrams works the same way: sort each word's letters to make a key, so "tea" and "eat" both become "aet".

**Words to know:**
- **Hash function**: turns a key into a slot number.
- **Bucket / slot**: a place in the table.
- **Collision**: two keys landing in the same slot.
- **Load factor**: how full the table is; when high, it resizes.
- **Map**: JavaScript's built-in hash table, safe for any key type and keeping insertion order.
- **Frequency count**: counting how often each value appears.

## How a hash table works

A hash function maps a key to an integer, and `index = hash % capacity` picks a bucket. Two keys can land in the same bucket, which is a **collision**. There are two strategies:

- **Separate chaining**: each bucket holds a list.
- **Open addressing**: probe for the next free slot (linear, quadratic, double hashing).

The **load factor** α is entries divided by capacity. As α grows, chains or probe sequences lengthen, so tables resize (often at α ≈ 0.75), rehashing everything in O(n). That cost is amortized O(1) per insert.

Average-case get/set/delete is O(1). The **worst case is O(n)** when every key collides. Attackers can force that with crafted keys (**hash flooding**), which is why runtimes use seeded hashes. V8 seeds its string hash per process.

```js run
// A toy chained hash map, to show the mechanism.
class ChainedMap {
  constructor(cap = 4) { this.buckets = Array.from({ length: cap }, () => []); this.size = 0; }
  hash(key) { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  set(k, v) {
    const b = this.buckets[this.hash(k) % this.buckets.length];
    const e = b.find((e) => e[0] === k);
    if (e) e[1] = v; else { b.push([k, v]); this.size++; }
    if (this.size / this.buckets.length > 0.75) this.resize();
  }
  get(k) { const e = this.buckets[this.hash(k) % this.buckets.length].find((e) => e[0] === k); return e?.[1]; }
  resize() {
    const old = this.buckets.flat();
    this.buckets = Array.from({ length: this.buckets.length * 2 }, () => []); this.size = 0;
    for (const [k, v] of old) this.set(k, v);
  }
}
const m = new ChainedMap();
for (const w of ["ant", "bee", "cat", "dog", "eel", "fox"]) m.set(w, w.length);
console.log(m.get("dog"), m.get("yak"), "capacity", m.buckets.length, "size", m.size);
```

## Map vs object in JavaScript

| | `Map` | plain `{}` |
|---|---|---|
| Key types | any value (objects by identity) | strings and symbols only (numbers become strings) |
| Order | insertion order, guaranteed | integer-like keys first in ascending order, then strings in insertion order |
| Size | `.size`, O(1) | `Object.keys(o).length`, O(n) |
| Prototype keys | none | `"constructor"`, `"__proto__"` pitfalls unless you use `Object.create(null)` |
| Frequent add/delete | optimised | can fall off V8 fast properties into dictionary mode |

In interviews, default to `Map` and `Set`. A `Set` gives O(1) average membership.

## Exercise: Two Sum

Return the indices `[i, j]`, with i < j, of the two numbers that sum to the target. In one pass, check whether `target - x` has been seen, then record x. O(n) time, O(n) space.

```js exercise id=dsa-two-sum
function twoSum(nums, target) {
  return [];
}
console.log(JSON.stringify(twoSum([2, 7, 11, 15], 9)));
console.log(JSON.stringify(twoSum([3, 2, 4], 6)));
console.log(JSON.stringify(twoSum([3, 3], 6)));
console.log(JSON.stringify(twoSum([1, 5, -2, 8], 6)));
```

```text expect id=dsa-two-sum
[0,1]
[1,2]
[0,1]
[0,1]
```

```js solution id=dsa-two-sum
function twoSum(nums, target) {
  const idx = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (idx.has(need)) return [idx.get(need), i];
    idx.set(nums[i], i);
  }
  return [];
}
console.log(JSON.stringify(twoSum([2, 7, 11, 15], 9)));
console.log(JSON.stringify(twoSum([3, 2, 4], 6)));
console.log(JSON.stringify(twoSum([3, 3], 6)));
console.log(JSON.stringify(twoSum([1, 5, -2, 8], 6)));
```

## Exercise: group anagrams

Group the words that are anagrams of each other. For the key, use a 26-count signature (O(k) per word) instead of a sorted string (O(k log k)). Output each group in input order, with the groups ordered by first appearance.

```js exercise id=dsa-group-anagrams
function groupAnagrams(words) {
  return [];
}
console.log(JSON.stringify(groupAnagrams(["eat", "tea", "tan", "ate", "nat", "bat"])));
console.log(JSON.stringify(groupAnagrams([""])));
console.log(JSON.stringify(groupAnagrams(["ab", "ba", "abc", "cab", "b"])));
```

```text expect id=dsa-group-anagrams
[["eat","tea","ate"],["tan","nat"],["bat"]]
[[""]]
[["ab","ba"],["abc","cab"],["b"]]
```

```js solution id=dsa-group-anagrams
function groupAnagrams(words) {
  const groups = new Map();
  for (const w of words) {
    const counts = new Array(26).fill(0);
    for (const c of w) counts[c.charCodeAt(0) - 97]++;
    const key = counts.join("#");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()];
}
console.log(JSON.stringify(groupAnagrams(["eat", "tea", "tan", "ate", "nat", "bat"])));
console.log(JSON.stringify(groupAnagrams([""])));
console.log(JSON.stringify(groupAnagrams(["ab", "ba", "abc", "cab", "b"])));
```

## Exercise: longest consecutive sequence

Return the length of the longest run of consecutive integers, in O(n). Put everything in a Set, and only start counting from numbers `x` where `x - 1` is absent. Each number is then visited at most twice.

```js exercise id=dsa-longest-consecutive
function longestConsecutive(nums) {
  return 0;
}
console.log(longestConsecutive([100, 4, 200, 1, 3, 2]));
console.log(longestConsecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]));
console.log(longestConsecutive([]));
console.log(longestConsecutive([1, 2, 0, 1]));
```

```text expect id=dsa-longest-consecutive
4
9
0
3
```

```js solution id=dsa-longest-consecutive
function longestConsecutive(nums) {
  const s = new Set(nums);
  let best = 0;
  for (const x of s) {
    if (s.has(x - 1)) continue;
    let len = 1;
    while (s.has(x + len)) len++;
    best = Math.max(best, len);
  }
  return best;
}
console.log(longestConsecutive([100, 4, 200, 1, 3, 2]));
console.log(longestConsecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]));
console.log(longestConsecutive([]));
console.log(longestConsecutive([1, 2, 0, 1]));
```

## Interview check

**Q: What is the worst case of a hash map lookup, and when does it happen?**
> O(n), when all keys collide into one bucket or probe chain. It happens with a poor hash or adversarial input (hash flooding). Java 8+ HashMap mitigates this by turning long chains into red-black trees, giving O(log n).

**Q: Why does `Object.keys` order surprise people?**
> Integer-like keys ("1", "10") come first in ascending numeric order, then string keys in insertion order. A `Map` always preserves insertion order.

**Q: How would you use an object as a Map key?**
> A `Map` keys objects by identity (reference). Two structurally equal objects are different keys. For value semantics, serialise to a canonical string key, or use a nested Map.

**Q: Why is longest-consecutive O(n) despite the inner while loop?**
> The inner loop only runs from sequence starts, and each number belongs to exactly one sequence. The total inner iterations across all starts are at most n.

**Q: What does WeakMap give you?**
> Object-only keys that are held weakly, so entries vanish once the key is unreachable. It is not iterable and has no size. It suits metadata caches keyed by DOM nodes or objects without leaking memory.
