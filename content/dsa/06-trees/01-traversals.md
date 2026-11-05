---
title: Tree traversals
description: Pre-, in- and post-order DFS recursively and iteratively, level-order BFS, and the height and depth problems built on them.
minutes: 15
objectives:
  - Implement the three DFS orders recursively and with an explicit stack
  - Do level-order traversal with a queue, grouping by level
  - Compute height, max depth and diameter in one post-order pass
---

## Explain it like I'm 10

A tree is a structure where each item can have children, like a family tree. Traversal means visiting every item in a set order.

**Picture it:** exploring a castle. Depth-first: go down one corridor as far as possible, then come back and try the next. Breadth-first: visit every room on floor 1, then every room on floor 2. For binary trees, depth-first comes in three flavours depending on when you note the room: before its children, between them, or after them.

**Tiny example:** a root 2 with left child 1 and right child 3. Pre-order: 2, 1, 3. In-order: 1, 2, 3. Post-order: 1, 3, 2. Level order: 2, then 1 and 3.

The longest path between any two nodes is the diameter, and a tree is balanced if every node's two sides differ in height by at most one.

**Words to know:**
- **Node / root / leaf**: an item / the top item / an item with no children.
- **Binary tree**: each node has at most two children.
- **DFS**: depth-first search.
- **BFS**: breadth-first search, level by level, using a queue.
- **Height / depth**: longest path down to a leaf / distance from the root.
- **Diameter**: the longest path between any two nodes.

## Vocabulary

A binary tree node has `val`, `left` and `right`. **Depth** is the number of edges from the root. **Height** is the longest path down to a leaf. A tree is **balanced** when the heights of every node's subtrees differ by at most 1, which gives height O(log n).

```text
        1           pre  (N L R): 1 2 4 5 3 6
       / \          in   (L N R): 4 2 5 1 3 6
      2   3         post (L R N): 4 5 2 6 3 1
     / \   \        level       : [1] [2 3] [4 5 6]
    4   5   6
```

Use post-order when a parent needs its children's results (height, diameter, deleting a tree). Use pre-order to copy or serialize. In-order gives a BST in sorted order.

```js run
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
// build from level-order array with nulls (LeetCode format)
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) {
    const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++;
  }
  return root;
}
const t = build([1, 2, 3, 4, 5, null, 6]);
const pre = [], ino = [], post = [];
(function dfs(n) { if (!n) return; pre.push(n.val); dfs(n.left); ino.push(n.val); dfs(n.right); post.push(n.val); })(t);
console.log(pre.join(" "), "|", ino.join(" "), "|", post.join(" "));
```

All traversals are O(n) time. DFS is O(h) space for the stack. BFS is O(w) space, where w is the maximum width, which can be up to n/2 at the last level.

## Exercise: iterative in-order and level order

`inorderIter(root)` uses an explicit stack: go left as far as possible, pop, visit, then go right. `levels(root)` returns an array of arrays, one per level. Both helpers are included.

```js exercise id=dsa-traversals-iter
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) { const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++; }
  return root;
}
function inorderIter(root) { return []; }
function levels(root) { return []; }
for (const a of [[1, 2, 3, 4, 5, null, 6], [3, 9, 20, null, null, 15, 7], [], [1, null, 2, 3]]) {
  const t = build(a);
  console.log(JSON.stringify(inorderIter(t)), JSON.stringify(levels(t)));
}
```

```text expect id=dsa-traversals-iter
[4,2,5,1,3,6] [[1],[2,3],[4,5,6]]
[9,3,15,20,7] [[3],[9,20],[15,7]]
[] []
[1,3,2] [[1],[2],[3]]
```

```js solution id=dsa-traversals-iter
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) { const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++; }
  return root;
}
function inorderIter(root) {
  const out = [], st = [];
  let cur = root;
  while (cur || st.length) {
    while (cur) { st.push(cur); cur = cur.left; }
    cur = st.pop();
    out.push(cur.val);
    cur = cur.right;
  }
  return out;
}
function levels(root) {
  if (!root) return [];
  const out = [];
  let level = [root];
  while (level.length) {
    out.push(level.map((n) => n.val));
    const next = [];
    for (const n of level) { if (n.left) next.push(n.left); if (n.right) next.push(n.right); }
    level = next;
  }
  return out;
}
for (const a of [[1, 2, 3, 4, 5, null, 6], [3, 9, 20, null, null, 15, 7], [], [1, null, 2, 3]]) {
  const t = build(a);
  console.log(JSON.stringify(inorderIter(t)), JSON.stringify(levels(t)));
}
```

## Exercise: diameter and balance

`diameter(root)` is the longest path, in edges, between any two nodes. `isBalanced(root)` checks the height condition. Do both in **one** O(n) post-order pass each. Return the height from the recursion, and update the answer on the side. For balance, return −1 as a sentinel meaning "unbalanced".

```js exercise id=dsa-diameter-balanced
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) { const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++; }
  return root;
}
function diameter(root) { return 0; }
function isBalanced(root) { return true; }
for (const a of [[1, 2, 3, 4, 5], [1, 2], [3, 9, 20, null, null, 15, 7], [1, 2, 2, 3, 3, null, null, 4, 4], []])
  console.log(diameter(build(a)), isBalanced(build(a)));
```

```text expect id=dsa-diameter-balanced
3 true
1 true
3 true
4 false
0 true
```

```js solution id=dsa-diameter-balanced
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) { const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++; }
  return root;
}
function diameter(root) {
  let best = 0;
  const height = (n) => {
    if (!n) return 0;
    const l = height(n.left), r = height(n.right);
    best = Math.max(best, l + r);
    return 1 + Math.max(l, r);
  };
  height(root);
  return best;
}
function isBalanced(root) {
  const h = (n) => {
    if (!n) return 0;
    const l = h(n.left); if (l < 0) return -1;
    const r = h(n.right); if (r < 0) return -1;
    return Math.abs(l - r) > 1 ? -1 : 1 + Math.max(l, r);
  };
  return h(root) >= 0;
}
for (const a of [[1, 2, 3, 4, 5], [1, 2], [3, 9, 20, null, null, 15, 7], [1, 2, 2, 3, 3, null, null, 4, 4], []])
  console.log(diameter(build(a)), isBalanced(build(a)));
```

## Interview check

**Q: Which traversal does a parent-depends-on-children computation need?**
> Post-order, because the children's results must exist before the parent combines them. Examples are height, diameter, subtree sums and freeing memory.

**Q: Why is the naive `isBalanced` O(n²)?**
> It calls `height()` at every node, and each call is O(subtree size), so a skewed tree costs O(n²). Returning the height with a −1 sentinel from one post-order pass is O(n).

**Q: Space complexity of BFS vs DFS on a tree?**
> DFS uses O(h): O(log n) when balanced, O(n) when skewed. BFS uses O(w), the maximum width, which reaches about n/2 at the bottom of a complete tree. Pick DFS for wide trees and BFS for deep trees or shortest-depth queries.

**Q: Is there an O(1) space traversal?**
> Morris traversal. It threads the tree temporarily by pointing each in-order predecessor's right pointer back to the current node, then restores it. It is O(n) time and O(1) space, but it mutates during the walk, which is unsafe with concurrent readers.

**Q: Where do tree traversals appear in front-end work?**
> DOM walking (`TreeWalker` is pre-order), React reconciliation (depth-first over the fiber tree), the AST passes in Babel plugins (visitor pattern, enter and exit hooks correspond to pre and post), and computing layout bottom-up.
