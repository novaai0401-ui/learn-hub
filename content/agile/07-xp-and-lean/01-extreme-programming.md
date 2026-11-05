---
title: Extreme Programming
description: Values and practices, TDD, pairing, CI, refactoring.
minutes: 10
objectives:
  - List XP values and main practices
  - Explain why Scrum needs engineering practices
---

## Explain it like I'm 10

Extreme Programming, or XP, is an agile method focused on engineering practices: writing tests first, pairing, integrating code continuously, and keeping the design simple. It takes good habits and does them all the time.

Think of baking with a friend. One stirs while the other reads the recipe and spots mistakes. You taste after every step, not only at the end.

Tiny example: before writing a function to add 2 and 3, you write a test expecting 5. It fails, you write the code, and it passes. That is test-first.

Words to know:
- **Test-driven development (TDD)**: write a failing test, make it pass, tidy up.
- **Pair programming**: two people working together on one task.
- **Continuous integration**: merging and testing code many times a day.
- **Refactoring**: improving code structure without changing behaviour.
- **Small releases**: shipping working software often.
- **Kent Beck**: the person who created XP.

## XP

Kent Beck's XP (1999) has five values: **communication, simplicity, feedback, courage, respect** (respect arrived with the 2004 second edition). Key practices: pair programming (mob programming is a later relative), test-driven development, continuous integration, refactoring, small releases, collective ownership, simple design, sustainable pace, the planning game.

**TDD**: red, green, refactor. **CI** really means integrating to mainline at least daily, not merely running a build server. Scrum says nothing about engineering, and flaccid Scrum (Fowler's term) is Scrum without these practices: fast Sprints on a decaying codebase.

```js run
function add(a, b) { return a + b; }
const tests = [[1, 2, 3], [0, 0, 0], [-1, 1, 0]];
const pass = tests.filter(([a, b, e]) => add(a, b) === e).length;
console.log(`${pass}/${tests.length} green`);
```

## Exercise: test first

Implement `isDone` so all tests pass: an item is done if `tests` and `review` are both true.

```js exercise id=tdd
function isDone(x) { return false; }
console.log(isDone({ tests: true, review: true }), isDone({ tests: true, review: false }));
```

```text expect id=tdd
true false
```

```js solution id=tdd
function isDone(x) { return x.tests && x.review; }
console.log(isDone({ tests: true, review: true }), isDone({ tests: true, review: false }));
```

## Interview check

**Q: What does XP add to Scrum?**
> Engineering discipline, such as TDD, CI, pairing and refactoring. Scrum says nothing about how to build, so without these practices frequent delivery degrades code. XP supplies the means to keep Increments Done at a Sprint cadence.

**Q: Is pairing wasteful?**
> Pairing raises the cost of typing slightly, but cuts defects, spreads knowledge and shrinks reviews.

**Q: What is continuous integration really?**
> Everyone merges to mainline at least daily with fast automated checks. A build server on long-lived branches is not CI. The practice is small changes, a fast trunk, and fixing a broken build at once.

**Q: Why refactor continuously?**
> Keeps the cost of change flat; postponing it makes later change slow. Small behaviour-preserving changes, protected by tests, are cheap. Big rewrites are risky, and teams rarely get funded for them.

**Q: What is collective ownership?**
> Anyone can change any code, which reduces single points of failure. It depends on tests, CI and shared standards, otherwise people fear touching unfamiliar code. It also makes swarming on the Sprint Goal possible.
