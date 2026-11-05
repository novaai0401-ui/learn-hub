---
title: Adapter and facade
description: Adapter converts one interface into the one your code expects; facade gives a simple front door to a complex subsystem.
minutes: 13
objectives:
  - Wrap a third-party API in an adapter behind your own port
  - Build a facade over several subsystems
  - Explain adapter versus facade versus anti-corruption layer
---

## Explain it like I'm 10

Structural patterns are about fitting pieces together. An adapter makes something with the wrong shape fit what your code expects. A facade puts one simple front door in front of a complicated system.

**Picture it:** a travel plug adapter lets your UK charger fit a European socket; the charger and socket are unchanged. A facade is a hotel reception desk: you ask for a taxi, laundry and dinner in one place, and they deal with the many departments behind.

**Tiny example:** an old library calls you back with (error, data). Your code wants promises. A small adapter wraps it so you can write `await`. A server sends `first_name`; your app wants `firstName`. A data adapter translates.

**Words to know:**
- **Adapter**: converts one interface into another.
- **Facade**: a simplified interface over a complex subsystem.
- **Callback**: a function passed in to be called later with a result.
- **Promise**: an object representing a future result.
- **DTO**: Data Transfer Object, the raw shape data arrives in.
- **Subsystem**: a group of parts working together behind the facade.

## Adapter

Intent: make an existing class usable through an interface it does not implement. You own the
**target interface**; the **adaptee** is a library, a legacy module or a vendor API.

```typescript run
// Our port: the shape the app wants
interface Analytics { track(event: string, props: Record<string, unknown>): void }

// Vendor SDKs with their own shapes
const vendorA = { logEvent: (payload: { name: string; data: string }) => console.log("A <-", payload.name, payload.data) };
const vendorB = { send: (category: string, action: string) => console.log("B <-", `${category}/${action}`) };

class VendorAAdapter implements Analytics {
  track(event: string, props: Record<string, unknown>) { vendorA.logEvent({ name: event, data: JSON.stringify(props) }); }
}
class VendorBAdapter implements Analytics {
  track(event: string) { const [cat, act = "event"] = event.split("."); vendorB.send(cat, act); }
}

function checkoutCompleted(analytics: Analytics) { analytics.track("checkout.completed", { total: 42 }); }
checkoutCompleted(new VendorAAdapter());
checkoutCompleted(new VendorBAdapter());   // swapping vendors does not touch business code
```

Adapting the **data shape** at the API boundary is the same pattern: map the backend DTO
(`first_name`, `created_at` as string) into the domain model once, in the API layer, so components
never see the wire format.

## Facade

Intent: a simplified interface over a set of subsystems. It does not hide them (power users can
still reach in); it gives the common case one call.

```typescript run
const inventory = { reserve: (sku: string) => `reserved ${sku}` };
const payments = { charge: (amount: number) => (amount > 0 ? "charged" : "declined") };
const shipping = { schedule: (sku: string) => `ship ${sku} tomorrow` };
const email = { send: (to: string, msg: string) => `mail ${to}: ${msg}` };

class OrderFacade {
  placeOrder(sku: string, amount: number, user: string) {
    const steps = [inventory.reserve(sku)];
    const pay = payments.charge(amount);
    steps.push(pay);
    if (pay !== "charged") return steps.concat("aborted");
    steps.push(shipping.schedule(sku), email.send(user, "order confirmed"));
    return steps;
  }
}
console.log(new OrderFacade().placeOrder("A1", 30, "ada").join(" | "));
console.log(new OrderFacade().placeOrder("A1", 0, "ada").join(" | "));
```

A Backend-for-Frontend (BFF) is a facade at network scale: one endpoint aggregating several services
into exactly what a screen needs. jQuery's `$.ajax` was a facade over `XMLHttpRequest`.

| | Adapter | Facade | Anti-corruption layer (DDD) |
|---|---|---|---|
| Purpose | Make an interface fit an expected one | Simplify a subsystem | Protect your model from a foreign model |
| Interface | Matches an existing target | New, simpler | Translates concepts, not just shapes |
| Wraps | Usually one object | Many | A whole external context |

## Exercise: adapt a callback API to promises

A legacy `readLegacy(key, cb)` uses Node-style callbacks `(err, value)`. Write `promisify(fn)` that
adapts any such function to return a promise, then use it.

```typescript exercise id=promisify-adapter
function readLegacy(key: string, cb: (err: Error | null, value?: string) => void) {
  if (key === "missing") cb(new Error("not found"));
  else cb(null, `value-of-${key}`);
}

function promisify<A>(fn: (arg: A, cb: (err: Error | null, value?: string) => void) => void) {
  return (arg: A): Promise<string | undefined> => Promise.resolve(undefined); // TODO
}

const read = promisify(readLegacy);
console.log(await read("a"));
try { await read("missing"); } catch (e) { console.log("rejected:", (e as Error).message); }
```

```text expect id=promisify-adapter
value-of-a
rejected: not found
```

```typescript solution id=promisify-adapter
function readLegacy(key: string, cb: (err: Error | null, value?: string) => void) {
  if (key === "missing") cb(new Error("not found"));
  else cb(null, `value-of-${key}`);
}

function promisify<A>(fn: (arg: A, cb: (err: Error | null, value?: string) => void) => void) {
  return (arg: A): Promise<string | undefined> =>
    new Promise((resolve, reject) => fn(arg, (err, value) => (err ? reject(err) : resolve(value))));
}

const read = promisify(readLegacy);
console.log(await read("a"));
try { await read("missing"); } catch (e) { console.log("rejected:", (e as Error).message); }
```

## Exercise: DTO adapter

Write `toUser(dto)` converting `{ first_name, last_name, created_at: "2024-05-01" }` into
`{ fullName, joinedYear }` (number). Print the adapted list.

```typescript exercise id=dto-adapter
type UserDto = { first_name: string; last_name: string; created_at: string };
type User = { fullName: string; joinedYear: number };

function toUser(dto: UserDto): User {
  return { fullName: "", joinedYear: 0 }; // TODO
}

const dtos: UserDto[] = [{ first_name: "Ada", last_name: "Lovelace", created_at: "2024-05-01" }, { first_name: "Alan", last_name: "Turing", created_at: "2019-11-30" }];
console.log(dtos.map(toUser));
```

```text expect id=dto-adapter
[
  {
    "fullName": "Ada Lovelace",
    "joinedYear": 2024
  },
  {
    "fullName": "Alan Turing",
    "joinedYear": 2019
  }
]
```

```typescript solution id=dto-adapter
type UserDto = { first_name: string; last_name: string; created_at: string };
type User = { fullName: string; joinedYear: number };

function toUser(dto: UserDto): User {
  return { fullName: `${dto.first_name} ${dto.last_name}`, joinedYear: Number(dto.created_at.slice(0, 4)) };
}

const dtos: UserDto[] = [{ first_name: "Ada", last_name: "Lovelace", created_at: "2024-05-01" }, { first_name: "Alan", last_name: "Turing", created_at: "2019-11-30" }];
console.log(dtos.map(toUser));
```

## Interview check

**Q: Adapter vs facade?**
> Adapter makes an existing interface conform to one your code already expects (usually wrapping one
> object). Facade defines a new, simpler interface over a whole subsystem.

**Q: Why wrap third-party SDKs in adapters?**
> To keep vendor types out of business code, make swapping or upgrading vendors a one-file change, and
> allow fakes in tests. It is DIP applied to external dependencies.

**Q: What is a class adapter vs an object adapter?**
> A class adapter inherits from the adaptee (needs multiple inheritance in C++); an object adapter
> holds the adaptee and delegates. In TS and Java, object adapters are the norm.

**Q: How is a BFF related to facade?**
> A BFF is a facade at the network boundary: it aggregates and reshapes several backend calls into the
> exact contract one front end needs.

**Q: Can a facade become a problem?**
> Yes, if it grows into a god object that every feature depends on. Keep facades focused per use case
> and let advanced callers use the subsystems directly.
