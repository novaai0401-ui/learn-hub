---
title: Extract, inline, rename and move
description: The workhorse moves, and pipelines in place of loops.
minutes: 11
objectives:
  - Apply extract variable and function
  - Use inline as a refactoring too
  - Replace loops with pipelines, knowing when not to
---

## Explain it like I'm 10

Four small moves do most refactoring work. Extract pulls lines into a new named piece. Inline does the opposite, folding a pointless piece back in. Rename gives something a clearer name. Move puts code where it belongs.

Think of tidying a toy box. You group the Lego into its own bag (extract), tip out a bag that only had one toy (inline), relabel bags so the label is true (rename), and put the doll clothes with the dolls (move).

Tiny example: a 40-line `printReport` has 10 lines adding up totals. Extract them into `calculateTotals()`. The printed output stays exactly the same, and now the totals can be tested alone.

Words to know:
- **Extract function / variable**: give a chunk of code or an expression its own name.
- **Inline**: replace a call with its body when the name adds nothing.
- **Rename**: change a name everywhere, ideally with the editor's safe rename tool.
- **Move function / field**: shift code to the module or class that uses it most.
- **Output locked**: the result must not change while you refactor.

## The workhorses

| Move | Use when | Reverse |
|---|---|---|
| Extract variable | an expression needs a name | Inline variable |
| Extract function | a block has a purpose | Inline function |
| Rename | the name lies or is vague | |
| Move function | it envies another module | |
| Split loop | one loop does two jobs | |
| Replace loop with pipeline | it is filter, map and reduce | |

Inlining is underused: remove indirection that does not earn its keep.

```typescript run
type Emp = { name: string; dept: string; salary: number; active: boolean };
const staff: Emp[] = [
  { name: "A", dept: "eng", salary: 100, active: true },
  { name: "B", dept: "eng", salary: 200, active: false },
  { name: "C", dept: "ops", salary: 50, active: true },
];

// Before: one loop, two jobs
function statsV1(list: Emp[]) {
  let pay = 0; const names: string[] = [];
  for (const e of list) { if (e.active) { pay += e.salary; if (e.dept === "eng") names.push(e.name); } }
  return `${pay} ${names.join()}`;
}
// After: split, then pipeline
function stats(list: Emp[]) {
  const active = list.filter((e) => e.active);
  const pay = active.reduce((sum, e) => sum + e.salary, 0);
  const engineers = active.filter((e) => e.dept === "eng").map((e) => e.name);
  return `${pay} ${engineers.join()}`;
}
console.log(statsV1(staff), "|", stats(staff));
```

The split version iterates more than once. That is nearly always fine, and you optimise a measured hot path only.

## Exercise: refactor a report (output locked)

Clean up `summary` with pipelines and named helpers. Output must remain identical, including for an empty list. The last line checks the source: no `for` or `concat`, and `filter` and `reduce` are in use inside `summary`. Note the rule: `refunded` orders are excluded; `vip` gets priority sorting by total descending.

```typescript exercise id=pipe
const orders = [
  { id: 1, cust: "a", total: 30, refunded: false, vip: false },
  { id: 2, cust: "b", total: 50, refunded: true, vip: true },
  { id: 3, cust: "c", total: 20, refunded: false, vip: true },
  { id: 4, cust: "d", total: 90, refunded: false, vip: false },
];
function summary(o: typeof orders) {
  const a = [];
  for (let i = 0; i < o.length; i++) { if (!o[i].refunded) a.push(o[i]); }
  const v = []; const r = [];
  for (let i = 0; i < a.length; i++) { if (a[i].vip) v.push(a[i]); else r.push(a[i]); }
  v.sort((x, y) => y.total - x.total); r.sort((x, y) => y.total - x.total);
  let s = 0; for (let i = 0; i < a.length; i++) s += a[i].total;
  return v.concat(r).map((x) => x.id).join(",") + " total=" + s;
}
console.log(summary(orders));
const src = summary.toString();
console.log(summary([]), "|", /\bfor\b|\bconcat\b/.test(src), /filter/.test(src) && /reduce/.test(src));
```

```text expect id=pipe
3,4,1 total=140
 total=0 | false true
```

```typescript solution id=pipe
const orders = [
  { id: 1, cust: "a", total: 30, refunded: false, vip: false },
  { id: 2, cust: "b", total: 50, refunded: true, vip: true },
  { id: 3, cust: "c", total: 20, refunded: false, vip: true },
  { id: 4, cust: "d", total: 90, refunded: false, vip: false },
];
type Order = (typeof orders)[number];
const byPriority = (a: Order, b: Order) => Number(b.vip) - Number(a.vip) || b.total - a.total;
function summary(all: Order[]) {
  const billable = all.filter((order) => !order.refunded);
  const ids = [...billable].sort(byPriority).map((order) => order.id).join(",");
  const total = billable.reduce((sum, order) => sum + order.total, 0);
  return `${ids} total=${total}`;
}
console.log(summary(orders));
const src = summary.toString();
console.log(summary([]), "|", /\bfor\b|\bconcat\b/.test(src), /filter/.test(src) && /reduce/.test(src));
```

## Interview check

**Q: Top refactorings you teach a team?**
> Rename, extract function, inline, move, introduce parameter object, replace conditional with polymorphism or data.

**Q: When is a plain loop better than a pipeline?**
> Early exit, complex state across iterations, or a measured hot path.

**Q: Why are IDE refactorings safer?**
> They use semantic analysis, so all references change. Dynamic access can still escape them.

**Q: When would you inline a function?**
> When its name adds nothing over its body, or to reshape before extracting better.

**Q: Does splitting a loop hurt performance?**
> Slightly more passes, same big-O. It rarely matters. Refactor first, then optimise with a profiler if needed.
