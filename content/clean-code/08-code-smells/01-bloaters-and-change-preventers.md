---
title: Bloaters and change preventers
description: Smells of size and of change, how they feel in a repo, and a size detector.
minutes: 11
objectives:
  - Recognise bloater smells
  - Identify divergent change and shotgun surgery from history
  - Write a long parameter list detector
---

## Explain it like I'm 10

A code smell is a warning sign that something in the code might need fixing. It is not proof of a bug, just a reason to look closer. This lesson covers two families: bloaters, where things grow too big, and change preventers, where one change forces many edits.

Think of a backpack. A bloater is a backpack stuffed until it will not zip. A change preventer is when packing one extra sock means repacking the whole bag, or visiting five different bags.

Tiny example: a function with 9 parameters is a bloater. If adding a new payment type means editing 6 different files, that is shotgun surgery, a change preventer.

Words to know:
- **Long method / large class**: something doing too much to understand at once.
- **Long parameter list**: too many inputs to keep in your head.
- **Data clump**: the same few values always travelling together, begging to be one type.
- **Divergent change**: one class edited for many unrelated reasons.
- **Shotgun surgery**: one change scattered across many places.

A smell is a **hint**, not a bug: a reason to look closer. The summary table lives in the
[smells and refactoring catalogue](/learn/design-principles/09-clean-code-and-refactoring/03-code-smells-and-refactoring-catalogue). Here we look at how to detect them.

## Bloaters

Long function, large class, long parameter list, primitive obsession, data clumps. They grow slowly: each addition is reasonable, so nobody stops.
A data clump test: remove one value from the group; if the rest stops making sense, they are one concept.

A **god class** is the large class at its extreme: it knows too much and everyone depends on it. Find it by mixed vocabulary, by groups of fields used only by groups of methods, and by churn. Do not rewrite it in one go. Pin it with tests, then use Extract Class along those field groups, one group at a time, leaving delegating methods so callers migrate gradually.

## Change preventers

**Divergent change**: one module changes for many reasons. **Shotgun surgery**: one reason changes many modules. They are mirror images, and version control shows them: files that always
appear in the same commits are hidden coupling.

```typescript run
const commits = [["price.ts", "tax.ts", "ui.ts"], ["price.ts", "tax.ts"], ["ui.ts"], ["price.ts", "tax.ts"]];
const pairs = new Map<string, number>();
for (const files of commits)
  for (let i = 0; i < files.length; i++)
    for (let j = i + 1; j < files.length; j++) {
      const key = [files[i], files[j]].sort().join("+");
      pairs.set(key, (pairs.get(key) ?? 0) + 1);
    }
console.log([...pairs].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join("\n"));
```

`price.ts` and `tax.ts` changing together 3 of 4 times suggests they should live together or share a concept. Tools such as CodeScene mine this as "temporal coupling".

## Exercise: detect long parameter lists

Print names of function declarations with more than `max` parameters, using a regex over source. (Real tools use an AST; see the smell detector lesson.)

```typescript exercise id=params
const src = `function a(x, y) {}
function createUser(name, email, age, admin, locale) {}
function b() {}
function move(x, y, z, w) {}`;
function longParams(code: string, max: number): string[] {
  return []; // TODO
}
console.log(longParams(src, 3).join(","));
```

```text expect id=params
createUser,move
```

```typescript solution id=params
const src = `function a(x, y) {}
function createUser(name, email, age, admin, locale) {}
function b() {}
function move(x, y, z, w) {}`;
function longParams(code: string, max: number): string[] {
  const found: string[] = [];
  for (const m of code.matchAll(/function\s+(\w+)\s*\(([^)]*)\)/g)) {
    const count = m[2].trim() === "" ? 0 : m[2].split(",").length;
    if (count > max) found.push(m[1]);
  }
  return found;
}
console.log(longParams(src, 3).join(","));
```

## Interview check

**Q: What is a code smell?**
> A surface pattern suggesting a deeper problem. It prompts investigation, not automatic change.

**Q: Divergent change versus shotgun surgery?**
> One module with many reasons to change, versus one reason touching many modules.

**Q: How can git history reveal smells?**
> Change frequency finds hot spots and co-change finds hidden coupling.

**Q: How would you fix a god class?**
> Characterize it, find clusters of fields and the methods that use them, extract one class per cluster, and delegate until callers have moved.

**Q: How do you spot a data clump?**
> The same fields recur together, and dropping one makes the others meaningless.

**Q: Can a long function be fine?**
> Yes: a linear state table or a long switch of parallel simple cases is easy to read.
