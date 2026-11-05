---
title: Template literal types
description: Build and parse string types - route params, CSS units, event names - with the intrinsic Uppercase/Capitalize helpers.
minutes: 12
objectives:
  - Compose string literal unions with template literal types
  - Parse strings with infer inside template literals
  - Use Uppercase, Lowercase, Capitalize, Uncapitalize
---

## Explain it like I'm 10

Template literal types build and take apart text at the type level. You can say "a string that starts with 'on' then an event name", or "a number followed by 'px'". TypeScript also has helpers to change the case of text types.

Think of fridge magnet letters with fixed slots: "on" + ___. Only words that fit the slot pattern are allowed.

Example: type EventName = `on${"Click" | "Hover"}` gives "onClick" | "onHover". A route "/user/:id" can be parsed so TypeScript knows the parameter is called id.

**Words to know**
- **Template literal type**: a string type written with backticks and ${} placeholders.
- **Intrinsic string helpers**: Uppercase, Lowercase, Capitalize, Uncapitalize.
- **Parsing with infer**: matching a pattern to extract parts of a string type.
- **Union expansion**: placeholders with unions produce every combination.

## Composing strings at the type level

```typescript run
type Size = "sm" | "md" | "lg";
type Color = "red" | "blue";
type ClassName = `${Size}-${Color}`;    // "sm-red" | "sm-blue" | "md-red" | ... (cross product: 6 members)

type CssLength = `${number}px` | `${number}rem` | `${number}%`;

const cls: ClassName = "md-blue";
const w: CssLength = "12px";
// const bad: CssLength = "12em";  // error TS2322 (note: "12 px" is ACCEPTED: "12 " converts to a number)

function toRem(px: `${number}px`): `${number}rem` {
  return `${parseFloat(px) / 16}rem`;
}
console.log(cls, w, toRem("32px"));
```

Cross products grow fast: four unions of 10 members give 10,000 strings. TypeScript refuses above
100,000 members.

## Intrinsic string helpers

```typescript run
type Ev = "click" | "focus";
type Handler = `on${Capitalize<Ev>}`;   // "onClick" | "onFocus"
type Shout = Uppercase<"hello">;        // "HELLO"
type Lower = Lowercase<"HELLO">;        // "hello"
type Un = Uncapitalize<"OnClick">;      // "onClick"

const handlers: Record<Handler, () => string> = {
  onClick: () => "clicked",
  onFocus: () => "focused",
};
const name = (ev: Ev): Handler => `on${ev[0].toUpperCase()}${ev.slice(1)}` as Handler;
console.log(handlers[name("click")](), handlers[name("focus")]());
```

## Parsing with `infer`

```typescript run
// Extract route parameters: "/users/:id/posts/:postId" -> "id" | "postId"
type Params<Path extends string> =
  Path extends `${string}:${infer P}/${infer Rest}` ? P | Params<`/${Rest}`>
  : Path extends `${string}:${infer P}` ? P
  : never;

type P1 = Params<"/users/:id/posts/:postId">;   // "id" | "postId"
type P2 = Params<"/health">;                    // never

// The runtime twin – same algorithm, so the types above describe exactly what this returns
function params<Path extends string>(path: Path): Params<Path>[] {
  return (path.match(/:([^/]+)/g) ?? []).map((m) => m.slice(1)) as Params<Path>[];
}

function buildUrl<Path extends string>(path: Path, values: Record<Params<Path>, string | number>): string {
  return path.replace(/:([^/]+)/g, (_, k: string) => String((values as Record<string, string | number>)[k]));
}

console.log(params("/users/:id/posts/:postId").join(","));
console.log(buildUrl("/users/:id/posts/:postId", { id: 7, postId: "abc" }));
// buildUrl("/users/:id", { postId: 1 });  // error TS2353: 'postId' does not exist in type 'Record<"id", ...>'
```

Other classic parses: `Split<S, Delim>`, `Trim<S>`, `SnakeToCamel<S>`, `Join<Tuple, Delim>` – all appear
in the puzzles module.

## Exercise: dotted path getter

`Leaf = "a.b" | "a.c" | "x"` describes the dotted paths of `Config`. Implement `getPath(obj, path)`
that walks the path. The type `PathValue` is given; make the runtime agree with it.

```typescript exercise id=dotted-path
type Config = { a: { b: number; c: string }; x: boolean };
type Leaf = "a.b" | "a.c" | "x";
type PathValue<P extends Leaf> =
  P extends `${infer Head}.${infer Tail}`
    ? Head extends keyof Config ? Tail extends keyof Config[Head] ? Config[Head][Tail] : never : never
    : P extends keyof Config ? Config[P] : never;

function getPath<P extends Leaf>(obj: Config, path: P): PathValue<P> {
  // TODO: split on "." and walk
  return undefined as unknown as PathValue<P>;
}

const cfg: Config = { a: { b: 42, c: "see" }, x: true };
console.log(getPath(cfg, "a.b"), getPath(cfg, "a.c"), getPath(cfg, "x"));
```

```text expect id=dotted-path
42 see true
```

```typescript solution id=dotted-path
type Config = { a: { b: number; c: string }; x: boolean };
type Leaf = "a.b" | "a.c" | "x";
type PathValue<P extends Leaf> =
  P extends `${infer Head}.${infer Tail}`
    ? Head extends keyof Config ? Tail extends keyof Config[Head] ? Config[Head][Tail] : never : never
    : P extends keyof Config ? Config[P] : never;

function getPath<P extends Leaf>(obj: Config, path: P): PathValue<P> {
  let cur: unknown = obj;
  for (const part of path.split(".")) cur = (cur as Record<string, unknown>)[part];
  return cur as PathValue<P>;
}

const cfg: Config = { a: { b: 42, c: "see" }, x: true };
console.log(getPath(cfg, "a.b"), getPath(cfg, "a.c"), getPath(cfg, "x"));
```

## Exercise: snake_case to camelCase, in types and at runtime

`CamelCase<S>` is given. Implement `camelKeys(obj)` converting every key, matching the type
`{ [K in keyof T as CamelCase<string & K>]: T[K] }`.

```typescript exercise id=camel-keys
type CamelCase<S extends string> =
  S extends `${infer H}_${infer T}` ? `${H}${Capitalize<CamelCase<T>>}` : S;
type CamelKeys<T> = { [K in keyof T as CamelCase<string & K>]: T[K] };

function camelKeys<T extends object>(obj: T): CamelKeys<T> {
  // TODO
  return obj as unknown as CamelKeys<T>;
}

const row = { user_id: 1, first_name: "Ada", created_at_utc: "2024" };
const out = camelKeys(row);
console.log(Object.keys(out).join(","));
console.log(out.firstName, out.createdAtUtc);
```

```text expect id=camel-keys
userId,firstName,createdAtUtc
Ada 2024
```

```typescript solution id=camel-keys
type CamelCase<S extends string> =
  S extends `${infer H}_${infer T}` ? `${H}${Capitalize<CamelCase<T>>}` : S;
type CamelKeys<T> = { [K in keyof T as CamelCase<string & K>]: T[K] };

function camelKeys<T extends object>(obj: T): CamelKeys<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  }
  return out as CamelKeys<T>;
}

const row = { user_id: 1, first_name: "Ada", created_at_utc: "2024" };
const out = camelKeys(row);
console.log(Object.keys(out).join(","));
console.log(out.firstName, out.createdAtUtc);
```

## Interview check

**Q: What is `${Size}-${Color}` when both are unions?**
> The cross product of all combinations as a literal union. It grows multiplicatively; TS caps unions
> at 100k members.

**Q: How do you extract the `:params` from a route string type?**
> A recursive conditional with `infer` inside a template: match `${string}:${infer P}/${infer Rest}`,
> union `P` with the recursion on `Rest`, with a base case for the last segment.

**Q: Which intrinsic string types exist?**
> `Uppercase`, `Lowercase`, `Capitalize`, `Uncapitalize`. They are implemented inside the compiler;
> you cannot write them yourself.

**Q: Can `${number}` validate `"1e3"` or `"-2.5"`?**
> Yes: `${number}` matches anything JavaScript would parse as a numeric literal string, including
> exponent and negative forms. It does not match `"abc"` or `"12em"`. The check is "does `+s` give a finite number", so surrounding whitespace slips through: `"12 px"` satisfies `${number}px`.
