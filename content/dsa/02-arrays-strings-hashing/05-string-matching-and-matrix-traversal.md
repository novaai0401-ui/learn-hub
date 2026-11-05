---
title: String matching (KMP, Rabin-Karp) and matrix traversal
description: Linear-time substring search with the KMP prefix function, rolling-hash Rabin-Karp, and the spiral and rotate-in-place matrix patterns.
minutes: 18
objectives:
  - Build the KMP prefix function and search in O(n + m)
  - Implement a Rabin-Karp rolling hash and explain collisions
  - Traverse a matrix in spiral order and rotate it 90° in place
---

## Explain it like I'm 10

This lesson covers finding a word inside a long text quickly, and walking through a grid in clever orders.

**Picture it:** looking for the word "abab" in a long line of letters. The simple way restarts from scratch after every mismatch. KMP is like remembering "the last two letters I matched were 'ab', which is also how the word starts, so I can carry on from there." Rabin-Karp gives each chunk of text a number and only checks letters when the numbers match, updating the number as it slides along.

**Tiny example:** a 3 by 3 grid 1 to 9. Spiral order goes round the edge: 1, 2, 3, 6, 9, 8, 7, 4, then the centre 5. Rotating it a quarter turn clockwise puts 7, 4, 1 on the top row.

**Words to know:**
- **Naive search**: try every starting position, checking every letter.
- **KMP**: Knuth-Morris-Pratt, a linear-time search.
- **Prefix function**: for each position, the longest part that is both a start and an end of the pattern so far.
- **Rabin-Karp**: search using a rolling hash.
- **Rolling hash**: a number for a window updated in one step as it slides.
- **Matrix**: a grid of rows and columns.
- **In-place rotation**: turning the grid without a second copy.

## Why naive search is O(n·m)

Checking the pattern at every start position costs up to m comparisons per position. On text `aaaa…ab` with pattern `aaab`, every alignment matches almost fully before failing, so the work is O(n·m). `String.prototype.indexOf` in V8 uses fast heuristics (Boyer-Moore-Horspool style for longer patterns), but in interviews you are asked for a guaranteed linear algorithm.

## KMP: the prefix function

`pi[i]` is the length of the longest proper prefix of `p[0..i]` that is also a suffix of it. On a mismatch, instead of restarting, KMP falls back to `pi[k - 1]`: the longest border it already knows matches. The text pointer never moves backwards.

```text
 p  = a b a c a b a
 pi = 0 0 1 0 1 2 3        "abacaba": the border "aba" has length 3
```

Building `pi` takes O(m) amortized: k rises by at most 1 per step and every fallback lowers it, so the total falls are bounded by the total rises. Search is the same loop run over the text, so it is O(n + m) overall.

```js run
function prefixFunction(p) {
  const pi = new Array(p.length).fill(0);
  for (let i = 1, k = 0; i < p.length; i++) {
    while (k > 0 && p[i] !== p[k]) k = pi[k - 1];
    if (p[i] === p[k]) k++;
    pi[i] = k;
  }
  return pi;
}
console.log(prefixFunction("abacaba").join(" "));
console.log(prefixFunction("aabaaab").join(" "));
// A classic trick: the shortest period of s is n - pi[n-1].
const s = "abcabcabc", pi = prefixFunction(s);
console.log("period", s.length - pi[s.length - 1]);
```

## Exercise: KMP search

`kmpSearch(text, pattern)` returns every start index where the pattern occurs, including overlapping matches. Build `pi` for the pattern, then scan the text with the same fallback rule. After a full match, continue from `k = pi[m - 1]`.

```js exercise id=dsa-kmp
function prefixFunction(p) { return []; }
function kmpSearch(text, pattern) { return []; }
console.log(prefixFunction("abacaba").join(" "), "|", prefixFunction("aabaaab").join(" "));
console.log(JSON.stringify(kmpSearch("ababcabcabababd", "ababd")));
console.log(JSON.stringify(kmpSearch("aaaaa", "aa")));
console.log(JSON.stringify(kmpSearch("abc", "d")), JSON.stringify(kmpSearch("abababa", "aba")));
```

```text expect id=dsa-kmp
0 0 1 0 1 2 3 | 0 1 0 1 2 2 3
[10]
[0,1,2,3]
[] [0,2,4]
```

```js solution id=dsa-kmp
function prefixFunction(p) {
  const pi = new Array(p.length).fill(0);
  for (let i = 1, k = 0; i < p.length; i++) {
    while (k > 0 && p[i] !== p[k]) k = pi[k - 1];
    if (p[i] === p[k]) k++;
    pi[i] = k;
  }
  return pi;
}
function kmpSearch(text, pattern) {
  const m = pattern.length, pi = prefixFunction(pattern), out = [];
  if (m === 0) return out;
  for (let i = 0, k = 0; i < text.length; i++) {
    while (k > 0 && text[i] !== pattern[k]) k = pi[k - 1];
    if (text[i] === pattern[k]) k++;
    if (k === m) { out.push(i - m + 1); k = pi[m - 1]; }
  }
  return out;
}
console.log(prefixFunction("abacaba").join(" "), "|", prefixFunction("aabaaab").join(" "));
console.log(JSON.stringify(kmpSearch("ababcabcabababd", "ababd")));
console.log(JSON.stringify(kmpSearch("aaaaa", "aa")));
console.log(JSON.stringify(kmpSearch("abc", "d")), JSON.stringify(kmpSearch("abababa", "aba")));
```

## Rabin-Karp: rolling hash

Treat a window of m characters as a number in base B modulo a prime M:
`h = (c₀·B^(m−1) + c₁·B^(m−2) + … + c_(m−1)) mod M`. Sliding the window right by one is O(1):

```text
 h' = ((h - c_out * B^(m-1)) * B + c_in) mod M      (add M before taking mod to stay non-negative)
```

Equal strings always have equal hashes. Unequal strings can collide, so on a hash match you **verify** the characters. The expected time is O(n + m), and the worst case is O(n·m) when an adversary forces collisions. Use a random base, or two moduli, against that.

In JavaScript, keep every intermediate below 2⁵³: with M ≈ 10⁹ the product `h * B` can reach 10¹¹·B, which is safe for B up to a few thousand, but `h * h` would not be. Use `BigInt` or a smaller M if you need bigger products.

Rabin-Karp shines when you compare **many** windows at once: repeated substrings, plagiarism detection, or "longest duplicate substring" (binary search on the length plus a hash set of windows).

## Exercise: Rabin-Karp and repeated DNA sequences

1. `rabinKarp(text, pattern)` returns all match indices, with base 256 and modulus 1,000,000,007, verifying each hash hit.
2. `repeatedDna(s)` returns every 10-letter sequence that occurs more than once, in the order the repeat is first seen. Map A, C, G, T to 0–3 and roll a base-4 hash over 10 letters. 4¹⁰ ≈ 10⁶, so this hash is exact and needs no verification.

```js exercise id=dsa-rabin-karp
function rabinKarp(text, pattern) { return []; }
function repeatedDna(s) { return []; }
console.log(JSON.stringify(rabinKarp("abracadabra", "abra")), JSON.stringify(rabinKarp("aaaa", "aa")), JSON.stringify(rabinKarp("abc", "abcd")));
console.log(JSON.stringify(repeatedDna("AAAAACCCCCAAAAACCCCCCAAAAAGGGTTT")));
console.log(JSON.stringify(repeatedDna("AAAAAAAAAAAAA")), JSON.stringify(repeatedDna("ACGT")));
```

```text expect id=dsa-rabin-karp
[0,7] [0,1,2] []
["AAAAACCCCC","CCCCCAAAAA"]
["AAAAAAAAAA"] []
```

```js solution id=dsa-rabin-karp
function rabinKarp(text, pattern) {
  const n = text.length, m = pattern.length, B = 256, M = 1000000007, out = [];
  if (m === 0 || m > n) return out;
  let hp = 0, ht = 0, pow = 1;
  for (let i = 0; i < m - 1; i++) pow = (pow * B) % M;
  for (let i = 0; i < m; i++) {
    hp = (hp * B + pattern.charCodeAt(i)) % M;
    ht = (ht * B + text.charCodeAt(i)) % M;
  }
  for (let i = 0; ; i++) {
    if (ht === hp && text.startsWith(pattern, i)) out.push(i);
    if (i + m >= n) break;
    ht = (ht - ((text.charCodeAt(i) * pow) % M) + M) % M;
    ht = (ht * B + text.charCodeAt(i + m)) % M;
  }
  return out;
}
function repeatedDna(s) {
  const L = 10, code = { A: 0, C: 1, G: 2, T: 3 }, top = 4 ** (L - 1);
  const seen = new Set(), added = new Set(), out = [];
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    if (i >= L) h -= code[s[i - L]] * top;
    h = h * 4 + code[s[i]];
    if (i >= L - 1) {
      if (seen.has(h) && !added.has(h)) { added.add(h); out.push(s.slice(i - L + 1, i + 1)); }
      seen.add(h);
    }
  }
  return out;
}
console.log(JSON.stringify(rabinKarp("abracadabra", "abra")), JSON.stringify(rabinKarp("aaaa", "aa")), JSON.stringify(rabinKarp("abc", "abcd")));
console.log(JSON.stringify(repeatedDna("AAAAACCCCCAAAAACCCCCCAAAAAGGGTTT")));
console.log(JSON.stringify(repeatedDna("AAAAAAAAAAAAA")), JSON.stringify(repeatedDna("ACGT")));
```

## Matrix traversal

Two patterns come up constantly.

**Spiral order.** Keep four boundaries `top, bottom, left, right`. Walk the top row left to right, then the right column down, then (if a row remains) the bottom row right to left, then (if a column remains) the left column up, shrinking the matching boundary after each side. The two "if remains" checks are where most bugs live: without them a single middle row or column is printed twice.

**Rotate 90° clockwise in place.** Transpose (swap `m[i][j]` with `m[j][i]` for j > i), then reverse each row. For counter-clockwise, transpose and then reverse each column, or reverse the rows first and then transpose. O(n²) time, O(1) extra space, square matrices only.

```text
 1 2 3     transpose    1 4 7    reverse rows    7 4 1
 4 5 6    ----------->  2 5 8   ------------->   8 5 2
 7 8 9                  3 6 9                    9 6 3
```

```js run
// Diagonal traversal: cells on the same anti-diagonal share r + c.
const m = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const diags = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) (diags[r + c] ||= []).push(m[r][c]);
console.log(JSON.stringify(diags));
```

## Exercise: spiral order and rotate in place

`spiralOrder(m)` returns the elements in clockwise spiral order, for any rectangular matrix. `rotate(m)` rotates a square matrix 90° clockwise in place and returns it.

```js exercise id=dsa-matrix-traversal
function spiralOrder(m) { return []; }
function rotate(m) { return m; }
console.log(JSON.stringify(spiralOrder([[1, 2, 3], [4, 5, 6], [7, 8, 9]])));
console.log(JSON.stringify(spiralOrder([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]])));
console.log(JSON.stringify(spiralOrder([[1], [2], [3]])), JSON.stringify(spiralOrder([[1, 2, 3]])), JSON.stringify(spiralOrder([])));
console.log(JSON.stringify(rotate([[1, 2, 3], [4, 5, 6], [7, 8, 9]])), JSON.stringify(rotate([[1, 2], [3, 4]])), JSON.stringify(rotate([[5]])));
```

```text expect id=dsa-matrix-traversal
[1,2,3,6,9,8,7,4,5]
[1,2,3,4,8,12,11,10,9,5,6,7]
[1,2,3] [1,2,3] []
[[7,4,1],[8,5,2],[9,6,3]] [[3,1],[4,2]] [[5]]
```

```js solution id=dsa-matrix-traversal
function spiralOrder(m) {
  const out = [];
  if (!m.length) return out;
  let top = 0, bottom = m.length - 1, left = 0, right = m[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(m[top][c]);
    top++;
    for (let r = top; r <= bottom; r++) out.push(m[r][right]);
    right--;
    if (top <= bottom) { for (let c = right; c >= left; c--) out.push(m[bottom][c]); bottom--; }
    if (left <= right) { for (let r = bottom; r >= top; r--) out.push(m[r][left]); left++; }
  }
  return out;
}
function rotate(m) {
  const n = m.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) [m[i][j], m[j][i]] = [m[j][i], m[i][j]];
  for (const row of m) row.reverse();
  return m;
}
console.log(JSON.stringify(spiralOrder([[1, 2, 3], [4, 5, 6], [7, 8, 9]])));
console.log(JSON.stringify(spiralOrder([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]])));
console.log(JSON.stringify(spiralOrder([[1], [2], [3]])), JSON.stringify(spiralOrder([[1, 2, 3]])), JSON.stringify(spiralOrder([])));
console.log(JSON.stringify(rotate([[1, 2, 3], [4, 5, 6], [7, 8, 9]])), JSON.stringify(rotate([[1, 2], [3, 4]])), JSON.stringify(rotate([[5]])));
```

## Interview check

**Q: Why is KMP linear even though it has a `while` inside the `for`?**
> `k` increases by at most 1 per character, and every iteration of the inner `while` decreases it. It can never fall below 0, so the total number of fallbacks over the whole run is at most the number of increments, which is at most n. Building `pi` is O(m) by the same argument, giving O(n + m).

**Q: KMP or Rabin-Karp?**
> KMP is deterministic O(n + m) worst case for one pattern. Rabin-Karp is O(n + m) expected and easy to extend to many patterns of the same length, or to compare all windows (duplicates, longest repeated substring). Its worst case is O(n·m) with collisions, so verify matches and randomise the base. For many patterns of different lengths use Aho-Corasick.

**Q: How do you avoid negative values and overflow in a rolling hash in JavaScript?**
> After subtracting the outgoing character, add M before taking `% M`, because JavaScript's `%` keeps the sign of the dividend. Keep every product below 2⁵³ (about 9·10¹⁵), for example M ≈ 10⁹ with a small base, or switch to `BigInt` or double hashing with two smaller moduli.

**Q: What does the prefix function give you besides search?**
> The shortest period of a string (n − pi[n−1], valid as a full period when it divides n), the number of occurrences of each prefix, and the shortest palindrome by adding characters in front (run it on `s + "#" + reverse(s)`).

**Q: How would you rotate a non-square matrix?**
> In place is not possible, because the shape changes from R×C to C×R. Allocate a new C×R matrix and set `out[c][R - 1 - r] = m[r][c]`. For square matrices, transpose and reverse each row, or rotate the four cells of each ring in a cycle.
