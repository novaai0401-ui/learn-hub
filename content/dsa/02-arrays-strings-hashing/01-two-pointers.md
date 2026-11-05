---
title: Two pointers
description: Opposite-end and same-direction pointers for sorted pairs, 3Sum, container with most water, and in-place compaction.
minutes: 14
objectives:
  - Recognise when sortedness or symmetry allows two pointers
  - Solve pair-sum, 3Sum and container-with-most-water in O(n) or O(n²)
  - Compact arrays in place with read/write pointers
---

## Explain it like I'm 10

Two pointers means keeping two positions in a list and moving them cleverly, instead of comparing every pair. It turns many slow problems into fast ones.

**Picture it:** a row of children sorted by height. You want two whose heights add up to exactly 2 metres. Put one finger on the shortest and one on the tallest. Too short together? Move the left finger up to someone taller. Too tall? Move the right finger down. You never need to go back.

**Tiny example:** sorted [1, 3, 4, 6, 9], target 10. Start 1 and 9: 10, found in one step. Target 7: 1+9 is 10, too big, move right to 6; 1+6 is 7, found.

The other shape is two fingers moving the same way, a slow one marking where to write and a fast one reading ahead, used to remove zeros in place.

**Words to know:**
- **Pointer**: here, just an index into the array.
- **Opposite-end pointers**: start at both ends and move inward.
- **Same-direction pointers**: a slow writer and a fast reader.
- **In-place**: changing the array without making a copy.
- **3Sum**: find all triples that add to zero, by fixing one and using two pointers.
- **Sorted input**: needed for the opposite-end trick to be safe.

## Two shapes

```text
 opposite ends (sorted input, palindromes)   same direction (read/write, fast/slow)
   L ->                    <- R                 W   R ->
  [1, 2, 4, 7, 11, 15]                         [0, 0, 1, 1, 2]
```

**Opposite ends.** On a sorted array, if `a[L] + a[R]` is too small, the only move that can help is `L++`. If it is too big, `R--`. Each step discards one candidate forever, so the scan is O(n) instead of O(n²) pairs.

**Same direction.** A *read* pointer scans every element and a *write* pointer marks where the next kept element goes. This gives O(n) time and O(1) space, in place.

```js run
function pairSumSorted(a, target) {
  let L = 0, R = a.length - 1;
  while (L < R) {
    const s = a[L] + a[R];
    if (s === target) return [L, R];
    if (s < target) L++; else R--;
  }
  return null;
}
console.log(pairSumSorted([1, 2, 4, 7, 11, 15], 15)); // [2, 4]... indices of 4 and 11
console.log(pairSumSorted([1, 2, 3], 100));

function isPalindrome(s) {
  s = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (let i = 0, j = s.length - 1; i < j; i++, j--) if (s[i] !== s[j]) return false;
  return true;
}
console.log(isPalindrome("A man, a plan, a canal: Panama"), isPalindrome("race a car"));
```

## Why the pointer moves are safe

Container with most water: the area is `min(h[L], h[R]) * (R - L)`. Move the **shorter** wall. Keeping the shorter wall and moving the taller one can only shrink the width, while the height stays capped by the short wall. So no discarded pair could have been better. Interviewers want this exchange-style justification, not just the code.

## Exercise: 3Sum

Return all unique triplets that sum to 0. Each triplet should be sorted ascending, and the list sorted lexicographically. Approach: sort, then fix `i`, run two pointers on the rest, and skip duplicates. O(n²) time, and O(1) extra space beyond the output and the sort.

```js exercise id=dsa-three-sum
function threeSum(nums) {
  // TODO
  return [];
}
console.log(JSON.stringify(threeSum([-1, 0, 1, 2, -1, -4])));
console.log(JSON.stringify(threeSum([0, 0, 0, 0])));
console.log(JSON.stringify(threeSum([1, 2, -2, -1])));
console.log(JSON.stringify(threeSum([-2, 0, 1, 1, 2])));
```

```text expect id=dsa-three-sum
[[-1,-1,2],[-1,0,1]]
[[0,0,0]]
[]
[[-2,0,2],[-2,1,1]]
```

```js solution id=dsa-three-sum
function threeSum(nums) {
  const a = [...nums].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < a.length - 2; i++) {
    if (a[i] > 0) break;
    if (i > 0 && a[i] === a[i - 1]) continue;
    let L = i + 1, R = a.length - 1;
    while (L < R) {
      const s = a[i] + a[L] + a[R];
      if (s === 0) {
        out.push([a[i], a[L], a[R]]);
        while (L < R && a[L] === a[L + 1]) L++;
        while (L < R && a[R] === a[R - 1]) R--;
        L++; R--;
      } else if (s < 0) L++;
      else R--;
    }
  }
  return out;
}
console.log(JSON.stringify(threeSum([-1, 0, 1, 2, -1, -4])));
console.log(JSON.stringify(threeSum([0, 0, 0, 0])));
console.log(JSON.stringify(threeSum([1, 2, -2, -1])));
console.log(JSON.stringify(threeSum([-2, 0, 1, 1, 2])));
```

## Exercise: container with most water

Return the maximum area.

```js exercise id=dsa-container-water
function maxArea(h) {
  return 0;
}
console.log(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7]));
console.log(maxArea([1, 1]));
console.log(maxArea([4, 3, 2, 1, 4]));
console.log(maxArea([1, 2, 1]));
```

```text expect id=dsa-container-water
49
1
16
2
```

```js solution id=dsa-container-water
function maxArea(h) {
  let L = 0, R = h.length - 1, best = 0;
  while (L < R) {
    best = Math.max(best, Math.min(h[L], h[R]) * (R - L));
    if (h[L] < h[R]) L++; else R--;
  }
  return best;
}
console.log(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7]));
console.log(maxArea([1, 1]));
console.log(maxArea([4, 3, 2, 1, 4]));
console.log(maxArea([1, 2, 1]));
```

## Exercise: move zeroes in place

Move all zeros to the end while keeping the order of the non-zeros. Mutate the array, use O(1) extra space, and return it.

```js exercise id=dsa-move-zeroes
function moveZeroes(a) {
  return a;
}
console.log(JSON.stringify(moveZeroes([0, 1, 0, 3, 12])));
console.log(JSON.stringify(moveZeroes([0])));
console.log(JSON.stringify(moveZeroes([1, 2, 3])));
console.log(JSON.stringify(moveZeroes([0, 0, 1])));
```

```text expect id=dsa-move-zeroes
[1,3,12,0,0]
[0]
[1,2,3]
[1,0,0]
```

```js solution id=dsa-move-zeroes
function moveZeroes(a) {
  let w = 0;
  for (let r = 0; r < a.length; r++) if (a[r] !== 0) a[w++] = a[r];
  while (w < a.length) a[w++] = 0;
  return a;
}
console.log(JSON.stringify(moveZeroes([0, 1, 0, 3, 12])));
console.log(JSON.stringify(moveZeroes([0])));
console.log(JSON.stringify(moveZeroes([1, 2, 3])));
console.log(JSON.stringify(moveZeroes([0, 0, 1])));
```

## Complexity

| Problem | Time | Space |
|---|---|---|
| Pair sum on sorted input | O(n) | O(1) |
| 3Sum | O(n²); the sort's O(n log n) is dominated | O(1) extra, or O(n) if you copy before sorting |
| Container with most water | O(n) | O(1) |
| Move zeroes | O(n) | O(1) |

## Interview check

**Q: Two Sum on an unsorted array: two pointers or a hash map?**
> A hash map gives O(n) time and O(n) space, and it keeps the original indices. Sorting plus two pointers is O(n log n) time and loses the indices unless you sort (value, index) pairs. Pick the hash map unless memory is the constraint.

**Q: How do you avoid duplicate triplets in 3Sum without a Set?**
> Sort, skip `i` when `a[i] === a[i-1]`, and after a hit advance L and R past equal neighbours. A Set of stringified triplets also works, but it costs O(n) extra memory and string building.

**Q: Prove that moving the shorter wall in container-with-most-water is safe.**
> Every pair (short, x) with x between the pointers has a smaller width and a height of at most the short wall's height. So none beats the current pair, and the short wall can be discarded.

**Q: Can 3Sum be done faster than O(n²)?**
> No algorithm significantly better than O(n²) is known for the general problem. It is the basis of "3SUM-hard" reductions. Say this if asked to optimise further.

**Q: What breaks two pointers?**
> Unsorted input when you need order-based moves, or a target condition that is not monotonic in the pointer moves. In that case use hashing or a sliding window.
