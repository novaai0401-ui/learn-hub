---
title: Law of Demeter and tell-don't-ask
description: Talk only to your immediate friends, and tell objects what to do instead of pulling their data out to decide for them.
minutes: 12
objectives:
  - State the Law of Demeter and spot train wrecks
  - Refactor ask-then-act code into tell-don't-ask
  - Know when chaining is fine (fluent APIs, data structures)
---

## Explain it like I'm 10

The Law of Demeter says code should talk only to its close friends, not reach through them to strangers. Tell-don't-ask says: tell an object what to do instead of pulling out its data and deciding for it.

**Picture it:** to pay at a shop, you hand over money. The shopkeeper does not reach into your bag, open your purse and take coins. And you ask a waiter to "bring the bill", not "go to the kitchen, find the till, open the drawer".

**Tiny example:** `order.customer.wallet.balance -= 10` reaches three objects deep, so a change to wallets breaks the order code. `order.charge(10)` tells the order, and the order handles its own details. A cart that is asked for its items so you can total them should instead be told `cart.total()`.

Chaining on the same kind of value, like a list's map then filter, is not a violation.

**Words to know:**
- **Law of Demeter**: only call methods on yourself, your parameters, objects you create and your direct parts.
- **Train wreck**: a long chain of `a.b.c.d` calls.
- **Tell, don't ask**: give behaviour to the object that owns the data.
- **Fluent interface**: chaining calls that return the same kind of object; fine.

## The Law of Demeter

Formulated at Northeastern University (1987, the Demeter project). A method `m` of object `O` should
only call methods on:

1. `O` itself
2. `m`'s parameters
3. objects `m` creates
4. `O`'s direct fields

Not on objects returned by those calls. The smell is the **train wreck**:
`order.getCustomer().getAddress().getCity().toUpperCase()`. The caller now depends on four types and
on the shape of the object graph.

```typescript run
class Wallet { constructor(public cash: number) {} }
class Customer { constructor(public name: string, public wallet: Wallet) {} }

// Violation: the paperboy reaches into the customer's wallet
function collectV1(c: Customer, due: number) {
  if (c.wallet.cash >= due) { c.wallet.cash -= due; return "paid"; }
  return "unpaid";
}

// Demeter + tell-don't-ask: ask the customer to pay; how is their business
class PayingCustomer {
  #wallet: Wallet;
  constructor(public name: string, cash: number) { this.#wallet = new Wallet(cash); }
  pay(amount: number): boolean {
    if (this.#wallet.cash < amount) return false;
    this.#wallet.cash -= amount;
    return true;
  }
}
const collect = (c: PayingCustomer, due: number) => (c.pay(due) ? "paid" : "unpaid");

console.log(collectV1(new Customer("ada", new Wallet(10)), 5));
const bo = new PayingCustomer("bo", 10);
console.log(collect(bo, 5), collect(bo, 6));
```

This is the "paperboy and wallet" example (David Bock): the customer could pay by card tomorrow and
`collect` would not change.

## Tell, don't ask

Ask-style code pulls data out of an object, makes a decision, then pushes a result back in. The logic
belongs inside the object that owns the data (it also restores encapsulation).

```typescript run
// Ask
const thermostatAsk = { temp: 17, heater: false };
if (thermostatAsk.temp < 18) thermostatAsk.heater = true;

// Tell
class Thermostat {
  constructor(private temp: number, private target = 18, private heaterOn = false) {}
  regulate() { this.heaterOn = this.temp < this.target; return this.heaterOn ? "heating" : "idle"; }
}
console.log(thermostatAsk.heater, new Thermostat(17).regulate(), new Thermostat(21).regulate());
```

## When chaining is not a violation

- **Fluent APIs** returning the same type: `builder.withX().withY()`, `arr.map().filter()`, jQuery,
  RxJS `pipe`. You are still talking to one friend.
- **Plain data structures / DTOs**: `response.data.user.name` on a JSON payload. Demeter targets
  objects with behaviour. Optional chaining is fine for data; for behaviour it hides a design issue.
- Do not "fix" Demeter by adding dozens of forwarding methods (`getCustomerCity()`); that bloats the
  middle object. Instead move the *behaviour* to where the data is.

In React, Demeter shows up as **prop drilling of deep objects**: `<Avatar user={user} />` reading
`user.profile.images.small.url`. Pass `src` instead; the component becomes reusable and testable.

## Exercise: tell the cart

`checkout` asks the cart for its items and computes the total and free-shipping decision itself.
Move that logic into `Cart.total()` and `Cart.qualifiesForFreeShipping()` (total ≥ 50), and make
`checkout` only *tell*.

```typescript exercise id=tell-cart
class Cart {
  items: { price: number; qty: number }[] = [];
  add(price: number, qty: number) { this.items.push({ price, qty }); return this; }
  // TODO: total() and qualifiesForFreeShipping()
}

function checkout(cart: Cart): string {
  // TODO: replace this ask-style logic with calls to cart methods
  let total = 0;
  for (const i of cart.items) total += i.price * i.qty;
  const free = total >= 50;
  return `total=${total} shipping=${free ? 0 : 5}`;
}

console.log(checkout(new Cart().add(10, 2)));
console.log(checkout(new Cart().add(20, 3)));
console.log(typeof (Cart.prototype as any).total);
```

```text expect id=tell-cart
total=20 shipping=5
total=60 shipping=0
function
```

```typescript solution id=tell-cart
class Cart {
  private items: { price: number; qty: number }[] = [];
  add(price: number, qty: number) { this.items.push({ price, qty }); return this; }
  total() { return this.items.reduce((s, i) => s + i.price * i.qty, 0); }
  qualifiesForFreeShipping() { return this.total() >= 50; }
}

function checkout(cart: Cart): string {
  return `total=${cart.total()} shipping=${cart.qualifiesForFreeShipping() ? 0 : 5}`;
}

console.log(checkout(new Cart().add(10, 2)));
console.log(checkout(new Cart().add(20, 3)));
console.log(typeof (Cart.prototype as any).total);
```

## Interview check

**Q: State the Law of Demeter.**
> A method should only call methods on itself, its parameters, objects it creates and its direct
> fields; not on objects returned by those. "Talk to friends, not strangers."

**Q: Is `a.b().c().d()` always a violation?**
> No. Fluent interfaces returning the same abstraction (builders, array methods, RxJS pipe) and
> navigation through plain data structures are fine. The concern is reaching through objects with
> behaviour and depending on their internal graph.

**Q: What is tell-don't-ask?**
> Instead of querying an object's state and deciding for it, tell the object what you want; the
> decision lives with the data, preserving encapsulation.

**Q: What is the wrong way to satisfy Demeter?**
> Adding wrapper getters for every nested field. It satisfies the letter but bloats the middle class.
> Move the behaviour that needs the data instead.

**Q: How does Demeter apply to React props?**
> Pass the exact values a component needs (`src`, `name`) instead of deep objects it must navigate;
> this decouples it from the data shape, helps memoisation and makes it reusable.
