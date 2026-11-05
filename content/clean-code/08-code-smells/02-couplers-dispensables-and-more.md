---
title: Couplers, dispensables and modern smells
description: Feature envy, inappropriate intimacy, dead code, plus smells from async, React and tests.
minutes: 11
objectives:
  - Name coupling and dispensable smells
  - Recognise framework-era smells
  - Detect magic numbers
---

## Explain it like I'm 10

More smell families: couplers, where pieces know too much about each other; dispensables, things that could just be deleted; and newer smells seen in modern codebases. Spotting them early keeps code easy to change.

Think of a class of students. Couplers are two kids who can only do homework by reading each other's diaries. Dispensables are the empty desks nobody uses but everybody walks around.

Tiny example: `order.customer.address.city.name` reaches through 4 objects; if any changes, this line breaks. And `if (score > 87)` hides a meaning behind the magic number 87; a name like `PASS_MARK` says why.

Words to know:
- **Feature envy**: a function more interested in another object's data than its own.
- **Message chain**: a long dotted chain reaching deep into other objects.
- **Dead code**: code that never runs but still costs reading time.
- **Magic number**: an unexplained literal value in code.
- **Speculative generality**: unused flexibility, which is also dispensable.
- **Modern smells**: newer warning signs such as `any` casts, async work inside `forEach` that nobody awaits, or feature flags never removed.

## Classic families

| Family | Smell | Quick test |
|---|---|---|
| Coupler | Feature envy | more foreign fields than own |
| Coupler | Inappropriate intimacy | two classes reach into each other's privates |
| Coupler | Message chain | `a.b.c.d` |
| Dispensable | Dead code | nothing references it |
| Dispensable | Speculative generality | one implementation, many hooks |
| Dispensable | Lazy class | does too little to justify its name |
| OO abuser | Refused bequest | subclass ignores what it inherits |
| OO abuser | Temporary field | field only set in some flows |

## Modern smells

| Context | Smell | Cure |
|---|---|---|
| React | prop drilling, derived state in `useState`, effects to sync state | composition, compute during render |
| Async | unawaited promises, `async` inside `forEach` | `no-floating-promises`, `no-misused-promises` (flags an async callback passed to `forEach`), `Promise.all` |
| TypeScript | `any`, `as` casts, optional everything | `unknown` + narrowing, unions |
| Python | bare `except:`, mutable defaults | specific exceptions, `None` default |
| Java | `Optional` as a field, stringly typed maps | nullable field or records |
| Tests | sleeps, shared state, assertion-free tests | fakes, fresh fixtures, real assertions |
| Config | boolean feature flags never removed | expiry and owner on each flag |

```typescript run
// async inside forEach: the loop does not wait
const order: string[] = [];
const save = async (x: number) => { await null; order.push(`saved ${x}`); };
async function bad() { [1, 2].forEach(async (x) => { await save(x); }); order.push("done"); }
async function good() { await Promise.all([3, 4].map(save)); order.push("done"); }
await bad(); await new Promise((r) => setTimeout(r, 0));
await good();
console.log(order.join(" | "));
```

## Exercise: magic number detector

Print numeric literals other than 0, 1 and -1 per line, ignoring lines that declare a `const` in UPPER_CASE. Format `line:value`.

```typescript exercise id=magic
const lines = [
  "const MAX_RETRIES = 7;",
  "if (attempts > 7) stop();",
  "total = price * 1.18 + 1;",
  "i = 0;",
];
function magic(src: string[]): string[] {
  return []; // TODO
}
console.log(magic(lines).join(" "));
```

```text expect id=magic
2:7 3:1.18
```

```typescript solution id=magic
const lines = [
  "const MAX_RETRIES = 7;",
  "if (attempts > 7) stop();",
  "total = price * 1.18 + 1;",
  "i = 0;",
];
function magic(src: string[]): string[] {
  return src.flatMap((line, i) => {
    if (/^\s*const [A-Z_]+\s*=/.test(line)) return [];
    const numbers = line.match(/\d+(\.\d+)?/g) ?? [];
    return numbers.filter((n) => !["0", "1"].includes(n)).map((n) => `${i + 1}:${n}`);
  });
}
console.log(magic(lines).join(" "));
```

## Interview check

**Q: Give a TypeScript-specific smell.**
> `as` casts on external data. Parse into a type instead.

**Q: What is wrong with deriving state in `useEffect`?**
> It causes an extra render and can drift. Compute during render, and memoize if measured.

**Q: What is refused bequest?**
> A subclass that does not want its parent's behaviour; often an LSP violation.

**Q: What is a floating promise?**
> One whose rejection and completion no one observes.

**Q: Why are stale feature flags a smell?**
> Each doubles reachable states. Give flags owners and expiry dates.
