---
title: Interface Segregation and Dependency Inversion
description: Clients should not depend on methods they do not use, and high-level policy should own the abstraction that low-level details implement.
minutes: 15
objectives:
  - Split a fat interface by client need
  - Invert a dependency so policy does not import infrastructure
  - Distinguish DIP, dependency injection and IoC containers
---

## Explain it like I'm 10

Two more SOLID rules. Interface Segregation: do not force code to depend on methods it does not use. Dependency Inversion: important high-level code should define what it needs, and low-level details should fit that, not the other way round.

**Picture it:** a TV remote with 80 buttons when you only need volume and channel. A small remote is easier to use and to replace. For the second idea, think of a wall socket: the house decides the socket shape, and every appliance's plug fits it. The house does not rewire itself for each new kettle.

**Tiny example:** a report screen needs only "read orders". Giving it a repository with read, write and delete means a change to delete can affect it. Give it a small "read orders" interface. And an order service should ask for "a notifier", not "the email library", so you can swap in text messages.

**Words to know:**
- **ISP**: Interface Segregation Principle.
- **DIP**: Dependency Inversion Principle.
- **Interface**: a list of methods a type promises.
- **High-level policy**: the business rules.
- **Low-level detail**: databases, email, frameworks.
- **Abstraction**: an interface both sides depend on.

## Interface Segregation (ISP)

"No client should be forced to depend on methods it does not use." Fat interfaces cause fake
implementations (`throw new Error("not implemented")`, an LSP smell) and recompilation or re-testing
ripples when an unrelated method changes.

```typescript run
// Fat: every device must implement everything
interface Machine { print(doc: string): string; scan(): string; fax(n: string): string }

// Segregated by client: each consumer asks for only what it needs
interface Printer { print(doc: string): string }
interface Scanner { scan(): string }

class BasicPrinter implements Printer { print(d: string) { return `printed ${d}`; } }
class OfficeMachine implements Printer, Scanner {
  print(d: string) { return `office printed ${d}`; }
  scan() { return "scanned page"; }
}

function printAll(p: Printer, docs: string[]) { return docs.map((d) => p.print(d)); }
console.log(printAll(new BasicPrinter(), ["a"]).join());
console.log(printAll(new OfficeMachine(), ["b"]).join());
```

In React, ISP shows up as **narrow props**: pass `onSelect(id)` and `label`, not the whole `user`
object and the whole store. Components that take everything re-render on everything and are hard to
reuse.

## Dependency Inversion (DIP)

Two rules (Martin):
1. High-level modules should not depend on low-level modules; **both depend on abstractions**.
2. Abstractions should not depend on details; details depend on abstractions.

The "inversion" is about **ownership**: the interface lives with the policy (the domain), and the
infrastructure package imports it, so source-code dependencies point *against* the flow of control.

```text
Before:  OrderService ──imports──▶ PostgresOrderRepo ──▶ pg driver

After:   OrderService ──uses──▶ «OrderRepo» (owned by domain)
                                      ▲
         PostgresOrderRepo ──implements┘      (infra depends on domain)
```

```typescript run
// Domain layer owns the port
interface OrderRepo { save(o: { id: string; total: number }): void; count(): number }
interface Clock { now(): number }

class OrderService {
  constructor(private repo: OrderRepo, private clock: Clock) {}
  place(id: string, total: number) {
    if (total <= 0) return "rejected";
    this.repo.save({ id, total });
    return `placed ${id} at t=${this.clock.now()}`;
  }
}

// Infrastructure / test adapters implement it
class InMemoryOrderRepo implements OrderRepo {
  private rows: unknown[] = [];
  save(o: unknown) { this.rows.push(o); }
  count() { return this.rows.length; }
}
const fixedClock: Clock = { now: () => 1000 };

const repo = new InMemoryOrderRepo();
const svc = new OrderService(repo, fixedClock);     // composition root wires concrete parts
console.log(svc.place("o-1", 50));
console.log(svc.place("o-2", 0));
console.log(repo.count());
```

| Term | Meaning |
|---|---|
| DIP | A *design principle* about the direction of source dependencies |
| Dependency injection | A *technique*: pass dependencies in (constructor, parameter, property) instead of constructing them |
| IoC container | A *tool* that automates DI (Spring, Angular injector, InversifyJS, NestJS) |

You can do DI without DIP (injecting a concrete class) and DIP without a container (manual wiring in
`main`). In Spring: `@Service class OrderService(OrderRepo repo)` with a `@Repository` implementing
the interface is DIP plus container-driven constructor injection.

## Exercise: segregate a repository

`ReportPage` only reads. Define `Reader<T>` with `all(): T[]` and `Writer<T>` with `add(x: T)`.
Implement `MemoryStore` with both. `renderReport` must take only a `Reader<string>`; a `readOnly`
view object exposing just `all` must also work with it.

```typescript exercise id=isp-store
// TODO: interfaces Reader<T> and Writer<T>, class MemoryStore<T>
class MemoryStore<T> {
  private items: T[] = [];
}

function renderReport(source: { all(): string[] }) {
  return `${source.all().length} items: ${source.all().join("/")}`;
}

const store = new MemoryStore<string>();
(store as any).add?.("x");
(store as any).add?.("y");
console.log(renderReport(store as any));
const readOnly = { all: () => (store as any).all() };
console.log(renderReport(readOnly));
console.log("add" in readOnly);
```

```text expect id=isp-store
2 items: x/y
2 items: x/y
false
```

```typescript solution id=isp-store
interface Reader<T> { all(): T[] }
interface Writer<T> { add(x: T): void }
class MemoryStore<T> implements Reader<T>, Writer<T> {
  private items: T[] = [];
  add(x: T) { this.items.push(x); }
  all() { return [...this.items]; }
}

function renderReport(source: Reader<string>) {
  return `${source.all().length} items: ${source.all().join("/")}`;
}

const store = new MemoryStore<string>();
store.add("x");
store.add("y");
console.log(renderReport(store));
const readOnly: Reader<string> = { all: () => store.all() };
console.log(renderReport(readOnly));
console.log("add" in readOnly);
```

## Exercise: invert the notifier

`AlertService` currently constructs an SMS client inside. Change it to receive a `Sender`
(`send(to, text): string`) via the constructor, then run it with the provided `fakeSender`.

```typescript exercise id=dip-alert
interface Sender { send(to: string, text: string): string }

class SmsClient { send(to: string, text: string) { return `SMS to ${to}: ${text}`; } }

class AlertService {
  private sender = new SmsClient(); // TODO: inject a Sender instead
  alert(user: string, level: number) {
    if (level < 3) return "ignored";
    return this.sender.send(user, `level ${level}`);
  }
}

const sent: string[] = [];
const fakeSender: Sender = { send: (to, text) => { sent.push(to); return `FAKE ${to} ${text}`; } };
const svc = new (AlertService as any)(fakeSender);
console.log(svc.alert("ada", 5));
console.log(svc.alert("bo", 1));
console.log(sent.join(","));
```

```text expect id=dip-alert
FAKE ada level 5
ignored
ada
```

```typescript solution id=dip-alert
interface Sender { send(to: string, text: string): string }

class SmsClient implements Sender { send(to: string, text: string) { return `SMS to ${to}: ${text}`; } }

class AlertService {
  constructor(private sender: Sender) {}
  alert(user: string, level: number) {
    if (level < 3) return "ignored";
    return this.sender.send(user, `level ${level}`);
  }
}

const sent: string[] = [];
const fakeSender: Sender = { send: (to, text) => { sent.push(to); return `FAKE ${to} ${text}`; } };
const svc = new AlertService(fakeSender);
console.log(svc.alert("ada", 5));
console.log(svc.alert("bo", 1));
console.log(sent.join(","));
```

## Interview check

**Q: What does ISP prevent, concretely?**
> Implementers writing fake or throwing methods they do not need, and clients being coupled to (and
> re-tested for) changes in methods they never call.

**Q: What is "inverted" in Dependency Inversion?**
> Source-code dependency direction and interface ownership: the high-level module defines the
> abstraction and the low-level module depends on it, so infrastructure points at the domain.

**Q: DIP vs DI vs IoC container?**
> DIP is a principle about dependency direction; DI is the technique of passing dependencies in; an
> IoC container automates the wiring. You can do any of them without the others.

**Q: Give an example of DIP improving testability.**
> A service depending on `Clock` and `PaymentGateway` interfaces can be tested with a fixed clock and
> a fake gateway: deterministic, fast, no network, and failure paths are easy to trigger.

**Q: What is a composition root?**
> The single place near the entry point (`main`, the app bootstrap, a Spring context) where concrete
> implementations are created and wired. Everywhere else depends only on abstractions.
