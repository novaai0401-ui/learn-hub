---
title: Fast and slow pointers
description: Floyd's cycle detection and cycle entry, middle of a list, k-th from end, and palindrome lists in O(1) space.
minutes: 13
objectives:
  - Detect a cycle and find its entry with Floyd's algorithm, and prove why it works
  - Find the middle and the k-th node from the end in one pass
  - Combine middle-finding and reversal to check a palindrome list
---

## Explain it like I'm 10

Fast and slow pointers walk the same list at different speeds. That simple trick finds loops, middles and positions from the end without extra memory.

**Picture it:** a tortoise and a hare running on a track. If the track is a straight road, the hare reaches the end first. If the track loops round, the hare eventually laps the tortoise and they meet. And when the hare reaches the finish of a straight road at double speed, the tortoise is exactly halfway.

**Tiny example:** list 1-2-3-4-5. Slow moves one step, fast moves two. When fast hits the end, slow is at 3, the middle. For the 2nd from the end: move one pointer 2 steps ahead first, then move both together; when the leader hits the end, the follower is on 4.

To check a list reads the same both ways, find the middle, reverse the second half, and compare.

**Words to know:**
- **Floyd's cycle detection**: tortoise and hare finding a loop.
- **Cycle**: a chain that loops back on itself.
- **Cycle entry**: the node where the loop begins.
- **K-th from end**: the node k steps before the last.
- **Palindrome**: reads the same forwards and backwards.
- **O(1) space**: using a fixed amount of extra memory.

## Floyd's tortoise and hare

`slow` moves 1 step and `fast` moves 2. If there is a cycle, fast gains one node per step inside it and must land on slow. If not, fast reaches `null`. O(n) time, O(1) space, compared with O(n) space for a visited Set.

**Finding the entry.** Let the distance from the head to the cycle entry be **a**, the distance from the entry to the meeting point be **b**, and the cycle length be **c**. When they meet, slow has walked a + b and fast has walked 2(a + b), which equals a + b plus some whole number of laps k·c. So a + b = k·c, and therefore a = k·c − b. If one pointer restarts at the head and both then walk 1 step at a time, they meet exactly at the entry.

```text
 head -a-> [entry] --b--> (meet)
              ^             |
              +----c - b----+
```

```js run
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
function build(vals, cycleAt) {
  const nodes = vals.map((v) => new ListNode(v));
  nodes.forEach((n, i) => (n.next = nodes[i + 1] || null));
  if (cycleAt >= 0) nodes[nodes.length - 1].next = nodes[cycleAt];
  return nodes[0];
}
function cycleEntry(head) {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow.next; fast = fast.next.next;
    if (slow === fast) {
      let p = head;
      while (p !== slow) { p = p.next; slow = slow.next; }
      return p.val;
    }
  }
  return null;
}
console.log(cycleEntry(build([3, 2, 0, -4], 1)), cycleEntry(build([1, 2], 0)), cycleEntry(build([1], -1)));
```

The same idea finds the duplicate in an array of n + 1 values in the range 1..n. Treat `i -> nums[i]` as a linked list, and the duplicate is the cycle entry. That is O(1) space and leaves the array unmodified.

## Exercise: middle and k-th from end

`middle(head)` returns the value of the middle node (the second middle for even lengths). `kthFromEnd(head, k)` uses a gap of k between two pointers. Both take one pass and O(1) space.

```js exercise id=dsa-middle-kth
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
function middle(head) { return null; }
function kthFromEnd(head, k) { return null; }
console.log(middle(fromArray([1, 2, 3, 4, 5])), middle(fromArray([1, 2, 3, 4, 5, 6])), middle(fromArray([9])));
console.log(kthFromEnd(fromArray([1, 2, 3, 4, 5]), 2), kthFromEnd(fromArray([1, 2, 3, 4, 5]), 5), kthFromEnd(fromArray([7]), 1));
```

```text expect id=dsa-middle-kth
3 4 9
4 1 7
```

```js solution id=dsa-middle-kth
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
function middle(head) {
  let slow = head, fast = head;
  while (fast && fast.next) { slow = slow.next; fast = fast.next.next; }
  return slow.val;
}
function kthFromEnd(head, k) {
  let lead = head, trail = head;
  for (let i = 0; i < k; i++) lead = lead.next;
  while (lead) { lead = lead.next; trail = trail.next; }
  return trail.val;
}
console.log(middle(fromArray([1, 2, 3, 4, 5])), middle(fromArray([1, 2, 3, 4, 5, 6])), middle(fromArray([9])));
console.log(kthFromEnd(fromArray([1, 2, 3, 4, 5]), 2), kthFromEnd(fromArray([1, 2, 3, 4, 5]), 5), kthFromEnd(fromArray([7]), 1));
```

## Exercise: palindrome linked list in O(1) space

Find the middle, reverse the second half, compare, and (good manners) restore it.

```js exercise id=dsa-palindrome-list
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
function isPalindrome(head) {
  return false;
}
for (const a of [[1, 2, 2, 1], [1, 2], [1, 2, 3, 2, 1], [1], [1, 2, 3, 1]]) console.log(a.join(""), isPalindrome(fromArray(a)));
```

```text expect id=dsa-palindrome-list
1221 true
12 false
12321 true
1 true
1231 false
```

```js solution id=dsa-palindrome-list
class ListNode { constructor(val, next = null) { this.val = val; this.next = next; } }
const fromArray = (a) => a.reduceRight((next, v) => new ListNode(v, next), null);
function reverse(h) { let p = null; while (h) { const n = h.next; h.next = p; p = h; h = n; } return p; }
function isPalindrome(head) {
  let slow = head, fast = head;
  while (fast && fast.next) { slow = slow.next; fast = fast.next.next; }
  const secondHead = reverse(slow);
  let a = head, b = secondHead, ok = true;
  while (b) { if (a.val !== b.val) { ok = false; break; } a = a.next; b = b.next; }
  reverse(secondHead);
  return ok;
}
for (const a of [[1, 2, 2, 1], [1, 2], [1, 2, 3, 2, 1], [1], [1, 2, 3, 1]]) console.log(a.join(""), isPalindrome(fromArray(a)));
```

## Interview check

**Q: Why must the fast pointer meet the slow pointer inside a cycle?**
> Once both are in the cycle, the gap between them shrinks by exactly 1 each step (fast +2, slow +1). It cannot skip over zero, so they meet within c steps.

**Q: Derive the cycle-entry step.**
> slow = a + b and fast = 2(a + b) = a + b + kc, so a = kc − b. Walking a steps from the head and a steps from the meeting point (which is b into the cycle) both land on the entry.

**Q: Find the duplicate number in [1..n] with n+1 values, O(1) space, no mutation?**
> Model it as a functional graph `i -> nums[i]`. Index 0 is never a target, so it is the "head". A duplicate value means two edges enter one node, which is the cycle entry. Floyd finds it in O(n).

**Q: Why use `fast && fast.next` in the loop condition?**
> `fast.next.next` needs both `fast` and `fast.next` to be non-null. Checking only `fast` crashes on even-length lists.

**Q: Is it acceptable to mutate the input to check a palindrome?**
> Ask first. If allowed, reverse the second half in place for O(1) space and restore it afterwards. Otherwise, copying to an array is O(n) space but simpler and safe with concurrent readers.
