---
title: Green strategies and the transformation priority premise
description: Fake it, triangulate, obvious implementation, and Uncle Bob's ordered transformations.
minutes: 12
objectives:
  - Use Beck's three green strategies
  - List the transformations in order
  - Pick the next test to avoid an impasse
---

## Explain it like I'm 10

When a test is red, there are three ways to make it green. Fake it by returning the exact answer. Triangulate by adding a second example that forces real logic. Or write the obvious implementation straight away. The transformation priority premise lists small code changes in order, from simplest to most complex, to guide each step.

It is like learning a song. At first you hum one note to get going, that is faking it. Hearing a second line shows the real tune, that is triangulating. If you already know the song, you just sing it.

Tiny example: test "add(2, 3) is 5". Fake it: return 5. Add "add(1, 1) is 2", which forces return a plus b. The change from "return a constant" to "return a variable" is a simple transformation; adding a loop is a bigger one.

Words to know:
- Fake it: return a constant to pass the test.
- Triangulate: add examples until a general solution is needed.
- Obvious implementation: write the real solution when it is clear.
- Transformation: a small change in what the code does, like constant to variable.
- TPP: the transformation priority premise, an ordered list of such changes.
- Kent Beck: the engineer who described these green strategies.

## Three ways to get green (Beck)

1. **Fake it**: return a constant, then replace with variables as duplication appears.
2. **Triangulate**: add a second example that forces generalisation.
3. **Obvious implementation**: if you know it, type it. Drop back to smaller steps when surprised.

Step size is a dial, not a dogma.

## The transformation priority premise

Refactorings change structure and not behaviour. Robert Martin named the opposite: **transformations** change behaviour by moving code from specific to generic. His 2013 premise lists them roughly from simple to complex (his own ordering is approximate):

1. No code → code using nil
2. Nil → constant
3. Constant → more complex constant
4. Constant → variable or argument
5. Adding unconditional statements
6. Unconditional → if
7. Scalar → array
8. Array → container
9. Statement → recursion
10. If → while
11. Expression → function
12. Variable → assignment

The heuristic: prefer the higher-priority (simpler) transformation, and choose the next *test* that allows it. If you must jump to a big transformation, you may have chosen the wrong test.

His companion post, "Transformation Priority and Sorting", explores the idea on a sort kata: the transformations you prefer steer which algorithm emerges. Read it before quoting specifics. It is a premise, not a proven result; he says the list is only roughly ordered and that the order is likely not correct.

```typescript run
// Word wrap: the kata often cited for hitting an impasse if tests come in the wrong order.
const steps: [string, (s: string, w: number) => string][] = [
  ["nil -> constant", () => ""],
  ["constant -> argument", (s) => s],
  ["unconditional -> if", (s, w) => (s.length <= w ? s : s.slice(0, w) + "\n" + s.slice(w))],
  ["statement -> recursion", function wrap(s, w): string {
    if (s.length <= w) return s;
    const sp = s.lastIndexOf(" ", w);
    const cut = sp > 0 ? sp : w;
    return s.slice(0, cut) + "\n" + wrap(s.slice(cut).trimStart(), w);
  }],
];
const tests: [string, number, string][] = [["", 5, ""], ["word", 5, "word"], ["longerword", 6, "longer\nword"], ["hi there you", 6, "hi\nthere\nyou"]];
for (const [label, f] of steps) {
  const pass = tests.filter(([s, w, want]) => f(s, w) === want).length;
  console.log(`${label.padEnd(24)} ${pass}/${tests.length}`);
}
```

## Exercise: label the transformation

For each change print its priority number from the list.

```typescript exercise id=tpp
const changes = [
  { from: "return 0", to: "return n" },            // constant -> argument
  { from: "return n", to: "if (n<0) ...; return n" }, // unconditional -> if
  { from: "if (x) f()", to: "while (x) f()" },     // if -> while
];
console.log(changes.map(() => 0).join(" ")); // TODO
```

```text expect id=tpp
4 6 10
```

```typescript solution id=tpp
const changes = [
  { from: "return 0", to: "return n", p: 4 },
  { from: "return n", to: "if (n<0) ...; return n", p: 6 },
  { from: "if (x) f()", to: "while (x) f()", p: 10 },
];
console.log(changes.map((c) => c.p).join(" "));
```

## Interview check

**Q: Fake it versus triangulate?**
> Fake it returns a constant and removes duplication by refactoring. Triangulate needs a second example to force generalising.

**Q: What is the TPP?**
> An ordered list of behaviour-changing code transformations. You prefer simple ones and choose tests accordingly.

**Q: What is a TDD impasse?**
> A next test that needs a huge rewrite. Back out, choose a simpler test, or refactor first.

**Q: Must every step be tiny?**
> No, step size follows confidence. Shrink it when surprised.

**Q: Is TPP proven?**
> No, it is a heuristic. Martin himself calls the order approximate.
