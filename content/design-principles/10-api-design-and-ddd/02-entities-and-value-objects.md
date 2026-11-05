---
title: DDD - entities and value objects
description: Entities have identity and a lifecycle; value objects are immutable, compared by value and carry behaviour that kills primitive obsession.
minutes: 14
objectives:
  - Distinguish entity and value object with the identity test
  - Implement a Money value object with safe arithmetic
  - Explain ubiquitous language and why anemic models are a smell
---

## Explain it like I'm 10

Domain-driven design (DDD) is about shaping code around the real business. Two building blocks: entities, which have an identity that lasts, and value objects, which are defined only by their values.

**Picture it:** you are an entity: you stay you even if you change your hair, school or name. A five-pound note is a value: any five-pound note is as good as another, and you do not care which one you get.

**Tiny example:** a Customer with id 42 stays the same customer when their address changes. An Email value object checks its format when made and never changes; two Emails with "a@b.com" are equal. Passing raw strings everywhere instead, so an email and a name can be mixed up, is primitive obsession.

**Words to know:**
- **DDD**: domain-driven design, modelling software on the business domain.
- **Entity**: an object with an identity that persists over time.
- **Value object**: an immutable object compared by its values.
- **Primitive obsession**: using plain strings and numbers for domain concepts.
- **Branded type**: a TypeScript trick to make, say, an `Email` string a distinct type.
- **Anemic domain model**: objects with data but no behaviour.
- **Bounded context**: an area of the business where words have one meaning.

## Strategic context in one paragraph

Domain-Driven Design (Eric Evans, 2003) has a **strategic** side (bounded contexts, context maps,
ubiquitous language: the same words in code as the domain experts use, with each term meaning one
thing inside a bounded context) and a **tactical** side, the building blocks in this module:
entities, value objects, aggregates, repositories, domain services and domain events. Micro-frontend
and microservice boundaries are best drawn along bounded contexts.

## Entity vs value object

| | Entity | Value object |
|---|---|---|
| Identity | Has a stable ID; equality by ID | No identity; equality by all attributes |
| Mutability | Changes over its lifecycle | Immutable; "changing" creates a new one |
| Examples | Customer, Order, Account | Money, Email, DateRange, Address, Coordinates |
| Test | "If every attribute changed, is it still the same thing?" yes → entity | Two with equal attributes are interchangeable → value |

The same concept can be either depending on context: an `Address` is a value on an order, but an
entity in a postal service's system.

```typescript run
class Money {
  private constructor(readonly cents: number, readonly currency: string) { Object.freeze(this); }
  static of(amount: number, currency: string) {
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("ISO 4217 currency expected");
    return new Money(Math.round(amount * 100), currency);       // integer cents: no float drift
  }
  add(o: Money) { this.assertSame(o); return new Money(this.cents + o.cents, this.currency); }
  multiply(f: number) { return new Money(Math.round(this.cents * f), this.currency); }
  allocate(parts: number): Money[] {                             // split without losing a cent
    const base = Math.floor(this.cents / parts), rest = this.cents % parts;
    return Array.from({ length: parts }, (_, i) => new Money(base + (i < rest ? 1 : 0), this.currency));
  }
  equals(o: Money) { return this.cents === o.cents && this.currency === o.currency; }
  toString() { return `${(this.cents / 100).toFixed(2)} ${this.currency}`; }
  private assertSame(o: Money) { if (o.currency !== this.currency) throw new Error(`currency mismatch ${this.currency}/${o.currency}`); }
}

console.log(0.1 + 0.2, "vs", Money.of(0.1, "USD").add(Money.of(0.2, "USD")).toString());
console.log(Money.of(10, "USD").allocate(3).map(String).join(" + "));
console.log(Money.of(5, "EUR").equals(Money.of(5, "EUR")), Money.of(5, "EUR") === Money.of(5, "EUR"));
try { Money.of(1, "USD").add(Money.of(1, "EUR")); } catch (e) { console.log((e as Error).message); }

class Customer {                                // entity
  constructor(readonly id: string, public name: string, public email: string) {}
  equals(o: Customer) { return this.id === o.id; }
}
const c1 = new Customer("c-1", "Ada", "ada@x.io");
const c1Later = new Customer("c-1", "Ada King", "ada@new.io");
console.log("same entity after changes:", c1.equals(c1Later));
```

## Primitive obsession and branded types

Using `string` for emails, IDs and currencies lets you pass a `userId` where an `orderId` is
expected. Value objects fix it at runtime; **branded types** add compile-time safety at zero runtime
cost:

```typescript
type UserId = string & { readonly __brand: "UserId" };
type OrderId = string & { readonly __brand: "OrderId" };
const UserId = (s: string) => s as UserId;
function cancel(order: OrderId) {}
cancel(UserId("u-1"));   // error TS2345: 'UserId' is not assignable to 'OrderId'
```

## Anemic domain model

Fowler's anti-pattern: entities are bags of getters and setters and all rules live in "service"
classes. Invariants can be broken by anyone with a setter. Rich models put behaviour with data
(`order.addLine(...)` enforces limits) and keep services for operations that span several aggregates
(domain services) or orchestrate use cases (application services).

## Exercise: an Email value object

Implement `Email.parse(raw)`: trims, lower-cases, requires exactly one `@` with non-empty local part
and a domain containing a dot; throws `"invalid email"` otherwise. Add `equals` and a `domain`
getter.

```typescript exercise id=email-vo
class Email {
  private constructor(readonly value: string) {}
  static parse(raw: string): Email {
    return new Email(raw); // TODO: normalise and validate
  }
  get domain(): string { return ""; } // TODO
  equals(o: Email) { return false; }  // TODO
}

const a = Email.parse("  Ada@Example.COM ");
const b = Email.parse("ada@example.com");
console.log(a.value, a.domain, a.equals(b));
for (const bad of ["no-at", "two@@x.io", "@x.io", "a@localhost"]) {
  try { Email.parse(bad); console.log("accepted", bad); } catch (e) { console.log((e as Error).message, bad); }
}
```

```text expect id=email-vo
ada@example.com example.com true
invalid email no-at
invalid email two@@x.io
invalid email @x.io
invalid email a@localhost
```

```typescript solution id=email-vo
class Email {
  private constructor(readonly value: string) { Object.freeze(this); }
  static parse(raw: string): Email {
    const v = raw.trim().toLowerCase();
    const parts = v.split("@");
    if (parts.length !== 2 || !parts[0] || !parts[1].includes(".")) throw new Error("invalid email");
    return new Email(v);
  }
  get domain(): string { return this.value.split("@")[1]; }
  equals(o: Email) { return this.value === o.value; }
}

const a = Email.parse("  Ada@Example.COM ");
const b = Email.parse("ada@example.com");
console.log(a.value, a.domain, a.equals(b));
for (const bad of ["no-at", "two@@x.io", "@x.io", "a@localhost"]) {
  try { Email.parse(bad); console.log("accepted", bad); } catch (e) { console.log((e as Error).message, bad); }
}
```

## Interview check

**Q: Entity vs value object?**
> An entity has identity that persists through changes and is compared by ID; a value object has no
> identity, is immutable and is compared by its attributes.

**Q: Why should value objects be immutable?**
> They are shared freely and compared by value; mutation would silently change every holder, and
> hash-based collections would break. "Changing" one returns a new instance.

**Q: Why store money as integer minor units?**
> Binary floating point cannot represent most decimal fractions (`0.1 + 0.2 !== 0.3`); integer cents (or
> a decimal type such as Java's `BigDecimal`) give exact arithmetic. Pair amount with currency always.

**Q: What is an anemic domain model?**
> Entities with data but no behaviour, with rules scattered in services; invariants are unprotected.
> Fowler calls it an anti-pattern for complex domains.

**Q: What is ubiquitous language?**
> A shared vocabulary between domain experts and developers, used consistently in conversation and
> code, valid within one bounded context.
