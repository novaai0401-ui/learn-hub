---
title: Sorting, comparators and non-mutating methods
description: Why [10, 9, 1].sort() is wrong, writing stable multi-key comparators, and toSorted/with/at.
minutes: 11
objectives:
  - Write numeric, string and multi-key comparators
  - Know which array methods mutate and their ES2023 copying twins
  - Rely on sort stability
---

## Explain it like I'm 10

Sorting puts a list in order. JavaScript's sort, by default, compares items as text, which gives odd results for numbers. You fix it by giving sort a small comparing function. Some list methods change the original list; newer twins give you a sorted copy and leave the original alone.

Think of lining up kids by height. If you sorted their heights as words, "10" would come before "9" because "1" comes before "9" in the alphabet. You need a rule that compares the actual numbers.

Example: sorting 10, 9, 1 with default sort gives 1, 10, 9. With the rule "a minus b" you get 1, 9, 10. A stable sort keeps two kids of equal height in the order they were already standing.

**Words to know**
- **Comparator**: a function that says whether a comes before b (negative), after (positive), or ties (zero).
- **Multi-key sort**: sort by one field, then break ties with another.
- **Stable sort**: equal items keep their original relative order.
- **Mutating method**: one that changes the original array, like sort or reverse.
- **toSorted / with / at**: newer methods that return copies or read by position, including negative positions.

## Default sort compares strings

Without a comparator, `sort` converts elements to strings and compares UTF-16 code units. It also **mutates** the array and returns the same reference.

```js run
const nums = [10, 9, 1, 100];
console.log(JSON.stringify([...nums].sort()));            // string order
console.log(JSON.stringify([...nums].sort((a, b) => a - b)));
const words = ["éclair", "Zebra", "apple"];
console.log(JSON.stringify([...words].sort()));                         // code units: Z < a < é
console.log(JSON.stringify([...words].sort((a, b) => a.localeCompare(b, "en"))));
```

A comparator returns negative (a first), positive (b first) or 0. It must be **consistent**: `(a, b) => Math.random() - 0.5` is not a shuffle (it is biased; use Fisher–Yates), and returning booleans (`a > b`) is a bug because `false`/`true` coerce to 0/1, never negative.

## Multi-key and stable

Since ES2019 `sort` is **stable**: equal elements keep their original order. Chain keys with `||`:

```js run
const people = [
  { name: "Cy", dept: "eng", age: 30 },
  { name: "Al", dept: "ops", age: 25 },
  { name: "Bo", dept: "eng", age: 25 },
  { name: "Di", dept: "eng", age: 30 },
];
const sorted = people.toSorted((a, b) => a.dept.localeCompare(b.dept) || b.age - a.age);
console.log(sorted.map(p => p.name).join(" "));   // Cy before Di: stable
console.log(people[0].name);                      // original untouched
```

## Mutating vs copying

| Mutates | Copying twin (ES2023) |
|---|---|
| `sort` | `toSorted` |
| `reverse` | `toReversed` |
| `splice` | `toSpliced` |
| `arr[i] = v` | `arr.with(i, v)` |

Also mutating: `push`, `pop`, `shift`, `unshift`, `fill`, `copyWithin`. In React/Redux state, use the copying versions.

```js run
const a = [1, 2, 3];
console.log(JSON.stringify([a.with(-1, 99), a.toReversed(), a.toSpliced(1, 1), a]));
console.log(`${a.at(-1)} ${a.findLast(x => x < 3)}`);
```

## Exercise: sort products

Sort by `inStock` (true first), then `price` ascending, then `name` alphabetically. Do not mutate `products`. Print names joined by commas.

```js exercise id=sort-products
const products = [
  { name: "pen", price: 2, inStock: true },
  { name: "ink", price: 5, inStock: false },
  { name: "cap", price: 2, inStock: true },
  { name: "pad", price: 1, inStock: false },
  { name: "box", price: 9, inStock: true },
];
const out = products; // TODO
console.log(out.map(p => p.name).join(","));
console.log(products[0].name);
```

```text expect id=sort-products
cap,pen,box,pad,ink
pen
```

```js solution id=sort-products
const products = [
  { name: "pen", price: 2, inStock: true },
  { name: "ink", price: 5, inStock: false },
  { name: "cap", price: 2, inStock: true },
  { name: "pad", price: 1, inStock: false },
  { name: "box", price: 9, inStock: true },
];
const out = products.toSorted((a, b) =>
  (b.inStock - a.inStock) || (a.price - b.price) || a.name.localeCompare(b.name));
console.log(out.map(p => p.name).join(","));
console.log(products[0].name);
```

## Exercise: sortBy helper

Write `sortBy(arr, ...keys)` where each key is a property name, optionally prefixed with `-` for descending. Numbers compare numerically, strings with `localeCompare`. Return a new array.

```js exercise id=sort-by
function sortBy(arr, ...keys) {
  // TODO
  return arr;
}
const rows = [{ n: "b", s: 2 }, { n: "a", s: 2 }, { n: "c", s: 5 }];
console.log(sortBy(rows, "-s", "n").map(r => r.n).join(""));
console.log(sortBy(rows, "n").map(r => r.n).join(""));
```

```text expect id=sort-by
cab
abc
```

```js solution id=sort-by
function sortBy(arr, ...keys) {
  const cmp = (a, b) => (typeof a === "string" ? a.localeCompare(b) : a - b);
  return arr.toSorted((x, y) => {
    for (const raw of keys) {
      const desc = raw.startsWith("-");
      const k = desc ? raw.slice(1) : raw;
      const r = cmp(x[k], y[k]);
      if (r !== 0) return desc ? -r : r;
    }
    return 0;
  });
}
const rows = [{ n: "b", s: 2 }, { n: "a", s: 2 }, { n: "c", s: 5 }];
console.log(sortBy(rows, "-s", "n").map(r => r.n).join(""));
console.log(sortBy(rows, "n").map(r => r.n).join(""));
```

## Interview check

**Q: Why does `[10, 9, 1].sort()` give `[1, 10, 9]`?**
> The default comparator compares string forms: `"10" < "9"`. Pass `(a, b) => a - b`.

**Q: Is `Array.prototype.sort` stable?**
> Yes, required since ES2019 (V8 uses TimSort). Earlier V8 used unstable quicksort for arrays over 10 elements.

**Q: How do you shuffle correctly?**
> Fisher–Yates: loop `i` from the end, swap with a random `j` in `[0, i]`. `sort(() => Math.random() - 0.5)` is biased and inconsistent.

**Q: How would you sort without mutating state in React?**
> `arr.toSorted(cmp)` or `[...arr].sort(cmp)`. Mutating in place keeps the same reference, so memoized children and `useEffect` deps do not notice.
