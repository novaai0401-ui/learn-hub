---
title: Boundaries and third-party code
description: Parsing at the edge, wrapping vendors, anti-corruption, and learning tests.
minutes: 12
objectives:
  - Parse untrusted input into trusted types at the edge
  - Wrap third-party APIs behind your own interface
  - Write learning tests
---

## Explain it like I'm 10

A boundary is where your code meets something you do not control: a user's input, another company's library, a web service, even the clock. Things coming in from outside can be messy or change without warning, so you check them once at the door and keep the inside tidy.

Think of a front door with a mat. Mud stays at the door; the rest of the house stays clean. You wipe your feet once, not in every room.

Tiny example: a form sends `"age": "12"` as text. At the boundary you turn it into a real number 12 or reject it. After that, every part of your code can trust it is a number.

Words to know:
- **Parse, don't validate**: turn raw input into a trusted type once, instead of just checking and passing the raw thing on.
- **Adapter / wrapper**: your own small layer around a vendor library so you can swap it later.
- **Anti-corruption layer**: a translator that keeps another system's model from leaking into yours.
- **Learning test**: a test you write to learn how a library really behaves.
- **Contract test**: a test that checks two systems still agree on their shared interface.

## The boundary idea

A **boundary** is where your code meets something you do not control: HTTP, a database, a vendor SDK, the clock. Bad boundaries let foreign concepts spread
through the codebase until changing vendors touches 200 files.

## Parse, don't validate

Alexis King's phrase. A validator answers yes or no and throws away what it learned, so every layer checks again. A parser turns untyped input into a
type that **proves** the check happened.

```typescript run
type Email = string & { readonly __brand: "Email" };
function parseEmail(raw: unknown): Email {
  if (typeof raw !== "string" || !/^[^@\s]+@[^@\s]+$/.test(raw)) throw new Error("invalid email");
  return raw.toLowerCase() as Email;
}
// Interior code can demand Email and never re-check.
const welcome = (to: Email) => `welcome ${to}`;
console.log(welcome(parseEmail("Asha@Example.com")));
try { parseEmail("nope"); } catch (e) { console.log((e as Error).message); }
```

Real TS projects usually use a schema library at the edge, such as Zod (version 4 shown; v3 code writes `z.string().email()`). Python uses Pydantic, Java uses Bean Validation plus records.

```typescript
import { z } from "zod";
const Signup = z.object({ email: z.email(), age: z.number().int().min(13) });
type Signup = z.infer<typeof Signup>;
```

## Wrap vendors

Depend on an interface that speaks **your** language, and adapt the SDK behind it. This is the
[Adapter](/learn/design-principles/06-structural-patterns/01-adapter-and-facade) applied as hygiene; at larger scale, an
anti-corruption layer. Do not wrap everything: a thin wrapper over a stable standard library adds cost with no benefit. Wrap what is volatile, is
awkward to test, or would otherwise leak its model.

```typescript run
// Vendor shape we do not control
const vendor = { createCharge: (o: { amount_minor: number; ccy: string }) => ({ id: "ch_1", state: "SUCCEEDED", amt: o.amount_minor }) };

// Our language
interface Payments { charge(cents: number): { receiptId: string; paid: boolean } }
const vendorPayments: Payments = {
  charge(cents) {
    const r = vendor.createCharge({ amount_minor: cents, ccy: "INR" });
    return { receiptId: r.id, paid: r.state === "SUCCEEDED" };
  },
};
console.log(vendorPayments.charge(500).receiptId, vendorPayments.charge(500).paid);
```

## Learning tests and contract tests

Write small tests against the third-party API to learn how it behaves. Kept in CI, they become an early warning on upgrades. For services, consumer-driven
contract tests (for example Pact) play the same role.

## Exercise: adapter

Implement `toDomainUser` so vendor naming stops at the edge. `active` is true when `st` is `"A"`. Join names with a space.

```typescript exercise id=adapter
type VendorUser = { usr_id: number; f_nm: string; l_nm: string; st: string };
type User = { id: number; name: string; active: boolean };
function toDomainUser(v: VendorUser): User {
  return { id: 0, name: "", active: false }; // TODO
}
const u = toDomainUser({ usr_id: 7, f_nm: "Asha", l_nm: "Rao", st: "A" });
console.log(`${u.id} ${u.name} ${u.active}`);
```

```text expect id=adapter
7 Asha Rao true
```

```typescript solution id=adapter
type VendorUser = { usr_id: number; f_nm: string; l_nm: string; st: string };
type User = { id: number; name: string; active: boolean };
function toDomainUser(v: VendorUser): User {
  return { id: v.usr_id, name: `${v.f_nm} ${v.l_nm}`, active: v.st === "A" };
}
const u = toDomainUser({ usr_id: 7, f_nm: "Asha", l_nm: "Rao", st: "A" });
console.log(`${u.id} ${u.name} ${u.active}`);
```

## Interview check

**Q: Validate versus parse?**
> Validation returns a boolean and discards knowledge. Parsing returns a stronger type so the check never repeats.

**Q: Should you wrap every library?**
> No. Wrap volatile, leaky or hard-to-test dependencies. Wrapping React or the standard library usually adds noise.

**Q: What is an anti-corruption layer?**
> A translation layer that prevents a foreign model from entering your domain model.

**Q: What is a learning test?**
> A test of a third-party API to confirm your understanding, which later catches upgrade breakage.

**Q: Why treat the clock as a boundary?**
> It is non-deterministic input. Injecting it makes time logic testable.
