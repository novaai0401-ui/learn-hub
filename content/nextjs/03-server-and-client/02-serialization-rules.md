---
title: What can cross the boundary
description: Serialization rules for Server-to-Client props and for Server Action arguments, with a checker you build.
minutes: 15
objectives:
  - List the values React can serialize across the server/client boundary
  - Explain why functions and class instances fail, and the exceptions
  - Build a serialization checker for props and Server Action arguments
---

## Explain it like I'm 10

When a server component passes data to a client component, the data has to travel over the network, so it must be turned into a form that can be sent. Plain values, lists and objects are fine; things like ordinary functions or class instances cannot be sent. The same idea applies in reverse to arguments sent to Server Actions.

Think of posting a parcel. You can post letters, photos and toys. You cannot post a running tap or a live goldfish.

Example: passing { name: "Ana", joined: new Date() } works, because dates are supported. Passing onClick={() => alert("hi")} from a server component fails, because a normal function cannot be sent.

**Words to know**
- **Serialization**: turning a value into data that can be sent and rebuilt.
- **Serializable**: a value that can be serialized.
- **Props boundary**: data passed from Server to Client Components.
- **Server Action**: a server function the client can call; its arguments must also be serializable.
- **Promise prop**: a promise passed down and read on the client with use.

## Props from Server to Client Components

Props passed from a Server Component to a Client Component are serialized into the RSC payload. React
(19, used by Next 15/16) supports:

- primitives: `string`, `number`, `bigint`, `boolean`, `undefined`, `null`, and **global** symbols (`Symbol.for("x")`)
- `Date`, plain objects (normal prototype), arrays, `Map`, `Set`, typed arrays, `ArrayBuffer`
- **Promises** (the client unwraps them with `use()`, enabling streaming data to client code)
- JSX elements (Server Component output, e.g. `children`)
- **Server Functions** (functions marked `"use server"`), sent as references

Not supported:

- ordinary functions (event handlers, callbacks, render props): *"Functions cannot be passed directly to Client Components"*
- class instances (e.g. a Prisma `Decimal`, a Mongoose doc, `URL`, custom classes), null-prototype objects
- non-registered symbols (`Symbol("x")`)

Fix pattern: convert at the boundary (`decimal.toString()`, `doc.toJSON()`), or pass the data and let the
Client Component build the callback itself, or pass a Server Action.

**Security note**: everything you pass is visible in the page source. Passing a whole `user` row with
`passwordHash` is a data leak even if the component never renders it. Pass DTOs. React's taint APIs
(`experimental_taintObjectReference`, `experimental.taint` in Next) can enforce this.

## Arguments to Server Actions (Client to Server)

The same family of types, **plus `FormData`**, **minus JSX elements**. Arguments are attacker-controlled:
validate them (zod, valibot) inside the action.

## Simulation: serialization checker

```typescript run
type Dir = "toClient" | "toAction";
function check(v: unknown, dir: Dir, path = "props"): string[] {
  const errs: string[] = [];
  const t = typeof v;
  if (v === null || ["string", "number", "boolean", "bigint", "undefined"].includes(t)) return errs;
  if (t === "symbol") return Symbol.keyFor(v as symbol) !== undefined ? errs : [`${path}: local Symbol`];
  if (t === "function") return (v as { $$serverAction?: boolean }).$$serverAction ? errs : [`${path}: function`];
  const o = v as object;
  if (o instanceof Date || o instanceof Promise || ArrayBuffer.isView(o) || o instanceof ArrayBuffer) return errs;
  if ((o as { $$jsx?: boolean }).$$jsx) return dir === "toClient" ? errs : [`${path}: JSX element`];
  if ((o as { $$formData?: boolean }).$$formData) return dir === "toAction" ? errs : [`${path}: FormData`];
  if (Array.isArray(o)) { o.forEach((x, i) => errs.push(...check(x, dir, `${path}[${i}]`))); return errs; }
  if (o instanceof Map) { [...o].forEach(([k, x]) => errs.push(...check(k, dir, `${path}<key>`), ...check(x, dir, `${path}<${String(k)}>`))); return errs; }
  if (o instanceof Set) { [...o].forEach((x, i) => errs.push(...check(x, dir, `${path}{${i}}`))); return errs; }
  const proto = Object.getPrototypeOf(o);
  if (proto === null || Object.getPrototypeOf(proto) !== null) return [`${path}: ${proto === null ? "null-prototype object" : "class instance " + proto.constructor.name}`];
  for (const [k, x] of Object.entries(o)) errs.push(...check(x, dir, `${path}.${k}`));
  return errs;
}

class Decimal { constructor(public v: string) {} }
const save = Object.assign(async () => {}, { $$serverAction: true });  // stands in for a "use server" reference
const props = {
  title: "Hi", when: new Date(0), tags: new Set(["a"]), price: new Decimal("9.99"),
  onClick: () => {}, save, children: { $$jsx: true }, data: Promise.resolve(1),
};
console.log(check(props, "toClient"));
console.log(check([{ $$jsx: true }, { $$formData: true }], "toAction", "args"));
```

Simplification: real React marks server references and elements with internal symbols; here `$$serverAction`,
`$$jsx` and `$$formData` stand in for them.

## Exercise: fix the props

`toDTO(product)` receives an object with a class-instance `price`, a `Date` and a method. Return a
serializable plain object `{ id, name, price, updatedAt }` where `price` is a string and `updatedAt` stays a Date.
The check prints `[]` when it is clean.

```typescript exercise id=to-dto
class Money { constructor(public cents: number) {} toString() { return (this.cents / 100).toFixed(2); } }
const product = { id: 1, name: "Pen", price: new Money(250), updatedAt: new Date(0), format() { return "x"; } };
function toDTO(p: typeof product) {
  // TODO
  return p;
}
function bad(v: unknown, path = "p"): string[] {
  if (typeof v === "function") return [path];
  if (v && typeof v === "object" && !(v instanceof Date)) {
    { const pr = Object.getPrototypeOf(v); if (pr === null || Object.getPrototypeOf(pr) !== null) return [path]; }
    return Object.entries(v).flatMap(([k, x]) => bad(x, path + "." + k));
  }
  return [];
}
const dto = toDTO(product);
console.log(bad(dto));
console.log(JSON.stringify(dto));
```

```text expect id=to-dto
[]
{"id":1,"name":"Pen","price":"2.50","updatedAt":"1970-01-01T00:00:00.000Z"}
```

```typescript solution id=to-dto
class Money { constructor(public cents: number) {} toString() { return (this.cents / 100).toFixed(2); } }
const product = { id: 1, name: "Pen", price: new Money(250), updatedAt: new Date(0), format() { return "x"; } };
function toDTO(p: typeof product) {
  return { id: p.id, name: p.name, price: p.price.toString(), updatedAt: p.updatedAt };
}
function bad(v: unknown, path = "p"): string[] {
  if (typeof v === "function") return [path];
  if (v && typeof v === "object" && !(v instanceof Date)) {
    { const pr = Object.getPrototypeOf(v); if (pr === null || Object.getPrototypeOf(pr) !== null) return [path]; }
    return Object.entries(v).flatMap(([k, x]) => bad(x, path + "." + k));
  }
  return [];
}
const dto = toDTO(product);
console.log(bad(dto));
console.log(JSON.stringify(dto));
```

## Interview check

**Q: Why can't you pass `onClick={() => ...}` from a Server Component?**
> A closure cannot be serialized into the RSC payload: its code and captured scope live on the server. Only Server Function references can be passed. Define the handler inside a Client Component.

**Q: Can you pass a Promise to a Client Component?**
> Yes (React 19). Start the fetch in the Server Component without awaiting, pass the promise, and `use(promise)` inside a Suspense boundary in the client. That streams data without blocking the server render.

**Q: Why does passing a Prisma/Mongoose object fail?**
> They are class instances (or contain `Decimal`, `ObjectId`), which React does not serialize. Map to plain DTOs at the boundary.

**Q: What types can a Server Action accept that props cannot, and vice versa?**
> Actions accept `FormData`; props accept JSX elements. Otherwise the serializable set is the same.

**Q: Is the data you pass to a Client Component private?**
> No. It is embedded in the HTML/RSC payload and visible to the user. Never pass secrets or whole DB rows; use DTOs and the taint APIs.
