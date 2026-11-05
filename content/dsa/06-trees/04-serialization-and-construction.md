---
title: Serialization and tree construction
description: Serialize and deserialize a binary tree with pre-order and null markers, build a tree from pre-order and in-order, and compare trees structurally.
minutes: 14
objectives:
  - Serialize and deserialize a binary tree in O(n)
  - Reconstruct a tree from pre-order and in-order traversals
  - Explain which traversal combinations uniquely determine a tree
---

## Explain it like I'm 10

Serialising a tree means writing it as a line of text so it can be saved or sent. Deserialising rebuilds the tree from that text. You can also rebuild a tree from two different visit orders.

**Picture it:** describing a Lego tower over the phone. "Red block; on its left, blue; nothing under blue; on the right, green." Saying "nothing here" is essential; without it, your friend cannot tell where one branch stops and the next begins.

**Tiny example:** a root 1 with left child 2 and no right child. Pre-order with null markers: 1, 2, null, null, null. Rebuilding reads 1, then builds its left from 2, sees two nulls for 2's children, then a null for 1's right.

From pre-order [3, 9, 20] and in-order [9, 3, 20]: 3 is the root; 9 is left of 3 in in-order, so left child; 20 is right.

**Words to know:**
- **Serialise**: convert a structure to a string.
- **Deserialise**: rebuild the structure from the string.
- **Null marker**: a symbol meaning "no child here".
- **Pre-order**: node, then left, then right.
- **In-order**: left, then node, then right.
- **Structural comparison**: checking two trees have the same shape and values.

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
function toLevel(root) {
  const out = [], q = [root]; let h = 0;
  while (h < q.length) { const n = q[h++]; out.push(n ? n.val : null); if (n) q.push(n.left, n.right); }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}
```

## Why null markers matter

A single pre-order list such as `1 2 3` is ambiguous: 2 could be the left or right child. Recording the null children (`1,2,#,#,3,#,#`) makes **pre-order alone** unique. Without markers you need **two** traversals, and one must be in-order: pre+in or post+in determine the tree when the values are distinct. Pre+post only determine it for full binary trees.

`build`, `TreeNode` and `toLevel(root)` (level-order array, trailing nulls trimmed) are preloaded here.

```js run
function serialize(root) {
  const out = [];
  (function go(n) { if (!n) { out.push("#"); return; } out.push(n.val); go(n.left); go(n.right); })(root);
  return out.join(",");
}
console.log(serialize(build([1, 2, 3, null, null, 4, 5])));
console.log(serialize(null));
```

## Exercise: serialize and deserialize

Implement `deserialize` for the format above, using an index cursor into the token array. Round-trip several trees and print `toLevel` of the result. O(n) time for both directions.

```js exercise id=dsa-serialize
function serialize(root) {
  const out = [];
  (function go(n) { if (!n) { out.push("#"); return; } out.push(n.val); go(n.left); go(n.right); })(root);
  return out.join(",");
}
function deserialize(s) {
  return null;
}
for (const a of [[1, 2, 3, null, null, 4, 5], [], [1], [-5, null, 7, 8], [1, 2, null, 3, null, 4]]) {
  const s = serialize(build(a));
  console.log(s, "=>", JSON.stringify(toLevel(deserialize(s))));
}
```

```text expect id=dsa-serialize
1,2,#,#,3,4,#,#,5,#,# => [1,2,3,null,null,4,5]
# => []
1,#,# => [1]
-5,#,7,8,#,#,# => [-5,null,7,8]
1,2,3,4,#,#,#,#,# => [1,2,null,3,null,4]
```

```js solution id=dsa-serialize
function serialize(root) {
  const out = [];
  (function go(n) { if (!n) { out.push("#"); return; } out.push(n.val); go(n.left); go(n.right); })(root);
  return out.join(",");
}
function deserialize(s) {
  const tok = s.split(",");
  let i = 0;
  const go = () => {
    const t = tok[i++];
    if (t === "#") return null;
    const n = new TreeNode(Number(t));
    n.left = go();
    n.right = go();
    return n;
  };
  return go();
}
for (const a of [[1, 2, 3, null, null, 4, 5], [], [1], [-5, null, 7, 8], [1, 2, null, 3, null, 4]]) {
  const s = serialize(build(a));
  console.log(s, "=>", JSON.stringify(toLevel(deserialize(s))));
}
```

`toLevel(null)` outputs `[null]` trimmed to `[]`. This is expected behaviour for an empty tree.

## Exercise: build from pre-order and in-order

`preorder[0]` is the root. Its index in `inorder` splits the left and right subtrees. Use a Map from value to in-order index to avoid an O(n) `indexOf` at every step, which would make the whole build O(n²).

```js exercise id=dsa-build-pre-in
function buildTree(preorder, inorder) {
  return null;
}
console.log(JSON.stringify(toLevel(buildTree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7]))));
console.log(JSON.stringify(toLevel(buildTree([1, 2, 3], [3, 2, 1]))));
console.log(JSON.stringify(toLevel(buildTree([1, 2, 4, 5, 3, 6], [4, 2, 5, 1, 3, 6]))));
console.log(JSON.stringify(toLevel(buildTree([-1], [-1]))));
```

```text expect id=dsa-build-pre-in
[3,9,20,null,null,15,7]
[1,2,null,3]
[1,2,3,4,5,null,6]
[-1]
```

```js solution id=dsa-build-pre-in
function buildTree(preorder, inorder) {
  const pos = new Map(inorder.map((v, i) => [v, i]));
  let p = 0;
  const go = (lo, hi) => {
    if (lo > hi) return null;
    const v = preorder[p++];
    const n = new TreeNode(v);
    n.left = go(lo, pos.get(v) - 1);
    n.right = go(pos.get(v) + 1, hi);
    return n;
  };
  return go(0, inorder.length - 1);
}
console.log(JSON.stringify(toLevel(buildTree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7]))));
console.log(JSON.stringify(toLevel(buildTree([1, 2, 3], [3, 2, 1]))));
console.log(JSON.stringify(toLevel(buildTree([1, 2, 4, 5, 3, 6], [4, 2, 5, 1, 3, 6]))));
console.log(JSON.stringify(toLevel(buildTree([-1], [-1]))));
```

## Complexity

- Serialize and deserialize: O(n) time, and O(n) output plus O(h) stack.
- Build from pre+in with the Map: O(n) time and O(n) space. With `indexOf` it is O(n²) in the worst case.

## Interview check

**Q: Why can pre-order with null markers be decoded without in-order?**
> The markers tell the decoder exactly when a subtree ends, so the recursion reconsumes the tokens in the same order they were produced. There is no ambiguity about where the left subtree stops.

**Q: Do pre-order and post-order together determine a binary tree?**
> Not in general. With a single child you can't tell left from right. They do determine it for full binary trees, where every node has 0 or 2 children.

**Q: How would you serialize a tree for a network API?**
> Use a level-order array with nulls (the LeetCode style, JSON-friendly) or nested JSON objects. For huge trees, stream pre-order tokens. Watch out for recursion depth on skewed trees, and use an explicit stack.

**Q: How do you check whether two trees are identical, or whether one is a subtree of another?**
> Identical: recursively compare the value, left and right, O(n). Subtree: either check identical-from-each-node, O(m·n), or serialize both with null markers and delimiters, then run a substring search (KMP) in O(m + n). The delimiters prevent "2" from matching inside "12".

**Q: How does this relate to front-end hydration?**
> SSR serializes component state and the rendered tree into HTML and JSON, and the client must rebuild a matching tree. React hydration walks the server DOM and the client fiber tree in the same order, which is the same "decode in production order" idea, and mismatches are reported as hydration errors.
