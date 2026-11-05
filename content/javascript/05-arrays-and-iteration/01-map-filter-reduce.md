---
title: map, filter and reduce
description: The core array transforms, reduce as the universal fold, and when a plain loop is the better answer.
minutes: 12
objectives:
  - Choose map/filter/reduce/find/some/every for the job
  - Use reduce to group, index and count
  - Avoid the classic reduce and map pitfalls
---

## Explain it like I'm 10

Arrays are lists, and three tools cover most things you do with lists. Map changes every item into something new. Filter keeps only the items that pass a test. Reduce walks through the list and builds up one result, like a total.

Picture a fruit stand. Map is peeling every apple. Filter is keeping only the red apples. Reduce is putting each apple on a scale one by one to get the total weight.

Example: prices 2, 5, 8. Map with "double it" gives 4, 10, 16. Filter "more than 3" gives 5, 8. Reduce "add up, starting at 0" gives 15.

**Words to know**
- **Array**: an ordered list of values.
- **map**: makes a new list by transforming each item.
- **filter**: makes a new list with only items that pass a test.
- **reduce**: combines all items into one value, using a running total called the accumulator.
- **Initial value**: the starting point given to reduce; leaving it out causes bugs on empty lists.
- **find / some / every**: get the first match / ask if any match / ask if all match.

## The vocabulary

| Method | Returns | Mutates? |
|---|---|---|
| `map(fn)` | new array, same length | no |
| `filter(fn)` | new array, subset | no |
| `reduce(fn, init)` | any value | no |
| `find` / `findIndex` / `findLast` | first match / index | no |
| `some` / `every` | boolean, short-circuits | no |
| `forEach` | `undefined` (cannot `break`) | no |
| `flat(depth)` / `flatMap(fn)` | new flattened array | no |

```js run
const orders = [
  { id: 1, user: "ada", total: 30, paid: true },
  { id: 2, user: "bob", total: 15, paid: false },
  { id: 3, user: "ada", total: 45, paid: true },
];
const revenue = orders.filter(o => o.paid).map(o => o.total).reduce((a, b) => a + b, 0);
console.log(`revenue=${revenue} anyUnpaid=${orders.some(o => !o.paid)} allBig=${orders.every(o => o.total > 10)}`);
console.log(orders.find(o => o.user === "bob").id);
console.log([[1, 2], [3, [4]]].flat(Infinity));
console.log(["a b", "c"].flatMap(s => s.split(" ")));
```

## reduce: always pass the initial value

Without `init`, reduce uses element 0 as the accumulator and **throws on an empty array**. It also makes the accumulator type implicit. Always pass it.

```js run
try { [].reduce((a, b) => a + b); } catch (e) { console.log(e.constructor.name); }
const byUser = orders => orders.reduce((acc, o) => {
  (acc[o.user] ??= []).push(o.id);
  return acc;
}, {});
console.log(byUser([{ id: 1, user: "ada" }, { id: 2, user: "bob" }, { id: 3, user: "ada" }]));
```

> Modern engines have `Object.groupBy(items, fn)` (ES2024), returning a null-prototype object. Interviewers still want the reduce version.

## Classic pitfall: `["1","2","3"].map(parseInt)`

`map` passes `(value, index, array)`. `parseInt` takes `(string, radix)`, so you get `parseInt("2", 1)` = NaN.

```js run
console.log(JSON.stringify(["1", "2", "3"].map(parseInt)));
console.log(JSON.stringify(["1", "2", "3"].map(Number)));
```

Also: `forEach` with `async` callbacks does not await anything, and `reduce` that spreads the accumulator each step (`{...acc, [k]: v}`) is O(n²).

## Exercise: count words

Use `reduce` to return an object of word counts (lowercased, split on spaces) for the sentence.

```js exercise id=word-count
const text = "the cat and the hat and the bat";
const counts = {}; // TODO: reduce
console.log(counts);
```

```text expect id=word-count
{
  "the": 3,
  "cat": 1,
  "and": 2,
  "hat": 1,
  "bat": 1
}
```

```js solution id=word-count
const text = "the cat and the hat and the bat";
const counts = text.toLowerCase().split(" ").reduce((acc, w) => {
  acc[w] = (acc[w] ?? 0) + 1;
  return acc;
}, {});
console.log(counts);
```

## Exercise: map and filter via reduce

Implement `myMap(arr, fn)` and `myFilter(arr, fn)` using only `reduce`. Pass `(value, index)` to `fn`.

```js exercise id=reduce-map-filter
function myMap(arr, fn) { /* TODO */ return []; }
function myFilter(arr, fn) { /* TODO */ return []; }
console.log(JSON.stringify(myMap([1, 2, 3], (x, i) => x * 10 + i)));
console.log(JSON.stringify(myFilter([1, 2, 3, 4], x => x % 2 === 0)));
```

```text expect id=reduce-map-filter
[10,21,32]
[2,4]
```

```js solution id=reduce-map-filter
function myMap(arr, fn) { return arr.reduce((acc, x, i) => { acc.push(fn(x, i)); return acc; }, []); }
function myFilter(arr, fn) { return arr.reduce((acc, x, i) => { if (fn(x, i)) acc.push(x); return acc; }, []); }
console.log(JSON.stringify(myMap([1, 2, 3], (x, i) => x * 10 + i)));
console.log(JSON.stringify(myFilter([1, 2, 3, 4], x => x % 2 === 0)));
```

## Exercise: chunk

Write `chunk(arr, size)` (lodash's `_.chunk`): split into arrays of `size` elements, the last one holding the remainder. Do not mutate the input. Throw `RangeError("size must be a positive integer")` when `size` is not a positive integer, instead of looping forever on `0`.

```js exercise id=chunk
function chunk(arr, size) {
  // TODO
  return [arr];
}
const src = [1, 2, 3, 4, 5];
console.log(JSON.stringify(chunk(src, 2)));
console.log(JSON.stringify(chunk(src, 5)));
console.log(JSON.stringify(chunk(src, 9)));
console.log(JSON.stringify(chunk([], 3)));
console.log(JSON.stringify(src));
try { chunk(src, 0); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

```text expect id=chunk
[[1,2],[3,4],[5]]
[[1,2,3,4,5]]
[[1,2,3,4,5]]
[]
[1,2,3,4,5]
RangeError: size must be a positive integer
```

```js solution id=chunk
function chunk(arr, size) {
  if (!Number.isInteger(size) || size <= 0) throw new RangeError("size must be a positive integer");
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
const src = [1, 2, 3, 4, 5];
console.log(JSON.stringify(chunk(src, 2)));
console.log(JSON.stringify(chunk(src, 5)));
console.log(JSON.stringify(chunk(src, 9)));
console.log(JSON.stringify(chunk([], 3)));
console.log(JSON.stringify(src));
try { chunk(src, 0); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

## Interview check

**Q: What does `["1","2","3"].map(parseInt)` return and why?**
> `[1, NaN, NaN]`: the index becomes the radix. `parseInt("2", 1)` and `parseInt("3", 2)` are invalid.

**Q: `forEach` vs `map`?**
> `map` builds and returns a new array; `forEach` returns `undefined` and is for side effects. Neither can `break`; use `for...of`, `some` or `find` to stop early.

**Q: Is chaining `filter().map()` slow?**
> It allocates an intermediate array and walks twice. Usually irrelevant; on hot paths with large arrays, a single `reduce` or `for` loop is faster. Clarity first, measure before optimizing.

**Q: How do you handle holes in sparse arrays?**
> `map`/`forEach`/`filter`/`reduce` skip holes; `for...of`, spread and `Array.from` treat them as `undefined`. Avoid sparse arrays.
