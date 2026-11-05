---
title: Card sorting and tree testing
description: Generate a structure with card sorts and validate it with tree tests.
minutes: 12
objectives:
  - Distinguish open, closed and hybrid card sorts
  - Compute a similarity matrix
  - Read tree test success and directness
---

## Explain it like I'm 10

Card sorting asks users to group topics on cards in ways that make sense to them, which helps you create a structure. Tree testing then checks a structure by asking users to find things in a plain text menu, with no design to distract them.

It is like tidying a toy cupboard. First you ask the children to put toys into piles that feel right: maybe "outdoor" and "building". Then you label shelves and test: "where would you look for the kite?" If most go to the wrong shelf, the labels need work.

Tiny example: in a tree test, 20 users are asked to find "change password". 14 go to Account, then Security, and succeed: 70 percent success. 6 go to Settings first, which suggests a label problem.

Words to know:
- Card sorting: users group topics written on cards.
- Open card sort: users make and name their own groups.
- Closed card sort: users place cards into given groups.
- Tree testing: finding items in a text-only menu structure.
- Success rate: share of users who find the right place.
- Directness: share who got there without going back.

## Card sorting generates

Participants group labelled cards. **Open**: they name groups, which reveals mental models. **Closed**: groups are
given, which tests fit. **Hybrid**: both. About 15 to 30 participants gives stable clusters. Analysis uses a
similarity matrix: the percentage of participants who placed two cards together.

```js run
const sorts = [[["Invoices", "Receipts"], ["Profile", "Password"]],
               [["Invoices", "Receipts", "Profile"], ["Password"]],
               [["Invoices", "Receipts"], ["Profile"], ["Password"]]];
const together = (a, b) => sorts.filter(s => s.some(g => g.includes(a) && g.includes(b))).length / sorts.length;
console.log(together("Invoices", "Receipts").toFixed(2));
console.log(together("Profile", "Password").toFixed(2));
```

## Tree testing validates

Tree testing (reverse card sort) gives participants a task and a bare text hierarchy with no visual design.
Report **success** (right place), **directness** (no backtracking) and **first click**. Fix the worst tasks and
re-test. Run the card sort first, and the tree test after.

## Exercise

```js exercise id=tree
// results: {ok, backtracked}. Print success% and directness% (share of all, ok without backtracking).
const r = [{ ok: true, backtracked: false }, { ok: true, backtracked: true }, { ok: false, backtracked: true }, { ok: true, backtracked: false }];
function score(rs) {
  return [0, 0];
}
console.log(score(r).join(" "));
```

```text expect id=tree
75 50
```

```js solution id=tree
const r = [{ ok: true, backtracked: false }, { ok: true, backtracked: true }, { ok: false, backtracked: true }, { ok: true, backtracked: false }];
function score(rs) {
  const pct = f => (rs.filter(f).length / rs.length) * 100;
  return [pct(x => x.ok), pct(x => x.ok && !x.backtracked)];
}
console.log(score(r).join(" "));
```

## Interview check

**Q: Card sort versus tree test?**

> Card sort generates a structure from users; tree test validates a structure without visual influence.

**Q: Open versus closed?**

> Open finds mental models; closed checks whether content fits given categories.

**Q: What is directness?**

> Share of participants who got there without backing up. High success with low directness signals misleading labels.

**Q: What does first click tell you?**

> Getting the first click right strongly predicts task success, so it locates the failing branch.

**Q: Limit of card sorting?**

> It only shows grouping, and says nothing about whether labels work in a real page.

