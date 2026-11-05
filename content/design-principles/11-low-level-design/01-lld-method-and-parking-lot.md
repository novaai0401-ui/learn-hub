---
title: The LLD method, applied to a parking lot
description: A repeatable five-step approach (requirements, entities, interfaces, patterns, extension) worked through the most-asked LLD question.
minutes: 18
objectives:
  - Run the five-step LLD method within 45 minutes
  - Model a parking lot with clear entities and an allocation strategy
  - Field the standard extension questions without redesigning
---

## Explain it like I'm 10

Low-level design (LLD) interviews ask you to design the classes for a small system, like a parking lot. A repeatable method stops you from freezing.

**Picture it:** building a Lego garage from a picture. First you decide what it must do (fit cars and bikes). Then you list the pieces (floors, spots, gates, tickets). Then how they connect. Then which known building tricks fit. Finally, you ask "what if we add electric chargers?" and see what you would change.

**Tiny example:** entities: ParkingLot, Floor, Spot (small, compact, large), Vehicle (motorcycle, car, truck), Ticket. A truck fits only a large spot, so the lot gives each vehicle the smallest spot that fits. Pricing is a strategy: hourly on weekdays, flat rate at weekends. Adding a weekend price means adding one new strategy, not editing the lot.

**Words to know:**
- **LLD**: low-level design, designing classes and interfaces.
- **Requirements**: what the system must do and its limits.
- **Entity**: a main concept that becomes a class.
- **Interface**: the methods a class promises.
- **Pricing strategy**: a swappable way to calculate the fee.
- **Extension question**: an interviewer's "what if" to test how well your design handles change.

## The method

```text
1 Requirements  (5 min)  clarify functional scope + constraints; write them down; agree what is OUT
2 Entities      (5 min)  nouns -> classes/value objects; relationships; enums
3 Interfaces    (10 min) the public operations (verbs) and their signatures
4 Patterns      (15 min) only where a force exists: varying rule -> strategy, lifecycle -> state, ...
5 Extension     (10 min) walk through 2-3 likely changes; show they touch one place
```

Interviewers grade: clarifying questions, clean responsibilities, sensible names, extensibility,
handling of edge cases (full lot, lost ticket), concurrency awareness, and **not** pattern-stuffing.

## 1. Requirements

Functional: multiple floors; spot sizes small, compact, large; vehicles motorcycle, car, truck; issue
a ticket on entry; compute the fee on exit; show free spots per type.

Ask about: payment methods (out of scope here), reservations (out), EV charging (extension),
pricing rules (hourly, with a first-hour rate), concurrency (multiple entry gates).

## 2. Entities

```text
ParkingLot 1──* Floor 1──* Spot(id, size, vehicle?)
Vehicle(plate, type)          Ticket(id, plate, spotId, entryTime)
VehicleType enum              SpotSize enum
AllocationStrategy «interface»   PricingStrategy «interface»   Clock «interface»
```

## 3 and 4. Interfaces and patterns

- **Strategy** for allocation (nearest first, fill floor by floor) and pricing (hourly, flat weekend).
- **Facade**: `ParkingLot` exposes `park` / `leave` / `availability`.
- **Clock** injected so fees are testable.
- Fit rule: motorcycle → any spot; car → compact or large; truck → large.

```typescript run
type VehicleType = "motorcycle" | "car" | "truck";
type SpotSize = "small" | "compact" | "large";
const FITS: Record<VehicleType, SpotSize[]> = { motorcycle: ["small", "compact", "large"], car: ["compact", "large"], truck: ["large"] };

class Spot { vehicle?: string; constructor(readonly id: string, readonly floor: number, readonly size: SpotSize) {} get free() { return !this.vehicle; } }
type Ticket = { id: string; plate: string; spotId: string; entry: number };

interface AllocationStrategy { pick(candidates: Spot[], type: VehicleType): Spot | undefined }
interface PricingStrategy { fee(type: VehicleType, minutes: number): number }
interface Clock { now(): number }   // minutes since epoch, for simplicity

// Smallest fitting spot first, then lowest floor: keeps large spots for trucks
const bestFit: AllocationStrategy = {
  pick(c, type) {
    const order = FITS[type];
    return [...c].sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size) || a.floor - b.floor || a.id.localeCompare(b.id))[0];
  },
};
const hourly: PricingStrategy = {
  fee(type, minutes) {
    const rate = { motorcycle: 1, car: 3, truck: 6 }[type];
    return Math.max(1, Math.ceil(minutes / 60)) * rate;     // started hours, minimum one
  },
};

class ParkingLot {
  private spots: Spot[] = [];
  private tickets = new Map<string, Ticket>();
  private seq = 0;
  constructor(layout: Record<SpotSize, number>[], private alloc: AllocationStrategy, private pricing: PricingStrategy, private clock: Clock) {
    layout.forEach((floor, f) => (Object.keys(floor) as SpotSize[]).forEach((size) => {
      for (let i = 0; i < floor[size]; i++) this.spots.push(new Spot(`F${f}-${size[0]}${i}`, f, size));
    }));
  }
  park(plate: string, type: VehicleType): Ticket | "FULL" {
    const candidates = this.spots.filter((s) => s.free && FITS[type].includes(s.size));
    const spot = this.alloc.pick(candidates, type);
    if (!spot) return "FULL";
    spot.vehicle = plate;
    const t = { id: `T${++this.seq}`, plate, spotId: spot.id, entry: this.clock.now() };
    this.tickets.set(t.id, t);
    return t;
  }
  leave(ticketId: string, type: VehicleType): number {
    const t = this.tickets.get(ticketId);
    if (!t) throw new Error("unknown ticket");
    this.spots.find((s) => s.id === t.spotId)!.vehicle = undefined;
    this.tickets.delete(ticketId);
    return this.pricing.fee(type, this.clock.now() - t.entry);
  }
  availability() {
    const out: Record<string, number> = {};
    for (const s of this.spots) if (s.free) out[s.size] = (out[s.size] ?? 0) + 1;
    return out;
  }
}

let t = 0;
const clock: Clock = { now: () => t };
const lot = new ParkingLot([{ small: 1, compact: 1, large: 1 }, { small: 0, compact: 1, large: 1 }], bestFit, hourly, clock);
const bike = lot.park("M-1", "motorcycle") as Ticket;
const car = lot.park("C-1", "car") as Ticket;
const truck = lot.park("T-1", "truck") as Ticket;
console.log(bike.spotId, car.spotId, truck.spotId, lot.availability());
t = 125;
console.log("car fee", lot.leave(car.id, "car"), "| truck fee", lot.leave(truck.id, "truck"));
console.log(lot.park("T-2", "truck"), lot.park("T-3", "truck"), lot.park("T-4", "truck"));
```

## 5. Extension questions (and where the change lands)

| Change | Touches |
|---|---|
| Weekend flat rate | New `PricingStrategy`; composition root chooses |
| EV spots with chargers | Add `"ev"` size and a `FITS` entry; allocation unchanged |
| Reserve a spot | New `Reservation` entity; spot gains a `reservedUntil`; allocation filters it |
| Multiple entry gates (concurrency) | `park` must be atomic: a per-lot lock or DB row lock (`SELECT ... FOR UPDATE SKIP LOCKED`) or compare-and-set on the spot |
| Display boards per floor | Observer: lot emits `SpotFreed` / `SpotTaken` events |
| Payment methods | Strategy / adapter per provider at checkout |

## Exercise: a weekend pricing strategy

Implement `weekendFlat` (motorcycle 5, car 10, truck 20, regardless of minutes) and `firstHourFree`
that wraps any strategy: the first 60 minutes are free, after that it charges the wrapped strategy for
the **full** duration (a decorator over a strategy).

```typescript exercise id=pricing-strategies
type VehicleType = "motorcycle" | "car" | "truck";
interface PricingStrategy { fee(type: VehicleType, minutes: number): number }
const hourly: PricingStrategy = { fee: (type, m) => Math.max(1, Math.ceil(m / 60)) * { motorcycle: 1, car: 3, truck: 6 }[type] };

const weekendFlat: PricingStrategy = { fee: () => 0 };                 // TODO
const firstHourFree = (inner: PricingStrategy): PricingStrategy => inner; // TODO

console.log(weekendFlat.fee("car", 400), weekendFlat.fee("truck", 5));
const promo = firstHourFree(hourly);
console.log(promo.fee("car", 45), promo.fee("car", 61), promo.fee("truck", 180));
```

```text expect id=pricing-strategies
10 20
0 6 18
```

```typescript solution id=pricing-strategies
type VehicleType = "motorcycle" | "car" | "truck";
interface PricingStrategy { fee(type: VehicleType, minutes: number): number }
const hourly: PricingStrategy = { fee: (type, m) => Math.max(1, Math.ceil(m / 60)) * { motorcycle: 1, car: 3, truck: 6 }[type] };

const weekendFlat: PricingStrategy = { fee: (type) => ({ motorcycle: 5, car: 10, truck: 20 })[type] };
const firstHourFree = (inner: PricingStrategy): PricingStrategy => ({ fee: (type, m) => (m <= 60 ? 0 : inner.fee(type, m)) });

console.log(weekendFlat.fee("car", 400), weekendFlat.fee("truck", 5));
const promo = firstHourFree(hourly);
console.log(promo.fee("car", 45), promo.fee("car", 61), promo.fee("truck", 180));
```

## Interview check

**Q: What are your first questions on "design a parking lot"?**
> Vehicle and spot types and the fit rules, number of floors and gates, pricing model, payment and
> reservations in or out of scope, whether to model displays, and concurrency across gates.

**Q: Why use a strategy for spot allocation?**
> Allocation policy (best fit, nearest to exit, fill floor by floor) is the rule most likely to vary;
> isolating it lets you change or A/B it without touching ticketing or pricing.

**Q: How do you handle two gates allocating the same spot?**
> Make allocation atomic: a lock around find-and-claim in a single process, or in a database a
> conditional update / `SELECT ... FOR UPDATE SKIP LOCKED`, retrying on conflict.

**Q: Why inject a clock?**
> Fees depend on time; a fake clock makes fee tests deterministic and lets you test edge cases like
> exactly 60 minutes or midnight crossover.

**Q: What would you leave out of a 45-minute LLD answer?**
> Persistence details, UI and payment integration beyond an interface. State the assumption, show the
> seam where it would plug in, and spend the time on responsibilities and extension.
