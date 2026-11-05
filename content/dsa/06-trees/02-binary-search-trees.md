---
title: Binary search trees
description: The BST invariant, search, insert and the three delete cases, validating with bounds, k-th smallest, and why balance matters.
minutes: 15
objectives:
  - Implement BST search, insert and delete, including the two-child case
  - Validate a BST with min/max bounds rather than parent comparisons
  - Explain self-balancing trees and when they matter
---

## Explain it like I'm 10

A binary search tree keeps every node's smaller values on its left and larger values on its right. That lets you find things by going left or right at each step, like binary search.

**Picture it:** a guessing game where each card says "smaller? go left; bigger? go right". You follow the cards until you find your number or run out.

**Tiny example:** insert 5, 3, 8, 1. Root is 5; 3 goes left; 8 goes right; 1 goes left of 3. Finding 1 takes three steps. Deleting a node with two children: replace it with the smallest value in its right side, then delete that one.

If you insert already sorted numbers 1, 2, 3, 4, the tree becomes one long line, and searching is slow. Self-balancing trees fix this by rotating nodes.

**Words to know:**
- **BST invariant**: left side smaller, right side larger, at every node.
- **In-order successor**: the next larger value, the leftmost node of the right subtree.
- **Delete cases**: no child, one child, two children.
- **Validate with bounds**: check each node stays within allowed min and max.
- **K-th smallest**: the k-th value in in-order traversal.
- **Self-balancing tree**: a BST, like AVL or red-black, that keeps height near log n.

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
function inorder(n, out = []) { if (n) { inorder(n.left, out); out.push(n.val); inorder(n.right, out); } return out; }
```

## The invariant

For every node, **all** keys in the left subtree are less than its key, and **all** keys in the right subtree are greater. That's the whole subtree, not just the direct children. Search, insert and delete are **O(h)**: O(log n) when balanced, and O(n) when degenerate (inserting sorted keys produces a linked list).

The `TreeNode`, `build(levelOrderArray)` and `inorder(root)` helpers are preloaded in every cell of this lesson.

```js run
function insert(root, v) {
  if (!root) return new TreeNode(v);
  if (v < root.val) root.left = insert(root.left, v);
  else if (v > root.val) root.right = insert(root.right, v);
  return root;
}
function search(root, v) {
  while (root && root.val !== v) root = v < root.val ? root.left : root.right;
  return root !== null;
}
let r = null;
for (const v of [8, 3, 10, 1, 6, 14, 4, 7, 13]) r = insert(r, v);
console.log(inorder(r).join(" "), search(r, 7), search(r, 5));
let skew = null;
for (let v = 1; v <= 5; v++) skew = insert(skew, v);
let h = 0; for (let n = skew; n; n = n.right) h++;
console.log("height after sorted inserts:", h);
```

## Delete: three cases

1. **Leaf**: remove it.
2. **One child**: replace the node with its child.
3. **Two children**: copy the **in-order successor** (the minimum of the right subtree) into the node, then delete the successor from the right subtree. The successor has no left child, so that deletion is case 1 or case 2.

## Self-balancing trees

**AVL** trees keep heights within 1 using rotations, which makes lookups slightly faster. **Red-black** trees are looser (height ≤ 2·log₂(n+1)) and need fewer rotations on update. They back Java's `TreeMap` and C++ `std::map`. **B-trees** have high fan-out and are what database indexes use (see the Postgres and MySQL tracks). JavaScript has no built-in sorted map. In interviews, use a sorted array with binary search (O(n) insert) or say you'd assume a TreeMap.

## Exercise: delete from a BST

Implement `deleteNode(root, key)` and return the new root. Print the in-order and the level-order root after each deletion.

```js exercise id=dsa-bst-delete
function deleteNode(root, key) {
  return root;
}
let t = build([5, 3, 6, 2, 4, null, 7]);
for (const k of [3, 5, 7, 42, 2]) { t = deleteNode(t, k); console.log(`del ${k}:`, inorder(t).join(","), "root", t ? t.val : null); }
console.log(deleteNode(build([1]), 1));
```

```text expect id=dsa-bst-delete
del 3: 2,4,5,6,7 root 5
del 5: 2,4,6,7 root 6
del 7: 2,4,6 root 6
del 42: 2,4,6 root 6
del 2: 4,6 root 6
null
```

```js solution id=dsa-bst-delete
function deleteNode(root, key) {
  if (!root) return null;
  if (key < root.val) root.left = deleteNode(root.left, key);
  else if (key > root.val) root.right = deleteNode(root.right, key);
  else {
    if (!root.left) return root.right;
    if (!root.right) return root.left;
    let s = root.right;
    while (s.left) s = s.left;
    root.val = s.val;
    root.right = deleteNode(root.right, s.val);
  }
  return root;
}
let t = build([5, 3, 6, 2, 4, null, 7]);
for (const k of [3, 5, 7, 42, 2]) { t = deleteNode(t, k); console.log(`del ${k}:`, inorder(t).join(","), "root", t ? t.val : null); }
console.log(deleteNode(build([1]), 1));
```

## Exercise: validate a BST and find the k-th smallest

`isValidBST` passes `(lo, hi)` bounds down the tree. Comparing only with the parent misses deep violations, such as `[5,4,6,null,null,3,7]`, where 3 sits in 5's right subtree. `kthSmallest` does an iterative in-order walk and stops at k: O(h + k).

```js exercise id=dsa-validate-bst
function isValidBST(root) { return true; }
function kthSmallest(root, k) { return null; }
for (const a of [[2, 1, 3], [5, 1, 4, null, null, 3, 6], [5, 4, 6, null, null, 3, 7], [1, 1], []]) console.log(JSON.stringify(a), isValidBST(build(a)));
const bst = build([5, 3, 6, 2, 4, null, null, 1]);
console.log([1, 3, 6].map((k) => kthSmallest(bst, k)).join(","));
```

```text expect id=dsa-validate-bst
[2,1,3] true
[5,1,4,null,null,3,6] false
[5,4,6,null,null,3,7] false
[1,1] false
[] true
1,3,6
```

```js solution id=dsa-validate-bst
function isValidBST(root) {
  const ok = (n, lo, hi) => !n || (n.val > lo && n.val < hi && ok(n.left, lo, n.val) && ok(n.right, n.val, hi));
  return ok(root, -Infinity, Infinity);
}
function kthSmallest(root, k) {
  const st = [];
  let cur = root;
  while (cur || st.length) {
    while (cur) { st.push(cur); cur = cur.left; }
    cur = st.pop();
    if (--k === 0) return cur.val;
    cur = cur.right;
  }
  return null;
}
for (const a of [[2, 1, 3], [5, 1, 4, null, null, 3, 6], [5, 4, 6, null, null, 3, 7], [1, 1], []]) console.log(JSON.stringify(a), isValidBST(build(a)));
const bst = build([5, 3, 6, 2, 4, null, null, 1]);
console.log([1, 3, 6].map((k) => kthSmallest(bst, k)).join(","));
```

## Interview check

**Q: What is the time complexity of BST operations?**
> O(h). For a balanced tree that is O(log n), and for a degenerate tree (sorted inserts) O(n). Self-balancing trees (AVL, red-black) guarantee O(log n).

**Q: Why does validating against the parent alone fail?**
> The invariant covers whole subtrees. A node can be greater than its parent but less than an ancestor it sits to the right of. Propagate `(lo, hi)` bounds, or check that the in-order sequence is strictly increasing.

**Q: How do you delete a node with two children?**
> Replace its value with the in-order successor (the leftmost node of the right subtree), or the predecessor, then delete that node from the right subtree. It has at most one child, so the delete is simple.

**Q: k-th smallest with frequent inserts and queries?**
> Augment each node with its subtree size. Then k-th smallest is O(h): go left if `k ≤ size(left)`, return the node if `k = size(left) + 1`, and otherwise go right with `k − size(left) − 1`. This is an order-statistic tree.

**Q: Why do databases use B-trees rather than binary search trees?**
> Disk and SSD pages are around 4 to 16 KB. A B-tree node holds hundreds of keys, so the height is about 3 or 4 even for billions of rows, which means few page reads. A binary tree would need about 30 levels, each a potential random I/O.
