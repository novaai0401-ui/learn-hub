---
title: Builder and prototype
description: Builders construct complex objects step by step and validate once at build time; prototype creates objects by cloning an existing instance.
minutes: 13
objectives:
  - Implement a fluent builder that validates in build()
  - Know when an options object beats a builder in TypeScript
  - Implement prototype cloning and explain shallow versus deep copies
---

## Explain it like I'm 10

Builder helps you make complicated objects step by step and checks everything once at the end. Prototype makes a new object by copying an existing one.

**Picture it:** ordering a sandwich at a counter: "white bread, add cheese, add tomato, no onion, done." The person checks it makes sense at "done". Prototype is like photocopying a filled-in form and only changing the name.

**Tiny example:** a test-data builder: start with a default valid user, then say "with name ada", "as admin" and "build". You write only what is special for this test, and `build()` refuses an inactive admin. For prototype, cloning a ready-made red triangle in a drawing app and changing just its colour is quicker than setting every field again.

Watch out: a shallow copy shares inner objects, so changing a copied list can change the original's too.

**Words to know:**
- **Builder**: an object that collects settings step by step and creates the final object.
- **Fluent API**: methods that return the builder so calls can be chained.
- **Validation at build time**: checking all rules once when finishing.
- **Prototype**: creating objects by cloning an example.
- **Shallow / deep copy**: copies top-level fields only / copies everything inside too.

## Builder

The **telescoping constructor** problem: `new Request(url, "GET", null, 3000, true, undefined, 3)`.
A builder names each step, allows optional parts in any order and validates the **whole** object
once, returning an immutable result.

```typescript run
type HttpRequest = Readonly<{ method: string; url: string; headers: Record<string, string>; body?: string; timeoutMs: number }>;

class RequestBuilder {
  private method = "GET";
  private url = "";
  private headers: Record<string, string> = {};
  private body?: string;
  private timeoutMs = 5000;

  to(url: string) { this.url = url; return this; }
  post(body: unknown) { this.method = "POST"; this.body = JSON.stringify(body); return this.header("content-type", "application/json"); }
  header(k: string, v: string) { this.headers[k.toLowerCase()] = v; return this; }
  timeout(ms: number) { this.timeoutMs = ms; return this; }

  build(): HttpRequest {
    if (!this.url.startsWith("https://")) throw new Error("url must be https");
    if (this.method === "GET" && this.body) throw new Error("GET cannot have a body");
    return Object.freeze({ method: this.method, url: this.url, headers: { ...this.headers }, body: this.body, timeoutMs: this.timeoutMs });
  }
}

const req = new RequestBuilder().to("https://api.example.com/orders").post({ sku: "A" }).timeout(2000).build();
console.log(req);
try { new RequestBuilder().to("http://insecure").build(); } catch (e) { console.log((e as Error).message); }
```

Builders you already use: `StringBuilder`, Lombok `@Builder`, `URLSearchParams`, query builders
(Knex, Prisma's fluent API), `new Headers()`, test-data builders (`aUser().withRole("admin").build()`).

**In TypeScript an options object is often enough**: `request({ url, method: "POST", timeoutMs })`
with named, optional fields solves telescoping. Reach for a builder when construction has **steps**,
cross-field validation, or the order of calls matters. A step builder can even use the type system so
`build()` only exists once required fields are set.

## Prototype

Create new objects by **cloning a configured instance** instead of rebuilding from scratch: useful
when construction is expensive or the configuration is the interesting part (a preconfigured shape in
a drawing app, a template document). JavaScript's object model is itself prototype-based
(`Object.create(proto)`), which is related but not the same as the GoF pattern.

```typescript run
interface Cloneable<T> { clone(): T }
class Shape implements Cloneable<Shape> {
  constructor(public kind: string, public color: string, public points: number[][]) {}
  clone() { return new Shape(this.kind, this.color, this.points.map((p) => [...p])); } // deep enough
}
const template = new Shape("triangle", "red", [[0, 0], [1, 0], [0, 1]]);
const copy = template.clone();
copy.color = "blue";
copy.points[0][0] = 99;
console.log(template.color, template.points[0][0], copy.color, copy.points[0][0]);

// Shallow copy trap
const shallow = { ...template, points: template.points };
shallow.points[1][0] = 42;
console.log("template mutated through shallow copy:", template.points[1][0]);
```

## Exercise: a test-data builder

Implement `UserBuilder` with defaults `{ name: "test", role: "viewer", active: true }`, fluent
`withName`, `asAdmin` (role `"admin"`) and `inactive()`. `build()` must throw `"admin must be active"`
for an inactive admin.

```typescript exercise id=user-builder
class UserBuilder {
  // TODO: fields with defaults and fluent methods
  build() { return {}; }
}

console.log(new UserBuilder().build());
console.log(new UserBuilder().withName("ada").asAdmin().build());
try { new UserBuilder().asAdmin().inactive().build(); } catch (e) { console.log((e as Error).message); }
```

```text expect id=user-builder
{
  "name": "test",
  "role": "viewer",
  "active": true
}
{
  "name": "ada",
  "role": "admin",
  "active": true
}
admin must be active
```

```typescript solution id=user-builder
class UserBuilder {
  private name = "test";
  private role = "viewer";
  private active = true;
  withName(n: string) { this.name = n; return this; }
  asAdmin() { this.role = "admin"; return this; }
  inactive() { this.active = false; return this; }
  build() {
    if (this.role === "admin" && !this.active) throw new Error("admin must be active");
    return { name: this.name, role: this.role, active: this.active };
  }
}

console.log(new UserBuilder().build());
console.log(new UserBuilder().withName("ada").asAdmin().build());
try { new UserBuilder().asAdmin().inactive().build(); } catch (e) { console.log((e as Error).message); }
```

## Interview check

**Q: What problem does the builder pattern solve?**
> Constructing complex objects with many optional parameters (telescoping constructors) readably,
> validating cross-field rules once in `build()`, and producing an immutable result.

**Q: Builder or options object in TypeScript?**
> Options objects already give named, optional parameters, so prefer them for flat configuration. Use a
> builder for multi-step construction, ordered steps, incremental assembly or reusable test data.

**Q: What is the prototype pattern and when is it useful?**
> Creating new objects by cloning a configured prototype. Useful when construction is costly, when
> runtime-configured templates are copied, or to avoid a parallel hierarchy of factories.

**Q: What is the main pitfall of prototype?**
> Shallow copying: nested references are shared, so changing the clone mutates the original. Decide
> per field whether to deep copy; `structuredClone` loses class prototypes and functions.

**Q: How is JavaScript's prototype chain related to the GoF prototype pattern?**
> Related in spirit (objects derive from other objects), but the JS chain is delegation: lookups fall
> through to the prototype. The GoF pattern copies state into an independent object.
