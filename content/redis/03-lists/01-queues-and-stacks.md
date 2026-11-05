---
title: Lists as queues and stacks
description: LPUSH/RPUSH/LPOP/RPOP give you O(1) ends; LRANGE, LINDEX and LSET give indexed access — learn which combination makes a queue, a stack, or a feed.
minutes: 12
objectives:
  - Build FIFO queues and LIFO stacks from push/pop pairs
  - Read lists with LRANGE (inclusive, negative indices), LLEN, LINDEX and LSET
  - Explain the quicklist implementation and its O(1)/O(N) cost profile
---

## Explain it like I'm 10

A Redis list is an ordered line of items. You can add or remove at either end very quickly, which lets one list act as a queue, a stack or a feed.

Think of a line of children. A queue is the lunch line: join at the back, leave from the front, first come first served. A stack is a pile of plates: the last one placed is the first one taken.

Tiny example: RPUSH line Ana Bo Cy makes [Ana, Bo, Cy]. LPOP line gives Ana (queue). For a stack, LPUSH plates p1 p2 then LPOP gives p2. LRANGE line 0 -1 shows everything. Popping from an empty or missing list returns nil rather than an error.

**Words to know**
- **List**: an ordered sequence of strings.
- **LPUSH / RPUSH**: add to the left (front) or right (back).
- **LPOP / RPOP**: remove from the left or right.
- **Queue (FIFO)**: first in, first out.
- **Stack (LIFO)**: last in, first out.
- **LRANGE / LINDEX / LSET**: read a range, read one position, or overwrite one position.
- **O(1)**: takes the same small time no matter how long the list is; middle access is slower.

## Push and pop at both ends

A Redis list is a doubly linked sequence of strings (internally a *quicklist*: a linked list of
listpack nodes). Pushing or popping at either end is O(1); indexing into the middle is O(N).

```redis run
RPUSH queue job1 job2 job3
LPUSH queue job0
LRANGE queue 0 -1
LLEN queue
LPOP queue
RPOP queue
LRANGE queue 0 -1
```

* `RPUSH` + `LPOP` = **FIFO queue** (producer appends to the tail, consumer takes from the head).
* `LPUSH` + `LPOP` = **LIFO stack**.
* `LPUSH` + `LRANGE 0 9` = **"latest first" feed**.

The push commands return the list length after the push; multiple values are pushed one after
another, so `LPUSH k a b c` leaves the list as `c b a`.

```redis run
LPUSH stack a b c
LRANGE stack 0 -1
LPOP stack
LPOP stack 2
EXISTS stack
```

`LPOP key count` (Redis 6.2) pops several at once and returns an array. Popping the last element
removes the key.

## Indexed access

`LRANGE key start stop` is **inclusive** on both ends; `-1` is the last element. `LINDEX` reads one
element, `LSET` overwrites one (errors if out of range). Both are O(N) walks from the nearer end,
so they are fine for short lists and terrible for million-element ones.

```redis run
RPUSH colors red green blue
LINDEX colors 0
LINDEX colors -1
LINDEX colors 5
LSET colors 1 lime
LRANGE colors 0 1
LRANGE colors -2 -1
LSET colors 9 x
```

## Pop from an empty or missing list

`LPOP` on a missing key returns `(nil)`; a consumer loop must handle that. Busy-polling with `LPOP`
every few milliseconds wastes CPU and network — that is what the **blocking** variants (`BLPOP`,
`BRPOP`, `BLMOVE`) solve, covered in lesson 3.

```redis run
LPOP nothing
LLEN nothing
LRANGE nothing 0 -1
```

## Exercise: print queue

Producers enqueue `doc-a`, `doc-b`, `doc-c` (in that order) into `printq`. The printer takes the two
oldest jobs with a single command, then prints what remains and the length.

```redis exercise id=fifo-queue
# TODO: enqueue three docs so that doc-a is served first
# TODO: dequeue two at once
# TODO: LRANGE and LLEN
```

```text expect id=fifo-queue
(integer) 3
1) "doc-a"
2) "doc-b"
1) "doc-c"
(integer) 1
```

```redis solution id=fifo-queue
RPUSH printq doc-a doc-b doc-c
LPOP printq 2
LRANGE printq 0 -1
LLEN printq
```

## Exercise: undo stack

Record three edits `e1`, `e2`, `e3` on an undo stack so that undo returns the most recent edit first.
Undo once, then peek at the next edit that *would* be undone without removing it.

```redis exercise id=undo-stack
# TODO: push e1 e2 e3 (most recent on top)
# TODO: undo (pop) once
# TODO: peek at the top
```

```text expect id=undo-stack
(integer) 3
"e3"
"e2"
```

```redis solution id=undo-stack
LPUSH undo e1 e2 e3
LPOP undo
LINDEX undo 0
```

## Interview check

- **How do you implement a FIFO queue and a LIFO stack with a Redis list?**
  > Queue: `RPUSH` to enqueue, `LPOP` to dequeue (or the mirror LPUSH/RPOP). Stack: `LPUSH` and `LPOP` on the same end. All four operations are O(1).
- **What is the complexity of LINDEX and LRANGE?**
  > O(N) in the distance from the nearest end to the target; LRANGE is O(S+N) where S is the offset and N the range length. Fine for small lists or ranges near the ends; avoid on large lists.
- **What happens when a consumer LPOPs an empty list?**
  > It gets `(nil)` immediately. Consumers should use BLPOP/BRPOP to block until an element arrives instead of polling.
- **How is a Redis list implemented and why?**
  > As a quicklist: a doubly linked list whose nodes are listpacks (compact arrays of entries). This keeps push/pop at both ends O(1) while packing elements densely to save memory and cache misses.
- **What does `LPUSH k a b c` leave in the list?**
  > `c b a` — each element is pushed to the head in turn, so the last argument ends up first.
