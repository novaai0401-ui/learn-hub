---
title: "Runtime validation: building a mini zod with Infer<typeof schema>"
description: Why static types vanish at I/O boundaries, how schema libraries derive types from runtime validators, and a from-scratch schema library with object, string, number, array and optional.
minutes: 14
objectives:
  - Explain why API responses, env vars and form input need runtime validation
  - Derive a static type from a runtime schema with a phantom type and infer
  - Implement a small schema library with path-aware errors
  - Choose parse vs safeParse and where to validate in an app
---

## Explain it like I'm 10

TypeScript types disappear when the program runs, so they cannot check data coming from outside, like a server reply or a form. A schema is a real object that checks data at runtime. Clever typing lets TypeScript read the schema and work out the matching type, so you write the shape only once.

Think of a passport check at the border. The plane ticket says who should be on board, but the officer still checks every passport at the gate. And the rules the officer uses also produce the passenger list.

Example: const User = object({ name: string(), age: number() }). User.parse(data) throws if age is "ten". type User = Infer<typeof User> gives { name: string; age: number }.

**Words to know**
- **I/O boundary**: where data enters from outside the program.
- **Runtime validation**: checking data while the program runs.
- **Schema**: an object describing and checking a data shape.
- **Infer<typeof schema>**: deriving the static type from the schema.
- **parse vs safeParse**: throw on bad data, versus return a success-or-error result.

## The boundary problem

`const user = (await res.json()) as User` is a lie the compiler cannot check: `res.json()` returns `any`, the cast succeeds, and a backend change surfaces as `undefined is not a function` three components away. Static types describe code you control; **data crossing a boundary** (HTTP, `localStorage`, `postMessage`, env vars, URL params, form input) must be validated at runtime.

Writing the type *and* a validator by hand duplicates the truth. Schema libraries (zod, valibot, ArkType, io-ts, TypeBox) invert it: you write the validator once and **derive** the type.

```typescript
import { z } from "zod";
const User = z.object({ id: z.number(), name: z.string(), email: z.string().email().optional() });
type User = z.infer<typeof User>;   // { id: number; name: string; email?: string | undefined }

const r = User.safeParse(await res.json());
if (!r.success) report(r.error.issues); else render(r.data);  // r.data: User
```

## How the type is derived

Each schema object carries a **phantom** type parameter: a property that exists only in the type (`_type!: T` or `declare readonly _output: T`). `Infer` just reads it back:

```typescript
interface Schema<T> {
  readonly _type: T;                          // phantom: never read at runtime
  parse(input: unknown, path?: string): T;
}
type Infer<S extends Schema<any>> = S["_type"];

declare function object<Shape extends Record<string, Schema<any>>>(shape: Shape):
  Schema<{ [K in keyof Shape]: Infer<Shape[K]> }>;
```

The mapped type `{ [K in keyof Shape]: Infer<Shape[K]> }` turns `{ id: Schema<number>, name: Schema<string> }` into `{ id: number; name: string }`. Optional keys need one more step (split keys whose schema accepts `undefined` into a `?:` group), which is what zod's `addQuestionMarks` helper does.

```typescript run
type Schema<T> = { _type: T; parse(input: unknown, path?: string): T };
const string = (): Schema<string> => ({
  _type: undefined as unknown as string,
  parse(v, path = "$") { if (typeof v !== "string") throw new Error(`${path}: expected string`); return v; },
});
const s = string();
console.log(s.parse("ok"));
try { s.parse(42, "$.name"); } catch (e) { console.log((e as Error).message); }
```

```typescript exercise id=mini-zod
// Complete the schema library. Each parse(input, path) returns the validated value or throws
// Error("<path>: <message>"). Paths look like $.user.tags[1].
type Schema<T> = { _type: T; parse(input: unknown, path?: string): T };
type Infer<S extends Schema<any>> = S["_type"];
const phantom = <T>() => undefined as unknown as T;

const string = (): Schema<string> => ({
  _type: phantom<string>(),
  parse(v, path = "$") { if (typeof v !== "string") throw new Error(`${path}: expected string`); return v; },
});
// TODO: number() (reject NaN), array(item), optional(inner) (undefined passes through),
// object(shape) (input must be a non-null, non-array object; unknown keys are stripped)
const number = (): Schema<number> => ({ _type: phantom<number>(), parse: v => v as number });
const array = <T>(item: Schema<T>): Schema<T[]> => ({ _type: phantom<T[]>(), parse: v => v as T[] });
const optional = <T>(inner: Schema<T>): Schema<T | undefined> => ({ _type: phantom<T | undefined>(), parse: v => v as T });
const object = <S extends Record<string, Schema<any>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> =>
  ({ _type: phantom<any>(), parse: v => v as any });

const User = object({
  id: number(),
  name: string(),
  nickname: optional(string()),
  tags: array(string()),
  address: object({ city: string() }),
});
type User = Infer<typeof User>;

const ok: User = User.parse({ id: 1, name: "Ada", tags: ["a"], address: { city: "London" }, extra: true });
console.log(JSON.stringify(ok));
const bad = [
  { id: "1", name: "x", tags: [], address: { city: "c" } },
  { id: 1, name: "x", tags: ["a", 2], address: { city: "c" } },
  { id: 1, name: "x", tags: [], address: null },
  { id: NaN, name: "x", tags: [], address: { city: "c" } },
  [],
];
for (const b of bad) { try { User.parse(b); console.log("passed?!"); } catch (e) { console.log((e as Error).message); } }
```

```text expect id=mini-zod
{"id":1,"name":"Ada","tags":["a"],"address":{"city":"London"}}
$.id: expected number
$.tags[1]: expected string
$.address: expected object
$.id: expected number
$: expected object
```

```typescript solution id=mini-zod
type Schema<T> = { _type: T; parse(input: unknown, path?: string): T };
type Infer<S extends Schema<any>> = S["_type"];
const phantom = <T>() => undefined as unknown as T;

const string = (): Schema<string> => ({
  _type: phantom<string>(),
  parse(v, path = "$") { if (typeof v !== "string") throw new Error(`${path}: expected string`); return v; },
});
const number = (): Schema<number> => ({
  _type: phantom<number>(),
  parse(v, path = "$") { if (typeof v !== "number" || Number.isNaN(v)) throw new Error(`${path}: expected number`); return v; },
});
const array = <T>(item: Schema<T>): Schema<T[]> => ({
  _type: phantom<T[]>(),
  parse(v, path = "$") {
    if (!Array.isArray(v)) throw new Error(`${path}: expected array`);
    return v.map((x, i) => item.parse(x, `${path}[${i}]`));
  },
});
const optional = <T>(inner: Schema<T>): Schema<T | undefined> => ({
  _type: phantom<T | undefined>(),
  parse(v, path = "$") { return v === undefined ? undefined : inner.parse(v, path); },
});
const object = <S extends Record<string, Schema<any>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> => ({
  _type: phantom<{ [K in keyof S]: Infer<S[K]> }>(),
  parse(v, path = "$") {
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${path}: expected object`);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(shape)) {
      const parsed = shape[key].parse((v as Record<string, unknown>)[key], `${path}.${key}`);
      if (parsed !== undefined) out[key] = parsed;
    }
    return out as { [K in keyof S]: Infer<S[K]> };
  },
});

const User = object({
  id: number(),
  name: string(),
  nickname: optional(string()),
  tags: array(string()),
  address: object({ city: string() }),
});
type User = Infer<typeof User>;

const ok: User = User.parse({ id: 1, name: "Ada", tags: ["a"], address: { city: "London" }, extra: true });
console.log(JSON.stringify(ok));
const bad = [
  { id: "1", name: "x", tags: [], address: { city: "c" } },
  { id: 1, name: "x", tags: ["a", 2], address: { city: "c" } },
  { id: 1, name: "x", tags: [], address: null },
  { id: NaN, name: "x", tags: [], address: { city: "c" } },
  [],
];
for (const b of bad) { try { User.parse(b); console.log("passed?!"); } catch (e) { console.log((e as Error).message); } }
```

## Exercise: a typed `fetchJson<T>` and route-map client

Write the boundary helper: `fetchJson(fetcher, url, guard)` throws `HTTP <status>` when the response is
not ok, throws `<url>: unexpected shape` when the body fails the guard, and otherwise returns the body
typed `T`, with no `as T`. Then write `api(path)`, whose return type is looked up from the `Routes` map
(`Promise<Routes[P]>`). The fetcher is injected (same shape as `fetch`) so the cell runs without a network.

```typescript exercise id=fetch-json
type Guard<T> = (v: unknown) => v is T;
type ResponseLike = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (url: string) => Promise<ResponseLike>;

type User = { id: number; name: string };
type Health = { up: boolean };
type Routes = { "/users/1": User; "/health": Health };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isUser: Guard<User> = (v): v is User => isObj(v) && typeof v.id === "number" && typeof v.name === "string";
const isHealth: Guard<Health> = (v): v is Health => isObj(v) && typeof v.up === "boolean";
const guards: { [P in keyof Routes]: Guard<Routes[P]> } = { "/users/1": isUser, "/health": isHealth };

const server: Record<string, unknown> = { "/users/1": { id: 1, name: "Ada" }, "/health": { up: "yes" } };
const fakeFetch: Fetcher = async (url) => ({
  ok: url in server,
  status: url in server ? 200 : 404,
  json: async () => server[url],
});

async function fetchJson<T>(fetcher: Fetcher, url: string, guard: Guard<T>): Promise<T> {
  // TODO: check res.ok, then validate with guard
  const res = await fetcher(url);
  return (await res.json()) as T;
}

function api<P extends keyof Routes>(path: P): Promise<Routes[P]> {
  // TODO: use fetchJson with the guard for this path
  return fakeFetch(path).then((r) => r.json()) as Promise<Routes[P]>;
}

for (const run of [
  async () => (await api("/users/1")).name,          // typed: string
  async () => String((await api("/health")).up),
  async () => (await fetchJson(fakeFetch, "/nope", isUser)).name,
]) {
  try { console.log(await run()); } catch (e) { console.log((e as Error).message); }
}
```

```text expect id=fetch-json
Ada
/health: unexpected shape
HTTP 404
```

```typescript solution id=fetch-json
type Guard<T> = (v: unknown) => v is T;
type ResponseLike = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (url: string) => Promise<ResponseLike>;

type User = { id: number; name: string };
type Health = { up: boolean };
type Routes = { "/users/1": User; "/health": Health };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isUser: Guard<User> = (v): v is User => isObj(v) && typeof v.id === "number" && typeof v.name === "string";
const isHealth: Guard<Health> = (v): v is Health => isObj(v) && typeof v.up === "boolean";
const guards: { [P in keyof Routes]: Guard<Routes[P]> } = { "/users/1": isUser, "/health": isHealth };

const server: Record<string, unknown> = { "/users/1": { id: 1, name: "Ada" }, "/health": { up: "yes" } };
const fakeFetch: Fetcher = async (url) => ({
  ok: url in server,
  status: url in server ? 200 : 404,
  json: async () => server[url],
});

async function fetchJson<T>(fetcher: Fetcher, url: string, guard: Guard<T>): Promise<T> {
  const res = await fetcher(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (!guard(body)) throw new Error(`${url}: unexpected shape`);
  return body;                                  // narrowed to T by the guard
}

function api<P extends keyof Routes>(path: P): Promise<Routes[P]> {
  return fetchJson(fakeFetch, path, guards[path]);
}

for (const run of [
  async () => (await api("/users/1")).name,          // typed: string
  async () => String((await api("/health")).up),
  async () => (await fetchJson(fakeFetch, "/nope", isUser)).name,
]) {
  try { console.log(await run()); } catch (e) { console.log((e as Error).message); }
}
```

## parse vs safeParse, and where to validate

* `parse` throws; good at the top of a request handler where a 400 is the natural outcome.
* `safeParse` returns a discriminated union `{ success: true, data } | { success: false, error }`; good in UI code and anywhere exceptions would be control flow.
* Collect **all** issues rather than failing at the first one for forms (zod does; our mini version stops at the first for brevity).

Validate at the edges: API client responses (one `fetchJson(url, schema)` helper), server request bodies/params, `process.env` at startup (fail fast), and `localStorage` reads (old versions of your own data). Inside the app, trust the types.

Libraries also **transform** (`z.coerce.number()`, `.transform(s => new Date(s))`), so the input type and output type differ: zod exposes `z.input<typeof S>` and `z.output<typeof S>`.

## Interview check

**Q: Why isn't `res.json() as User` enough?**
> A cast is a compile-time assertion with no runtime effect. If the server sends a different shape, the wrong type flows through the app and fails far from the cause. Validate at the boundary and get a typed value or a clear error.

**Q: How does `z.infer<typeof schema>` work?**
> Each schema class carries a phantom output type parameter; `typeof schema` is the schema object's type, and `infer` reads that parameter, with mapped types composing object shapes and helpers splitting optional keys into `?:` properties.

**Q: When would input and output types of a schema differ?**
> With coercion, defaults and transforms: a query string `"42"` in, `number` out; `undefined` in, default value out. That is why zod has `z.input` and `z.output`.

**Q: Where should validation live in a front-end app?**
> At every trust boundary: API responses (in the API client), form submission, URL/search params, storage reads, `postMessage`, and env/config at startup. Not repeatedly inside components that already receive typed data.
