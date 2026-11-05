---
title: Linked lists and reversal
description: Singly and doubly linked lists, the dummy-head trick, iterative and recursive reversal, and merging sorted lists.
minutes: 14
objectives:
  - Build and traverse singly linked lists
  - Reverse a list iteratively in O(1) space and explain the recursive version
  - Use a dummy head to merge sorted lists and remove nodes
---

## Explain it like I'm 10

A linked list stores items as a chain: each item holds a value and a pointer to the next one. Adding or removing at a known spot is quick, but finding the tenth item means walking from the start.

**Picture it:** a treasure hunt where each clue says where the next clue is. To reverse the hunt, you go along and turn each clue's arrow to point back the way you came, remembering the previous clue as you go.

**Tiny example:** 1 then 2 then 3. Reversing: make 1 point to nothing, 2 point to 1, 3 point to 2. Now the start is 3. Merging two sorted chains, 1-4 and 2-3, gives 1-2-3-4 by always taking the smaller front item.

A dummy head is a fake first clue that makes the start of the list behave like every other position, which removes special cases.

**Words to know:**
- **Node**: one item in the chain, with a value and a next pointer.
- **Head / tail**: first / last node.
- **Singly linked**: each node points only forward.
- **Doubly linked**: each node points forward and back.
- **Dummy head**: a placeholder node before the real head.
- **Reverse in groups of k**: reversing each block of k nodes in turn.

## Structure and costs

```text
 head
  |
 [1|*]-->[2|*]-->[3|*]-->null        singly: next only
 null<--[1|*|*]<-->[2|*|*]<-->[3]    doubly: prev + next
```

| Operation | Array | Singly linked list |
|---|---|---|
| Index i | O(1) | O(i) |
| Insert/delete at head | O(n) | O(1) |
| Insert/delete after a known node | O(n) | O(1) |
| Delete a known node | O(n) | O(n) singly (you need prev); O(1) doubly |
| Cache locality | excellent | poor (pointer chasing) |

In practice arrays usually win because of CPU caches. Linked lists matter when you must splice in O(1) given a node reference, as in an LRU cache (module 11) or a free list.

```js run
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
const toArray = (h) => { const out = []; for (; h; h = h.next) out.push(h.val); return out; };

function reverse(head) {
  let prev = null, cur = head;
  while (cur) { const next = cur.next; cur.next = prev; prev = cur; cur = next; }
  return prev;
}
function reverseRec(head) {
  if (!head || !head.next) return head;
  const newHead = reverseRec(head.next);
  head.next.next = head;   // the node after me now points back at me
  head.next = null;
  return newHead;
}
console.log(toArray(reverse(fromArray([1, 2, 3, 4]))).join("->"));
console.log(toArray(reverseRec(fromArray([1, 2, 3]))).join("->"));
console.log(toArray(reverse(null)).length);
```

Iterative reversal is O(n) time and O(1) space. The recursive version is O(n) space for the stack, so a 100k-node list can overflow it.

## The dummy head

Many list operations special-case the head ("what if the node to delete is the first one?"). Use a sentinel `dummy` whose `next` is the head, operate uniformly, and return `dummy.next`.

## Exercise: merge two sorted lists

Splice the nodes of two sorted lists into one sorted list. O(m + n) time, O(1) extra space.

```js exercise id=dsa-merge-two-lists
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
const toArray = (h) => { const out = []; for (; h; h = h.next) out.push(h.val); return out; };
function mergeTwo(a, b) {
  return null;
}
console.log(JSON.stringify(toArray(mergeTwo(fromArray([1, 2, 4]), fromArray([1, 3, 4])))));
console.log(JSON.stringify(toArray(mergeTwo(fromArray([]), fromArray([0])))));
console.log(JSON.stringify(toArray(mergeTwo(fromArray([5]), fromArray([1, 2, 3])))));
```

```text expect id=dsa-merge-two-lists
[1,1,2,3,4,4]
[0]
[1,2,3,5]
```

```js solution id=dsa-merge-two-lists
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
const toArray = (h) => { const out = []; for (; h; h = h.next) out.push(h.val); return out; };
function mergeTwo(a, b) {
  const dummy = new ListNode(0);
  let tail = dummy;
  while (a && b) {
    if (a.val <= b.val) { tail.next = a; a = a.next; } else { tail.next = b; b = b.next; }
    tail = tail.next;
  }
  tail.next = a || b;
  return dummy.next;
}
console.log(JSON.stringify(toArray(mergeTwo(fromArray([1, 2, 4]), fromArray([1, 3, 4])))));
console.log(JSON.stringify(toArray(mergeTwo(fromArray([]), fromArray([0])))));
console.log(JSON.stringify(toArray(mergeTwo(fromArray([5]), fromArray([1, 2, 3])))));
```

## Exercise: reverse in groups of k

Reverse the nodes k at a time. A trailing group with fewer than k nodes stays as is. This tests reversal, a dummy head and careful reconnection. O(n) time, O(1) space.

```js exercise id=dsa-reverse-k-group
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
const toArray = (h) => { const out = []; for (; h; h = h.next) out.push(h.val); return out; };
function reverseKGroup(head, k) {
  return head;
}
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 2)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 3)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2]), 1)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4]), 4)).join(","));
```

```text expect id=dsa-reverse-k-group
2,1,4,3,5
3,2,1,4,5
1,2
4,3,2,1
```

```js solution id=dsa-reverse-k-group
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
const toArray = (h) => { const out = []; for (; h; h = h.next) out.push(h.val); return out; };
function reverseKGroup(head, k) {
  const dummy = new ListNode(0, head);
  let groupPrev = dummy;
  while (true) {
    let kth = groupPrev;
    for (let i = 0; i < k && kth; i++) kth = kth.next;
    if (!kth) break;
    const groupNext = kth.next;
    let prev = groupNext, cur = groupPrev.next;
    while (cur !== groupNext) { const nx = cur.next; cur.next = prev; prev = cur; cur = nx; }
    const first = groupPrev.next;
    groupPrev.next = kth;
    groupPrev = first;
  }
  return dummy.next;
}
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 2)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 3)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2]), 1)).join(","));
console.log(toArray(reverseKGroup(fromArray([1, 2, 3, 4]), 4)).join(","));
```

## Interview check

**Q: Why use a dummy head?**
> It removes the special case of the head changing (deleting the first node, or a merge result that starts in either list). Every real node then has a predecessor, so one code path handles everything.

**Q: Space complexity of recursive reversal?**
> O(n) for the call stack. The iterative three-pointer version is O(1). Mention stack-overflow risk for long lists in JavaScript.

**Q: How do you delete a node given only a pointer to it (not the tail)?**
> Copy `next.val` into it and bypass `next`: `node.val = node.next.val; node.next = node.next.next`. It's O(1), but it is a trick. It fails for the tail, and it breaks external references to the next node.

**Q: When is a linked list better than an array in real systems?**
> When you hold node references and need O(1) splicing: LRU eviction lists, schedulers' run queues, allocator free lists, and the kernel's intrusive lists. For iteration-heavy work, arrays win on cache locality.

**Q: What bugs appear in k-group reversal?**
> Losing the reference to the next group before reversing, failing to reconnect the previous group's tail, and reversing the short final group. Count k nodes first, and only reverse if all k exist.
