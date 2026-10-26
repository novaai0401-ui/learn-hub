---
title: Lists and tuples under the hood
description: Dynamic arrays, amortised append, O(n) insert at the front, tuple packing and when to prefer which.
minutes: 12
objectives:
  - Describe list as a dynamic array and derive the cost of common operations
  - Use list methods (append, extend, insert, pop, remove, index, count) correctly
  - Choose tuple vs list and use tuples as records and dict keys
---

## A list is a dynamic array of references

CPython's list stores pointers to objects in a contiguous, over-allocated array. That gives O(1)
indexing and amortised O(1) `append`, but O(n) `insert(0, x)`, `pop(0)` and `remove`.

```python run
nums = [3, 1, 4]
nums.append(1)            # amortised O(1)
nums.extend([5, 9])       # O(k)
nums.insert(0, 2)         # O(n): shifts everything
print(nums)
print(nums.pop())         # O(1) from the end
print(nums.pop(0))        # O(n) from the front
nums.remove(4)            # O(n): finds first 4 then shifts
print(nums, nums.index(1), nums.count(1))
print(len(nums), 9 in nums)   # `in` is O(n) on a list
```

| Operation | Cost |
|---|---|
| `lst[i]`, `lst[i] = v`, `len`, `append`, `pop()` | O(1) |
| `insert`, `pop(0)`, `remove`, `in`, `index`, `min`/`max` | O(n) |
| `lst[a:b]` | O(b−a) copy |
| `sort` | O(n log n) |

Need a queue? Use `collections.deque` (O(1) at both ends), not `list.pop(0)`.

## Methods that mutate return None

`sort`, `reverse`, `append`, `extend` return `None`. The classic bug is `x = lst.sort()`.

```python run
lst = [3, 1, 2]
result = lst.sort()
print(result, lst)            # None [1, 2, 3]
print(sorted([3, 1, 2]))      # the non-mutating version returns a new list
lst.reverse(); print(lst)
print(lst[::-1], list(reversed(lst)))   # non-mutating reversals
```

## append vs extend vs +

```python run
a = [1, 2]
a.append([3, 4]); print(a)      # nested!
b = [1, 2]
b.extend([3, 4]); print(b)      # flattened in
c = [1, 2] + [3, 4]; print(c)   # new list
d = [0] * 3; print(d)
```

## Tuples: immutable, hashable, lightweight records

```python run
point = (3, 4)
x, y = point
print(x, y, point[0], len(point))
single = (5,)                   # the comma makes the tuple, not the parens
print(type(single).__name__, type((5)).__name__)
locations = {(0, 0): "origin", (1, 2): "A"}      # tuple keys
print(locations[(1, 2)])
t = (1, [2, 3])
t[1].append(4)                  # the tuple is immutable; its element is not
print(t)
try:
    hash(t)
except TypeError as e:
    print("TypeError:", e)
```

Tuples signal "fixed structure, heterogeneous fields" (a record); lists signal "variable length,
homogeneous items". Tuples are also slightly smaller and faster to construct.

## Exercise 1: rotate a list

Return a new list rotated right by `k` positions using slicing (handle `k` larger than the
length).

```python exercise id=rotate
def rotate(lst, k):
    # TODO
    return lst

print(rotate([1, 2, 3, 4, 5], 2))
print(rotate([1, 2, 3], 4))
print(rotate([], 3))
```

```text expect id=rotate
[4, 5, 1, 2, 3]
[3, 1, 2]
[]
```

```python solution id=rotate
def rotate(lst, k):
    if not lst:
        return []
    k %= len(lst)
    return lst[-k:] + lst[:-k] if k else lst[:]

print(rotate([1, 2, 3, 4, 5], 2))
print(rotate([1, 2, 3], 4))
print(rotate([], 3))
```

## Exercise 2: remove all occurrences in place

Remove every `target` from `lst` **in place** (the caller's list must change) in O(n), without
creating a second list for the result. Hint: slice assignment `lst[:] = ...` or two-pointer
compaction.

```python exercise id=removeall
def remove_all(lst, target):
    # TODO: modify lst in place
    pass

data = [1, 2, 1, 3, 1]
alias = data
remove_all(data, 1)
print(data, alias is data)
```

```text expect id=removeall
[2, 3] True
```

```python solution id=removeall
def remove_all(lst, target):
    write = 0
    for x in lst:
        if x != target:
            lst[write] = x
            write += 1
    del lst[write:]

data = [1, 2, 1, 3, 1]
alias = data
remove_all(data, 1)
print(data, alias is data)
```

## Interview check

- **Why is `list.append` O(1) amortised?**
  > The underlying array is over-allocated geometrically; most appends write into spare capacity, and the occasional O(n) resize is spread over many cheap appends.
- **Why is `pop(0)` slow and what should you use instead?**
  > It shifts all remaining elements left: O(n). Use `collections.deque.popleft()`, which is O(1).
- **Is a tuple always hashable?**
  > Only if all its elements are hashable. `(1, [2])` raises `TypeError` on `hash` because the list inside is unhashable.
- **What does `lst.sort()` return?**
  > `None`. It sorts in place. `sorted(lst)` returns a new list and works on any iterable.
- **How is `(5)` different from `(5,)`?**
  > `(5)` is the integer 5 in parentheses; `(5,)` is a one-element tuple. The comma creates the tuple.
