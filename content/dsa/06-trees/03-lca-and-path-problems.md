---
title: Lowest common ancestor and path problems
description: LCA in a BST and in a general binary tree, maximum path sum, path sum counting with prefix sums, and binary lifting for many queries.
minutes: 15
objectives:
  - Find the LCA in a BST in O(h) and in a binary tree in O(n)
  - Solve maximum path sum with the return-one-branch, record-both pattern
  - Count downward paths with a target sum using prefix sums on the recursion path
---

## Explain it like I'm 10

The lowest common ancestor of two nodes is the deepest node that has both of them below it. Path problems ask about routes through a tree, like the biggest total along any path.

**Picture it:** in a family tree, the lowest common ancestor of two cousins is their shared grandparent, the closest relative they both descend from. In a BST it is even easier: if both are smaller than you, go left; if both bigger, go right; otherwise you are it.

**Tiny example:** a tree with root 1, children 2 and 3, and 2's children 4 and 5. The LCA of 4 and 5 is 2. The LCA of 4 and 3 is 1.

For "how many downward paths add to 8?", keep running totals from the root, like prefix sums on a list. For many LCA questions, binary lifting stores each node's ancestors 1, 2, 4, 8 steps up, so you can jump quickly.

**Words to know:**
- **Ancestor**: a node above another on its path to the root.
- **LCA**: lowest common ancestor.
- **Path sum**: total of the values along a path.
- **Maximum path sum**: the largest total along any path, which may bend at one node.
- **Prefix sum on paths**: running totals from the root.
- **Binary lifting**: storing ancestors at power-of-two distances.

```js setup
class TreeNode { constructor(val, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }
function build(arr) {
  if (!arr.length || arr[0] == null) return null;
  const root = new TreeNode(arr[0]), q = [root]; let i = 1, h = 0;
  while (i < arr.length) { const n = q[h++];
    if (arr[i] != null) q.push((n.left = new TreeNode(arr[i]))); i++;
    if (i < arr.length && arr[i] != null) q.push((n.right = new TreeNode(arr[i]))); i++; }
  return root;
}
function find(n, v) { if (!n) return null; if (n.val === v) return n; return find(n.left, v) || find(n.right, v); }
```

## LCA in a BST

If p and q are both smaller than the current node, go left. If both are larger, go right. Otherwise the current node is where they split, so it is the LCA. O(h) time, O(1) space iteratively.

```js run
function lcaBST(root, p, q) {
  while (root) {
    if (p < root.val && q < root.val) root = root.left;
    else if (p > root.val && q > root.val) root = root.right;
    else return root.val;
  }
  return null;
}
const bst = build([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);
console.log(lcaBST(bst, 2, 8), lcaBST(bst, 2, 4), lcaBST(bst, 3, 5), lcaBST(bst, 7, 9));
```

## LCA in a general binary tree

Post-order: return the node if it **is** p or q. Otherwise ask both subtrees. If both return non-null, this node is the LCA. If only one does, pass that result up. O(n) time, O(h) space. This assumes both nodes exist in the tree. Without that guarantee, count the matches.

```text
            3
          /   \
         5     1        lca(5, 1) = 3   (found one in each side)
        / \   / \       lca(5, 4) = 5   (5 is returned before 4 is seen,
       6   2 0   8                       and 4 is under it)
          / \
         7   4
```

For **many** LCA queries on a static tree, use **binary lifting**: precompute `up[k][v]`, the 2^k-th ancestor of v, in O(n log n). Each query then lifts the deeper node to equal depth and lifts both together, in O(log n).

## Exercise: LCA in a binary tree

`lca(root, p, q)` takes values (they are unique) and returns the value of the LCA.

```js exercise id=dsa-lca-binary
function lca(root, p, q) {
  return null;
}
const t = build([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]);
console.log(lca(t, 5, 1), lca(t, 5, 4), lca(t, 7, 8), lca(t, 6, 4), lca(t, 0, 0));
```

```text expect id=dsa-lca-binary
3 5 3 5 0
```

```js solution id=dsa-lca-binary
function lca(root, p, q) {
  const go = (n) => {
    if (!n || n.val === p || n.val === q) return n;
    const l = go(n.left), r = go(n.right);
    if (l && r) return n;
    return l || r;
  };
  const res = go(root);
  return res ? res.val : null;
}
const t = build([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]);
console.log(lca(t, 5, 1), lca(t, 5, 4), lca(t, 7, 8), lca(t, 6, 4), lca(t, 0, 0));
```

## Exercise: binary tree maximum path sum

A path can start and end anywhere but must go through parent-child links. At each node, **record** `node + max(0, leftGain) + max(0, rightGain)` as a candidate, and **return** `node + max(0, leftGain, rightGain)` to the parent, because a parent can extend only one branch.

```js exercise id=dsa-max-path-sum
function maxPathSum(root) {
  return 0;
}
for (const a of [[1, 2, 3], [-10, 9, 20, null, null, 15, 7], [-3], [2, -1], [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1]])
  console.log(maxPathSum(build(a)));
```

```text expect id=dsa-max-path-sum
6
42
-3
2
48
```

```js solution id=dsa-max-path-sum
function maxPathSum(root) {
  let best = -Infinity;
  const gain = (n) => {
    if (!n) return 0;
    const l = Math.max(0, gain(n.left)), r = Math.max(0, gain(n.right));
    best = Math.max(best, n.val + l + r);
    return n.val + Math.max(l, r);
  };
  gain(root);
  return best;
}
for (const a of [[1, 2, 3], [-10, 9, 20, null, null, 15, 7], [-3], [2, -1], [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1]])
  console.log(maxPathSum(build(a)));
```

## Exercise: path sum III (downward paths summing to target)

Count the downward paths (any start, any end below it) that sum to the target. Keep a Map of prefix sums along the **current root-to-node path**. Add the node's prefix on the way down and remove it on the way back. This is subarray-sum-equals-k on a tree. O(n).

```js exercise id=dsa-path-sum-iii
function pathSum(root, target) {
  return 0;
}
console.log(pathSum(build([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1]), 8));
console.log(pathSum(build([5, 4, 8, 11, null, 13, 4, 7, 2, null, null, 5, 1]), 22));
console.log(pathSum(build([1, -1, 1]), 0));
console.log(pathSum(build([]), 0));
```

```text expect id=dsa-path-sum-iii
3
3
1
0
```

```js solution id=dsa-path-sum-iii
function pathSum(root, target) {
  const seen = new Map([[0, 1]]);
  let count = 0;
  const dfs = (n, sum) => {
    if (!n) return;
    sum += n.val;
    count += seen.get(sum - target) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
    dfs(n.left, sum); dfs(n.right, sum);
    seen.set(sum, seen.get(sum) - 1);
  };
  dfs(root, 0);
  return count;
}
console.log(pathSum(build([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1]), 8));
console.log(pathSum(build([5, 4, 8, 11, null, 13, 4, 7, 2, null, null, 5, 1]), 22));
console.log(pathSum(build([1, -1, 1]), 0));
console.log(pathSum(build([]), 0));
```

## Interview check

**Q: Why does the general LCA return early when it hits p or q?**
> If p is an ancestor of q, p is the LCA, and nothing below it needs searching. If p and q are in different subtrees, the two non-null returns meet at the LCA. Either way the first node reached that equals p or q is the correct answer for its branch.

**Q: LCA when nodes may be missing from the tree?**
> Don't return early. Traverse fully, counting how many of p and q you found, and only accept the LCA if the count is 2.

**Q: In max path sum, why clamp the gains at 0?**
> A negative branch only lowers the sum, so it's better not to extend into it. Clamping means "don't take this branch". `best` starts at −∞ so that all-negative trees still return their largest single node.

**Q: LCA with parent pointers?**
> It's the intersection of two linked lists. Walk p up and q up, switching each to the other's start when it hits the root, and they meet at the LCA after at most depth(p) + depth(q) steps. Or collect p's ancestors in a Set. O(h).

**Q: Why remove the prefix sum on backtrack in path sum III?**
> Only prefixes on the current root-to-node path are valid starting points for a downward path. Leaving a sibling branch's prefixes in the map would count paths that don't exist.
