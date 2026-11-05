---
title: Coupling, cohesion and separation of concerns
description: Low coupling and high cohesion are the measurable goals behind most principles; connascence gives you a vocabulary to rank coupling.
minutes: 14
objectives:
  - Name the kinds of coupling from worst to best
  - Name the kinds of cohesion and why functional cohesion wins
  - Use connascence to argue which coupling to remove first
---

## Explain it like I'm 10

Coupling is how much one part of code depends on another. Cohesion is how well the things inside one part belong together. Good design aims for low coupling and high cohesion.

**Picture it:** a pencil case where pens are with pens and rulers with rulers is cohesive. If your pencil only works when tied to your friend's rubber, that is tight coupling: you cannot move one without the other.

**Tiny example:** a function that takes a "mode" flag and behaves completely differently for each value is control coupling: the caller is steering its insides. Splitting it into two functions removes that. Passing a whole user object when only the email is needed is stamp coupling; pass just the email.

Connascence is a way to rank coupling, from mild (agreeing on a name) to strong (agreeing on the order of arguments or on timing).

**Words to know:**
- **Coupling**: dependence between modules.
- **Cohesion**: how related a module's contents are.
- **Separation of concerns**: keeping different jobs, like data and display, in different places.
- **Connascence**: two parts that must change together.
- **Control coupling**: passing flags that choose another module's behaviour.
- **Stamp coupling**: passing a large structure when a small part is used.

## Two forces

- **Coupling**: how much one module must know about another. Measure: if I change A, how many other
  modules must change or be retested?
- **Cohesion**: how strongly the parts *inside* one module belong together.

Goal: **low coupling between modules, high cohesion within them** (Constantine and Yourdon, 1970s
Structured Design).

| Coupling (worst → best) | Example |
|---|---|
| Content | Module reaches into another's private state (`(svc as any).cache.clear()`) |
| Common / global | Both read and write a global mutable store or `window.config` |
| Control | Passing a flag that tells the callee *what to do* (`render(data, true, false)`) |
| Stamp | Passing a whole object when the callee uses one field |
| Data | Passing only the primitive values needed |
| Message | Communicating only via events or messages |

| Cohesion (worst → best) | Example |
|---|---|
| Coincidental | `utils.ts` with date maths, a fetch wrapper and string padding |
| Logical | `handleAllInputs(kind)` switching across unrelated input types |
| Temporal | `init()` that does everything that happens at startup |
| Sequential / communicational | Steps share data or feed each other |
| Functional | Everything contributes to one well-defined task |

## Connascence: ranking coupling

Meilir Page-Jones defined connascence: two components are connascent if changing one requires
changing the other. Weaker forms are better; refactor strong forms into weaker ones.

```text
Static (visible in code), weak → strong:
  Name      both use the same name            (rename = change both)
  Type      agree on a type
  Meaning   agree that 0 means "inactive"     → replace magic values with named constants/enums
  Position  agree on argument order           → use an options object
  Algorithm agree on a hash/encoding          → share one implementation
Dynamic (only at runtime), stronger:
  Execution order, Timing, Value, Identity
```

```typescript run
// Connascence of position + meaning: callers must remember order and what `true` means
function createUserV1(name: string, admin: boolean, active: boolean, tier: number) {
  return { name, admin, active, tier };
}
console.log(createUserV1("ada", false, true, 2)); // which boolean is which?

// Weakened to connascence of name: self-describing, order-free, defaults explicit
type Tier = "free" | "pro" | "enterprise";
function createUser({ name, admin = false, active = true, tier = "free" as Tier }: { name: string; admin?: boolean; active?: boolean; tier?: Tier }) {
  return { name, admin, active, tier };
}
console.log(createUser({ name: "ada", tier: "pro" }));
```

## Separation of concerns

Dijkstra (1974) coined the phrase: study one aspect of a problem in isolation. In front-end code the
concerns are typically data fetching, state, domain rules, presentation and side effects. Note that
React's component model deliberately rejected "separate by technology" (HTML / CSS / JS files) in
favour of "separate by feature"; concerns are about *reasons to change*, not file types.

Feature folders (`features/cart/{api,model,ui}`) give high cohesion; layer folders
(`components/`, `reducers/`, `services/`) scatter one feature across the tree, so every feature
change is shotgun surgery.

## Exercise: kill the control coupling

`render(items, true)` uses a boolean flag that switches between two behaviours. Replace it with two
intention-revealing functions, `renderList(items)` (`"a, b"`) and `renderCount(items)` (`"2 items"`),
each with no flag.

```typescript exercise id=control-coupling
function render(items: string[], countOnly: boolean): string {
  if (countOnly) return `${items.length} items`;
  return items.join(", ");
}

// TODO: implement and use these instead of render(..., flag)
function renderList(items: string[]): string { return ""; }
function renderCount(items: string[]): string { return ""; }

console.log(renderList(["a", "b"]));
console.log(renderCount(["a", "b"]));
console.log(renderCount([]));
```

```text expect id=control-coupling
a, b
2 items
0 items
```

```typescript solution id=control-coupling
function renderList(items: string[]): string { return items.join(", "); }
function renderCount(items: string[]): string { return `${items.length} items`; }

console.log(renderList(["a", "b"]));
console.log(renderCount(["a", "b"]));
console.log(renderCount([]));
```

## Exercise: reduce stamp coupling

`greeting` takes the whole user but only needs the first name. Change it to take a string, and
pass `user.profile.first`.

```typescript exercise id=stamp-coupling
const user = { id: 1, profile: { first: "Ada", last: "Lovelace" }, roles: ["admin"], billing: { card: "x" } };

function greeting(u: typeof user): string {
  return `Hi ${u.profile.first}`; // TODO: depend on a string instead
}

console.log(greeting(user as any));
console.log(greeting("Grace" as any));
```

```text expect id=stamp-coupling
Hi Ada
Hi Grace
```

```typescript solution id=stamp-coupling
const user = { id: 1, profile: { first: "Ada", last: "Lovelace" }, roles: ["admin"], billing: { card: "x" } };

function greeting(firstName: string): string {
  return `Hi ${firstName}`;
}

console.log(greeting(user.profile.first));
console.log(greeting("Grace"));
```

## Interview check

**Q: Define coupling and cohesion in one sentence each.**
> Coupling is how much a module depends on the internals or decisions of other modules; cohesion is
> how closely the responsibilities inside one module belong together.

**Q: What is control coupling and how do you fix it?**
> Passing a flag that dictates the callee's behaviour (`save(data, true)`). Split into separate
> intention-revealing functions, or pass a strategy instead of a flag.

**Q: What is connascence and why is it useful in a review?**
> A taxonomy of coupling by strength (name < type < meaning < position < algorithm, then dynamic
> forms). It lets you argue objectively which coupling to weaken first, and that strong connascence
> is acceptable only within a small, local scope.

**Q: Feature folders or layer folders?**
> Feature folders keep everything that changes together in one place (high cohesion, low coupling
> between features); layer folders scatter each feature, causing shotgun surgery. Shared kernels and
> design systems stay in their own packages.

**Q: Does React violate separation of concerns by mixing markup and logic?**
> No. It separates by concern (a feature or component) rather than by technology. Markup and the logic
> that drives it change together, so co-locating them is high cohesion.
