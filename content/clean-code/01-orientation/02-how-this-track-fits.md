---
title: How this track fits with Design Principles
description: What is taught here, what lives in Design Principles, and a mental map of the levels of cleanliness.
minutes: 6
objectives:
  - Find SOLID and patterns in the right track
  - Place each practice at a level from line to system
---

## Explain it like I'm 10

This track is about the small, everyday choices inside code: names, functions, comments, errors. A sister track, Design Principles, is about the bigger shape: how parts of a system depend on each other. You need both, because good bricks in a bad building still fall down, and a good plan built from crumbly bricks does too.

Picture building a house. The architect decides where the rooms go (design). The builder decides how each wall is laid, straight and neat (clean code). A crooked wall is annoying; a kitchen placed with no door is much worse to fix later.

Tiny example: renaming a variable from `d` to `daysLate` takes 1 minute. Moving a whole module because it depends on the wrong thing might take 1 week. So big-shape mistakes cost the most.

Words to know:
- **Design principle**: a rule of thumb about how parts of a system fit together.
- **Clean-code practice**: a habit for writing one function or file well.
- **Level**: how zoomed in you are, from a single line up to the whole system.
- **Style debate**: arguing about cosmetic choices that a tool could just decide.

## Two tracks, different grain

The [Design Principles track](/learn/design-principles/01-orientation/01-what-and-why) teaches SOLID, GoF patterns,
coupling, and low-level design. This track works at a finer grain: the line, the function, the file, the pull
request. Where a topic is already taught there, we link instead of repeating:

| Topic | Taught in |
|---|---|
| SOLID | [Single responsibility](/learn/design-principles/02-solid/01-single-responsibility) and following lessons |
| Coupling and cohesion | [Coupling and cohesion](/learn/design-principles/03-core-principles/02-coupling-cohesion-and-separation-of-concerns) |
| Law of Demeter | [Tell, don't ask](/learn/design-principles/03-core-principles/03-law-of-demeter-and-tell-dont-ask) |
| Patterns | [Strategy and Command](/learn/design-principles/07-behavioral-patterns/01-strategy-and-command) and neighbours |
| Hexagonal architecture | [Hexagonal, ACL and events](/learn/design-principles/10-api-design-and-ddd/04-hexagonal-architecture-acl-and-events) |

What is added here: depth on naming and comments, boundaries, a fuller smell catalogue with detectors you build,
legacy techniques, test design, metrics, tooling, review practice, and the serious arguments **against** clean-code
dogma.

## Levels

```text
line       naming, expressions, formatting
function   size, parameters, side effects
module     cohesion, data shape, errors, boundaries
system     dependency direction, concurrency
team       review, tooling, metrics
```

A common seniority signal: juniors argue about the top rows, seniors spend their attention lower down, because
a bad name costs minutes and a wrong dependency direction costs quarters.

```typescript run
const levels = ["line", "function", "module", "system", "team"];
console.log(levels.map((l, i) => `${i + 1}. ${l}`).join("\n"));
```

## On originality

The books by Martin, Fowler, Feathers and Ousterhout are named as sources of ideas. The examples and wording in
this track are our own, so you should read the originals too; they disagree with each other in useful ways.

## Interview check

**Q: What is the difference between a design principle and a clean-code practice?**
> Grain. Principles guide how modules relate. Clean-code practices guide how a reader moves through lines and functions. They overlap at the module.

**Q: Where would you spend review attention first?**
> Correctness, then design and dependency direction, then tests, then readability. Formatting belongs to tools.

**Q: Name books that disagree with each other.**
> Clean Code favours very small functions. A Philosophy of Software Design favours deep modules and warns against over-splitting.

**Q: Which level has the highest cost when wrong?**
> Usually system level, because dependency direction spreads through everything that imports it.

**Q: Why is style debate a low-value activity?**
> A formatter settles it with no human attention, so people can review what tools cannot.
