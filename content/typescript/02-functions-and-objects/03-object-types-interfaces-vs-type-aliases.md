---
title: Object types, interfaces vs type aliases
description: Optional and readonly members, index signatures, and the real differences between interface and type.
minutes: 13
objectives:
  - Describe objects with optional, readonly and index-signature members
  - Choose between interface and type alias with concrete reasons
  - Explain declaration merging and when it matters
---

## Explain it like I'm 10

Most data is objects with named fields. TypeScript lets you describe their shape: which fields exist, which are optional, which cannot be changed, and what to expect for fields whose names you do not know ahead of time. There are two ways to name such a shape, interface and type, and they are mostly alike with a few real differences.

Think of a form with boxes: Name (required), Email (optional), ID (printed, cannot be changed).

Example: interface User { readonly id: number; name: string; email?: string }. A user without a name is an error; changing id is an error.

Where the picture stops working: readonly is only checked before the code runs, and it is shallow. A readonly list field cannot be swapped for a new list, but you can still push into the list.

**Words to know**
- **Object type**: a description of an object's fields and their types.
- **Optional member (?)**: a field that may be missing.
- **readonly member**: a field that cannot be reassigned.
- **Index signature**: a rule for any key, like { [key: string]: number }.
- **interface**: a named object shape that can be extended and merged.
- **type alias**: a name for any type, including unions.
- **Intersection (&)**: combining types so a value must satisfy all of them.

## Object type members

```typescript run
interface User {
  readonly id: number;        // cannot be reassigned after creation (compile-time only)
  name: string;
  email?: string;             // optional: string | undefined
  tags: string[];
  [extra: `x-${string}`]: string; // index signature: any key starting with x-
}

const u: User = { id: 1, name: "Ada", tags: ["admin"], "x-trace": "abc" };
// u.id = 2;                 // error TS2540: Cannot assign to 'id' because it is a read-only property
u.tags.push("ops");          // readonly is shallow: the array is still mutable

console.log(u.email ?? "(none)", u.tags.length, u["x-trace"]);
```

Index signatures (`[key: string]: T`) make *every* string key valid, which hides typos. Prefer
`Record<KnownKey, T>` or a `Map` when the key set is known or dynamic respectively.

## `interface` vs `type`

Both describe object shapes and are interchangeable 90% of the time. The differences that matter:

| | `interface` | `type` alias |
|---|---|---|
| Object shapes | yes | yes |
| Unions, tuples, primitives, conditional/mapped types | no | **yes** |
| Declaration merging (same name declared twice → merged) | **yes** | error: duplicate identifier |
| `extends` | `extends A, B` | intersection `A & B` |
| Error messages / hover | shows the interface name | often expands the structure |
| Performance on large hierarchies | slightly faster (cached by name) | intersections re-computed |

```typescript run
interface Shape { kind: string }
interface Shape { sides: number }          // merges with the one above – useful for augmenting libs

const square: Shape = { kind: "square", sides: 4 };
console.log(Object.keys(square).join(","));

type ID = string | number;                 // only a type alias can do this
type Pair<T> = [T, T];
type Handler = (id: ID) => void;

const ids: Pair<ID> = ["a", 2];
const h: Handler = (id) => console.log(`handling ${id}`);
ids.forEach(h);
```

**Team rule many codebases use:** `interface` for public object contracts that others may extend
(component props, plugin APIs, declaration merging into third-party modules); `type` for everything
else (unions, function types, derived/computed types).

## Extending vs intersecting

```typescript run
interface Base { id: number }
interface Timestamped extends Base { createdAt: string }

type Base2 = { id: number };
type Timestamped2 = Base2 & { createdAt: string };

const a: Timestamped = { id: 1, createdAt: "2024-01-01" };
const b: Timestamped2 = a;   // structurally identical – fully interchangeable
console.log(b.id, b.createdAt);

// Conflicting property types: `extends` errors immediately, `&` silently yields never
type Conflict = { v: string } & { v: number };   // v: never
const c = { v: "x" } as unknown as Conflict;
console.log(typeof c.v);  // runtime does not care; the type says never
```

## Exercise: optional and readonly in practice

Implement `withDefaults(partial)` that fills missing `theme` (`"light"`) and `pageSize` (`20`) and
returns a fully-populated `Settings`. Use the spread operator; do not mutate the input.

```typescript exercise id=with-defaults
interface Settings {
  readonly userId: number;
  theme: "light" | "dark";
  pageSize: number;
}

type SettingsInput = { readonly userId: number; theme?: "light" | "dark"; pageSize?: number };

function withDefaults(input: SettingsInput): Settings {
  // TODO
  return input as Settings;
}

const input: SettingsInput = { userId: 7, theme: "dark" };
const s = withDefaults(input);
console.log(`${s.userId} ${s.theme} ${s.pageSize}`);
console.log("pageSize" in input);
console.log(`${withDefaults({ userId: 1 }).theme}`);
```

```text expect id=with-defaults
7 dark 20
false
light
```

```typescript solution id=with-defaults
interface Settings {
  readonly userId: number;
  theme: "light" | "dark";
  pageSize: number;
}

type SettingsInput = { readonly userId: number; theme?: "light" | "dark"; pageSize?: number };

function withDefaults(input: SettingsInput): Settings {
  return { theme: "light", pageSize: 20, ...input };
}

const input: SettingsInput = { userId: 7, theme: "dark" };
const s = withDefaults(input);
console.log(`${s.userId} ${s.theme} ${s.pageSize}`);
console.log("pageSize" in input);
console.log(`${withDefaults({ userId: 1 }).theme}`);
```

## Exercise: index signature with a known-key escape hatch

Implement `countBy(words)` returning a `Record<string, number>` of word frequencies, then print the
keys sorted alphabetically with their counts.

```typescript exercise id=count-by
function countBy(words: string[]): Record<string, number> {
  // TODO
  return {};
}

const counts = countBy(["b", "a", "b", "c", "a", "b"]);
for (const k of Object.keys(counts).sort()) console.log(`${k}:${counts[k]}`);
```

```text expect id=count-by
a:2
b:3
c:1
```

```typescript solution id=count-by
function countBy(words: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of words) out[w] = (out[w] ?? 0) + 1;
  return out;
}

const counts = countBy(["b", "a", "b", "c", "a", "b"]);
for (const k of Object.keys(counts).sort()) console.log(`${k}:${counts[k]}`);
```

## Interview check

**Q: Name three things a `type` alias can do that an `interface` cannot.**
> Alias a union or primitive, alias a tuple, and express mapped/conditional types. (Interfaces can
> only describe object/function/class shapes.)

**Q: What is declaration merging and when do you rely on it?**
> Two `interface` declarations with the same name in the same scope merge into one. Used to augment
> library types: `declare module "express" { interface Request { user?: User } }`.

**Q: What happens with `{ v: string } & { v: number }`?**
> The intersection is valid but `v` becomes `never`; no value can satisfy it. `interface B extends A`
> with a conflicting `v` would error at the declaration instead – one reason to prefer `extends`.

**Q: Is `readonly` deep?**
> No. `readonly tags: string[]` prevents reassigning `tags` but allows `tags.push`. Use
> `readonly string[]` for the element, or a `DeepReadonly` mapped type for whole trees.
