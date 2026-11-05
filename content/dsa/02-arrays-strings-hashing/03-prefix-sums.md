---
title: Prefix sums and products
description: O(1) range queries, subarray sum equals k with a hash map, 2D prefix sums, and product of array except self.
minutes: 13
objectives:
  - Build prefix arrays and answer range sums in O(1)
  - Combine prefix sums with a hash map to count subarrays
  - Solve product-except-self without division in O(1) extra space
---

## Explain it like I'm 10

A prefix sum is a running total. Once you have it, you can find the total of any stretch of the list instantly by subtracting two running totals.

**Picture it:** a long road with mile markers that show the total distance from the start. To know the distance from marker 3 to marker 7, you subtract the two numbers. You do not need to walk it.

**Tiny example:** list [3, 1, 4, 2]. Running totals: 0, 3, 4, 8, 10. The sum of items 2 to 4 (1, 4, 2) is 10 minus 3 = 7.

Combined with a map that counts how often each running total has appeared, you can count how many stretches add up to a target in one pass. The same idea works on a grid, and with multiplication to get "product of everything except me" without dividing.

**Words to know:**
- **Prefix sum**: the sum of all items up to a position.
- **Range query**: asking for the total of a stretch.
- **Subarray**: a contiguous piece of an array.
- **Hash map**: a fast lookup table from keys to values.
- **2D prefix sum**: running totals over rows and columns for rectangle sums.
- **Prefix product**: a running product, used left and right of each item.

## The idea

`P[i]` is the sum of the first i elements, with `P[0] = 0`. Then `sum(a[l..r]) = P[r+1] - P[l]`. Building it costs O(n). After that, each query is O(1).

```js run
const a = [3, -1, 4, 1, 5, -9, 2];
const P = [0];
for (const x of a) P.push(P[P.length - 1] + x);
const rangeSum = (l, r) => P[r + 1] - P[l];
console.log(P.join(","));
console.log(rangeSum(0, 2), rangeSum(2, 4), rangeSum(5, 6));
```

### 2D prefix sums

`S[i+1][j+1] = grid[i][j] + S[i][j+1] + S[i+1][j] - S[i][j]`. Any rectangle sum is then four lookups (inclusion-exclusion), O(1).

```js run
const g = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const S = Array.from({ length: 4 }, () => new Array(4).fill(0));
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
  S[i + 1][j + 1] = g[i][j] + S[i][j + 1] + S[i + 1][j] - S[i][j];
const rect = (r1, c1, r2, c2) => S[r2 + 1][c2 + 1] - S[r1][c2 + 1] - S[r2 + 1][c1] + S[r1][c1];
console.log(rect(0, 0, 2, 2), rect(1, 1, 2, 2), rect(0, 1, 1, 2));
```

## Prefix sum + hash map

A subarray `(l, r]` sums to k exactly when `P[r] - P[l] = k`, that is when `P[l] = P[r] - k`. Scan left to right, counting how many earlier prefixes equal `current - k`. This works **with negative numbers**, where a sliding window fails. O(n) time, O(n) space.

## Exercise: subarray sum equals k

Count the contiguous subarrays summing to k. Seed the map with `{0: 1}` so that subarrays starting at index 0 are counted.

```js exercise id=dsa-subarray-sum-k
function subarraySum(nums, k) {
  return 0;
}
console.log(subarraySum([1, 1, 1], 2));
console.log(subarraySum([1, 2, 3], 3));
console.log(subarraySum([1, -1, 0], 0));
console.log(subarraySum([3, 4, 7, 2, -3, 1, 4, 2], 7));
```

```text expect id=dsa-subarray-sum-k
2
2
3
4
```

```js solution id=dsa-subarray-sum-k
function subarraySum(nums, k) {
  const seen = new Map([[0, 1]]);
  let sum = 0, count = 0;
  for (const x of nums) {
    sum += x;
    count += seen.get(sum - k) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
  }
  return count;
}
console.log(subarraySum([1, 1, 1], 2));
console.log(subarraySum([1, 2, 3], 3));
console.log(subarraySum([1, -1, 0], 0));
console.log(subarraySum([3, 4, 7, 2, -3, 1, 4, 2], 7));
```

## Exercise: product of array except self

Return `out[i]` equal to the product of all elements except `a[i]`, without division, in O(n) time. Write prefix products into `out` going left to right, then multiply by a running suffix product going right to left. That leaves O(1) extra space besides the output.

```js exercise id=dsa-product-except-self
function productExceptSelf(a) {
  return [];
}
console.log(JSON.stringify(productExceptSelf([1, 2, 3, 4])));
console.log(JSON.stringify(productExceptSelf([-1, 1, 0, -3, 3])));
console.log(JSON.stringify(productExceptSelf([2, 3])));
```

```text expect id=dsa-product-except-self
[24,12,8,6]
[0,0,9,0,0]
[3,2]
```

```js solution id=dsa-product-except-self
function productExceptSelf(a) {
  const n = a.length, out = new Array(n).fill(1);
  for (let i = 1; i < n; i++) out[i] = out[i - 1] * a[i - 1];
  let suffix = 1;
  for (let i = n - 1; i >= 0; i--) { out[i] *= suffix; suffix *= a[i]; }
  return out.map((v) => (Object.is(v, -0) ? 0 : v));
}
console.log(JSON.stringify(productExceptSelf([1, 2, 3, 4])));
console.log(JSON.stringify(productExceptSelf([-1, 1, 0, -3, 3])));
console.log(JSON.stringify(productExceptSelf([2, 3])));
```

> JavaScript gotcha: multiplying by zero can produce `-0`. `JSON.stringify(-0)` prints `0`, but `Object.is(-0, 0)` is false, and some test harnesses compare with `Object.is`.

## Complexity

| Technique | Build | Query |
|---|---|---|
| 1D prefix | O(n) time, O(n) space | O(1) |
| 2D prefix | O(R·C) | O(1) per rectangle |
| Prefix + hash map | O(n) time, O(n) space | (single pass) |
| Product except self | O(n) time, O(1) extra | — |

## Interview check

**Q: Why does the hash map start with `{0: 1}`?**
> It represents the empty prefix before index 0. Without it, a subarray starting at index 0 whose sum is exactly k is never counted.

**Q: Why can't a sliding window solve subarray-sum-equals-k?**
> With negatives, adding an element can lower the sum, so validity is not monotonic and you cannot know whether to shrink or grow. Prefix differences don't care about sign.

**Q: How do you support range sums under point updates?**
> A prefix array needs O(n) per update. Use a Fenwick tree (binary indexed tree) or a segment tree, which give O(log n) for both update and query.

**Q: Product-except-self, but division is allowed. What breaks?**
> Zeros. With one zero, every position except the zero's gets 0. With two or more zeros, everything is 0. You must count zeros separately, which is why the prefix/suffix approach is preferred.

**Q: What overflow risks exist in JavaScript prefix sums?**
> Numbers are IEEE-754 doubles, exact only up to 2⁵³ − 1 (`Number.MAX_SAFE_INTEGER`). Large sums or products lose precision silently. Use `BigInt` when the bounds exceed that.
