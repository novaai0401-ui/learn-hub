---
title: "Backtracking with constraints: combination sum, N-Queens, word search"
description: Pruning with sorted candidates, O(1) conflict checks for N-Queens, and grid backtracking with in-place visited marking.
minutes: 15
objectives:
  - Prune search early using sorted candidates and running totals
  - Use sets for O(1) constraint checks in N-Queens
  - Backtrack on a grid while marking and unmarking cells
---

## Explain it like I'm 10

Some backtracking problems have rules, like "queens must not attack each other". Checking the rules early and abandoning hopeless paths, called pruning, makes the search fast enough.

**Picture it:** a maze. You walk forward; if you hit a dead end, you go back to the last fork and try another way. Pruning is noticing a dead end from the corner, so you never walk down it. In word search on a grid, you put a chalk mark on squares you are standing on so you do not use the same square twice, and rub it off when you step back.

**Tiny example:** coins [2, 3, 5], make 8. Sorted, once a coin is too big for what is left, every bigger coin is too, so you stop looking. Answers: 2+2+2+2, 2+3+3, 3+5.

For N-Queens, keep sets of used columns and diagonals so each check is one step.

**Words to know:**
- **Constraint**: a rule a solution must obey.
- **Pruning**: cutting off branches that cannot lead to a solution.
- **Combination sum**: choosing numbers, with reuse, to hit a target.
- **N-Queens**: placing N queens on an N by N board so none attack.
- **Diagonal key**: row minus column or row plus column, identifying a diagonal.
- **Visited marking**: temporarily marking a cell as used.

## Pruning makes backtracking practical

Combination sum (candidates reusable): sort the candidates, and break the loop as soon as `candidate > remaining`. Every later candidate is bigger too.

```js run
function combinationSum(cands, target) {
  const a = [...cands].sort((x, y) => x - y), out = [], path = [];
  (function dfs(start, rem) {
    if (rem === 0) { out.push([...path]); return; }
    for (let i = start; i < a.length; i++) {
      if (a[i] > rem) break;           // prune
      path.push(a[i]); dfs(i, rem - a[i]); path.pop(); // i, not i+1: reuse allowed
    }
  })(0, target);
  return out;
}
console.log(JSON.stringify(combinationSum([2, 3, 6, 7], 7)));
console.log(JSON.stringify(combinationSum([2, 3, 5], 8)));
```

## N-Queens

Place one queen per row. A column is taken if it is in `cols`. Diagonals are identified by `r - c` (down-right) and `r + c` (down-left). Three Sets give O(1) checks, and the search is roughly O(n!) with heavy pruning.

```text
 r-c constant along "\"     r+c constant along "/"
  . Q . .                    n=4 solutions:
  . . . Q                    .Q.. / ...Q / Q... / ..Q.
  Q . . .                    ..Q. / Q... / ...Q / .Q..
  . . Q .
```

## Exercise: N-Queens count and first board

Return `{ count, first }`, where `first` is the first solution found (trying the columns left to right), as an array of row strings.

```js exercise id=dsa-n-queens
function nQueens(n) {
  return { count: 0, first: null };
}
for (const n of [1, 4, 5, 8]) { const r = nQueens(n); console.log(n, r.count, r.first ? r.first.join("/") : "-"); }
console.log(nQueens(3).count);
```

```text expect id=dsa-n-queens
1 1 Q
4 2 .Q../...Q/Q.../..Q.
5 10 Q..../..Q../....Q/.Q.../...Q.
8 92 Q......./....Q.../.......Q/.....Q../..Q...../......Q./.Q....../...Q....
0
```

```js solution id=dsa-n-queens
function nQueens(n) {
  const cols = new Set(), d1 = new Set(), d2 = new Set(), place = [];
  let count = 0, first = null;
  (function dfs(r) {
    if (r === n) {
      count++;
      if (!first) first = place.map((c) => ".".repeat(c) + "Q" + ".".repeat(n - c - 1));
      return;
    }
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || d1.has(r - c) || d2.has(r + c)) continue;
      cols.add(c); d1.add(r - c); d2.add(r + c); place.push(c);
      dfs(r + 1);
      cols.delete(c); d1.delete(r - c); d2.delete(r + c); place.pop();
    }
  })(0);
  return { count, first };
}
for (const n of [1, 4, 5, 8]) { const r = nQueens(n); console.log(n, r.count, r.first ? r.first.join("/") : "-"); }
console.log(nQueens(3).count);
```

## Exercise: word search

Is `word` present in the grid as a path of horizontally or vertically adjacent cells, using each cell at most once? Mark visited cells in place (`"#"`) and restore them on the way back. Time is O(R·C·4·3^(L−1)) worst case: at most 3 choices after the first step, because you never go back. Space is O(L) for the stack.

```js exercise id=dsa-word-search
function exist(board, word) {
  return false;
}
const b = [["A", "B", "C", "E"], ["S", "F", "C", "S"], ["A", "D", "E", "E"]];
for (const w of ["ABCCED", "SEE", "ABCB", "ADFBCCE", "Z"]) console.log(w, exist(b.map((r) => [...r]), w));
```

```text expect id=dsa-word-search
ABCCED true
SEE true
ABCB false
ADFBCCE true
Z false
```

```js solution id=dsa-word-search
function exist(board, word) {
  const R = board.length, C = board[0].length;
  const dfs = (r, c, i) => {
    if (i === word.length) return true;
    if (r < 0 || c < 0 || r >= R || c >= C || board[r][c] !== word[i]) return false;
    const saved = board[r][c];
    board[r][c] = "#";
    const found = dfs(r + 1, c, i + 1) || dfs(r - 1, c, i + 1) || dfs(r, c + 1, i + 1) || dfs(r, c - 1, i + 1);
    board[r][c] = saved;
    return found;
  };
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (dfs(r, c, 0)) return true;
  return false;
}
const b = [["A", "B", "C", "E"], ["S", "F", "C", "S"], ["A", "D", "E", "E"]];
for (const w of ["ABCCED", "SEE", "ABCB", "ADFBCCE", "Z"]) console.log(w, exist(b.map((r) => [...r]), w));
```

## Interview check

**Q: How do you avoid duplicate combinations in combination sum?**
> Recurse with a start index, only allowing candidates at index ≥ the current one. That forces non-decreasing order inside each combination, so `[2,3,2]` can't be produced after `[2,2,3]`.

**Q: Why does N-Queens use `r - c` and `r + c`?**
> Cells on the same "\" diagonal share `r − c`, and cells on the same "/" diagonal share `r + c`. With row-by-row placement, rows can't clash, so three sets cover every remaining constraint in O(1).

**Q: Word search for many words at once?**
> Build a trie of the words and DFS the grid once, following trie edges (Word Search II). Prune trie nodes once their word is found. This avoids repeating a full-grid search per word.

**Q: Is restoring the cell (`board[r][c] = saved`) required?**
> Yes. Without it, cells used by a failed branch stay blocked for other branches and for other starting cells, which gives false negatives. Restoring is the "unchoose" step.

**Q: How do you explain an exponential worst case to an interviewer?**
> State the branching factor b and the depth d, giving O(b^d), then explain the pruning that makes typical inputs fast. Mention input limits too: N-Queens is usually n ≤ 9, and word length ≤ 15.
