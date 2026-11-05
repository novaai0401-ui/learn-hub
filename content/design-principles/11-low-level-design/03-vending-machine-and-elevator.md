---
title: Vending machine and elevator
description: Two state-machine LLD questions - a vending machine with the state pattern and change-making, and an elevator controller with the SCAN/LOOK scheduling strategy.
minutes: 18
objectives:
  - Model a vending machine as explicit states with legal transitions
  - Return change with a greedy algorithm and know when greedy fails
  - Design an elevator controller with a pluggable scheduling strategy
---

## Explain it like I'm 10

Two design questions that are really about states. A vending machine moves between waiting, has-money, dispensing and so on. An elevator decides which floor to go to next.

**Picture it:** a vending machine is like a board game where each square has its own rules. On "waiting" you can only insert money; on "has money" you can pick an item or ask for a refund. An elevator is like a bus that keeps going in one direction picking people up until nobody further wants to go that way, then turns around.

**Tiny example:** you pick a 65-cent drink, then insert a 100-cent coin. The machine dispenses it and returns 35 cents, largest coins first: 25 and 10. If the item is sold out, the machine says "unavailable" when you pick it, and cancelling while paying refunds your coins. An elevator at floor 3 going up with calls at 5, 7 and 1 stops at 5, 7, then goes down to 1.

**Words to know:**
- **State pattern**: each state is an object deciding what actions do.
- **Transition**: moving from one state to another.
- **Change-making**: working out which coins to return.
- **SCAN**: the elevator sweeps to the end in one direction, then reverses.
- **LOOK**: like SCAN, but turns as soon as there are no more requests ahead.
- **Dispatcher**: the part choosing which elevator answers a call.

## Vending machine

**Requirements**: select a product, insert coins (5, 10, 25, 100 cents), dispense when paid, return
change, cancel to refund, out-of-stock handling, admin restock. **States**: `Idle → Selected →
Paying → (Dispensing) → Idle`, plus cancel from `Selected`/`Paying`.

```text
          select(ok)            insert (< price)
   Idle ─────────────▶ Selected ─────────────▶ Paying ──┐ insert (< price)
    ▲                    │ cancel                │  ◀───┘
    │◀───────────────────┘                       │ insert (>= price): dispense + change
    │◀───────────── cancel: refund ──────────────┤
    └◀───────────────────────────────────────────┘
```

```typescript run
type Coin = 5 | 10 | 25 | 100;
interface State { name: string; select(m: Machine, code: string): string; insert(m: Machine, c: Coin): string; cancel(m: Machine): string }

class Machine {
  state: State = Idle;
  selected?: string;
  paid = 0;
  stock = new Map<string, { price: number; qty: number }>();
  coins = new Map<Coin, number>([[100, 2], [25, 4], [10, 4], [5, 4]]);   // change float
  set(s: State) { this.state = s; }
  select(code: string) { return this.state.select(this, code); }
  insert(c: Coin) { return this.state.insert(this, c); }
  cancel() { return this.state.cancel(this); }
}

function makeChange(m: Machine, amount: number): Coin[] | null {   // greedy, largest coin first
  const out: Coin[] = [];
  const avail = new Map(m.coins);
  for (const c of [100, 25, 10, 5] as Coin[]) {
    while (amount >= c && (avail.get(c) ?? 0) > 0) { amount -= c; avail.set(c, avail.get(c)! - 1); out.push(c); }
  }
  if (amount !== 0) return null;
  m.coins = avail;
  return out;
}

const Idle: State = {
  name: "idle",
  select(m, code) {
    const p = m.stock.get(code);
    if (!p || p.qty === 0) return `${code} unavailable`;
    m.selected = code; m.set(Selected); return `selected ${code} (${p.price})`;
  },
  insert: () => "select a product first",
  cancel: () => "nothing to cancel",
};
const Selected: State = {
  name: "selected",
  select: (m, code) => { m.set(Idle); return Idle.select(m, code); },
  insert(m, c) { m.set(Paying); return Paying.insert(m, c); },
  cancel(m) { m.selected = undefined; m.set(Idle); return "cancelled"; },
};
const Paying: State = {
  name: "paying",
  select: () => "finish or cancel payment first",
  insert(m, c) {
    m.paid += c; m.coins.set(c, (m.coins.get(c) ?? 0) + 1);
    const p = m.stock.get(m.selected!)!;
    if (m.paid < p.price) return `paid ${m.paid}/${p.price}`;
    const change = makeChange(m, m.paid - p.price);
    if (change === null) return Paying.cancel(m) + " (cannot make change)";
    p.qty--;
    const msg = `dispense ${m.selected}, change [${change.join(",")}]`;
    m.paid = 0; m.selected = undefined; m.set(Idle);
    return msg;
  },
  cancel(m) {
    const refund = makeChange(m, m.paid) ?? [];
    const msg = `refund [${refund.join(",")}]`;
    m.paid = 0; m.selected = undefined; m.set(Idle);
    return msg;
  },
};

const vm = new Machine();
vm.stock.set("A1", { price: 65, qty: 1 }).set("B2", { price: 120, qty: 0 });
for (const step of [() => vm.insert(25), () => vm.select("B2"), () => vm.select("A1"), () => vm.insert(25), () => vm.insert(25), () => vm.insert(25), () => vm.select("A1")]) {
  console.log(step(), "->", vm.state.name);
}
vm.stock.get("A1")!.qty = 5;
vm.select("A1"); vm.insert(100);
console.log("after 100 coin:", vm.state.name);
```

**Greedy change** is optimal for canonical coin systems like (5, 10, 25, 100) when supply is
unlimited, but can fail with limited supply or odd denominations (coins 1, 3, 4 for 6: greedy gives
4+1+1, optimal is 3+3). Mention DP (coin change) as the general fix.

## Elevator

**Requirements**: N floors, one car first (then M cars), hall calls (up/down buttons) and car calls
(floor buttons), doors, direction display. **Entities**: `Elevator` (floor, direction, door state,
stops), `Request` (floor, direction?), `Controller`, `SchedulingStrategy`. **States** per car:
`Idle`, `MovingUp`, `MovingDown`, `DoorsOpen`.

**Scheduling**: FCFS causes zig-zagging. **SCAN** (the "elevator algorithm" from disk scheduling)
keeps moving in one direction serving stops until the end; **LOOK** reverses as soon as there are
no more requests ahead. Multi-car dispatch is a second strategy: pick the car with the lowest
estimated time to arrival, preferring cars already moving towards the call.

```typescript run
interface Scheduler { order(current: number, dir: "up" | "down", stops: number[]): number[] }

const fcfs: Scheduler = { order: (_c, _d, stops) => [...stops] };
const look: Scheduler = {
  order(current, dir, stops) {
    const up = stops.filter((s) => s >= current).sort((a, b) => a - b);
    const down = stops.filter((s) => s < current).sort((a, b) => b - a);
    return dir === "up" ? [...up, ...down] : [...down, ...up];
  },
};

function simulate(start: number, dir: "up" | "down", requests: number[], s: Scheduler) {
  const path = s.order(start, dir, [...new Set(requests)]);
  let pos = start, travelled = 0;
  for (const f of path) { travelled += Math.abs(f - pos); pos = f; }
  return `${path.join("->")} (floors travelled: ${travelled})`;
}

const calls = [8, 2, 9, 3, 7];
console.log("FCFS:", simulate(5, "up", calls, fcfs));
console.log("LOOK:", simulate(5, "up", calls, look));
```

Simplification: real controllers also weigh hall-call direction (an "up" call at floor 3 is not
served by a car passing 3 on its way down), door timing, capacity and peak modes (lobby up-peak).

## Exercise: vending machine refund paths

Using a minimal state machine, implement `next(state, event)` for states `idle`, `selected`,
`paying` and events `SELECT`, `COIN`, `PAID_ENOUGH`, `CANCEL`. Illegal events return the same state
and are reported as `"!"` in the trace. `PAID_ENOUGH` dispenses and returns to `idle`.

```typescript exercise id=vending-fsm
type S = "idle" | "selected" | "paying";
type E = "SELECT" | "COIN" | "PAID_ENOUGH" | "CANCEL";

function next(s: S, e: E): S | null {
  return null; // TODO: return null for illegal transitions
}

let s: S = "idle";
const trace: string[] = [];
for (const e of ["COIN", "SELECT", "COIN", "SELECT", "COIN", "PAID_ENOUGH", "CANCEL", "SELECT", "CANCEL"] as E[]) {
  const n = next(s, e);
  trace.push(n === null ? `${e}!` : `${e}>${n}`);
  if (n !== null) s = n;
}
console.log(trace.join(" "));
```

```text expect id=vending-fsm
COIN! SELECT>selected COIN>paying SELECT! COIN>paying PAID_ENOUGH>idle CANCEL! SELECT>selected CANCEL>idle
```

```typescript solution id=vending-fsm
type S = "idle" | "selected" | "paying";
type E = "SELECT" | "COIN" | "PAID_ENOUGH" | "CANCEL";

const table: Record<S, Partial<Record<E, S>>> = {
  idle: { SELECT: "selected" },
  selected: { COIN: "paying", CANCEL: "idle", SELECT: "selected" },
  paying: { COIN: "paying", PAID_ENOUGH: "idle", CANCEL: "idle" },
};
function next(s: S, e: E): S | null {
  return table[s][e] ?? null;
}

let s: S = "idle";
const trace: string[] = [];
for (const e of ["COIN", "SELECT", "COIN", "SELECT", "COIN", "PAID_ENOUGH", "CANCEL", "SELECT", "CANCEL"] as E[]) {
  const n = next(s, e);
  trace.push(n === null ? `${e}!` : `${e}>${n}`);
  if (n !== null) s = n;
}
console.log(trace.join(" "));
```

## Exercise: pick the nearest elevator

Implement `dispatch(cars, callFloor, callDir)`: score each car as `|floor - callFloor|`, but a car
moving **towards** the call in the same direction gets that distance, an idle car gets distance + 2,
and a car moving away or in the opposite direction gets distance + 10. Pick the lowest score; ties go
to the lower id.

```typescript exercise id=elevator-dispatch
type Car = { id: number; floor: number; dir: "up" | "down" | "idle" };

function dispatch(cars: Car[], callFloor: number, callDir: "up" | "down"): number {
  return cars[0].id; // TODO
}

const cars: Car[] = [{ id: 1, floor: 1, dir: "up" }, { id: 2, floor: 6, dir: "idle" }, { id: 3, floor: 9, dir: "down" }];
console.log(dispatch(cars, 4, "up"));
console.log(dispatch(cars, 7, "down"));
console.log(dispatch(cars, 0, "up"));
```

```text expect id=elevator-dispatch
1
3
2
```

```typescript solution id=elevator-dispatch
type Car = { id: number; floor: number; dir: "up" | "down" | "idle" };

function dispatch(cars: Car[], callFloor: number, callDir: "up" | "down"): number {
  const score = (c: Car) => {
    const d = Math.abs(c.floor - callFloor);
    if (c.dir === "idle") return d + 2;
    const towards = (c.dir === "up" && c.floor <= callFloor) || (c.dir === "down" && c.floor >= callFloor);
    return towards && c.dir === callDir ? d : d + 10;
  };
  return [...cars].sort((a, b) => score(a) - score(b) || a.id - b.id)[0].id;
}

const cars: Car[] = [{ id: 1, floor: 1, dir: "up" }, { id: 2, floor: 6, dir: "idle" }, { id: 3, floor: 9, dir: "down" }];
console.log(dispatch(cars, 4, "up"));
console.log(dispatch(cars, 7, "down"));
console.log(dispatch(cars, 0, "up"));
```

## Interview check

**Q: Why model a vending machine with the state pattern?**
> Behaviour of every operation depends on the current state (inserting a coin before selecting is
> illegal); state objects or a table make legal transitions explicit and remove nested conditionals.

**Q: When does greedy change-making fail?**
> With non-canonical denominations (1, 3, 4 for 6) or limited coin supply; dynamic programming (coin
> change) finds an optimal or feasible combination in those cases.

**Q: What happens if the machine cannot make change?**
> Decide up front: refuse the sale and refund (as in the lesson), show "exact change only" when the
> float is low, or check feasibility before accepting the final coin.

**Q: SCAN vs LOOK for elevators?**
> SCAN travels to the end in the current direction before reversing; LOOK reverses as soon as no
> requests remain ahead. Both avoid FCFS zig-zagging; LOOK wastes less travel.

**Q: How would you extend the elevator design to many cars?**
> Add a dispatcher strategy that scores cars by estimated time to arrival (distance, direction,
> pending stops, load), keep each car's own stop scheduling, and publish state for displays via
> observer.
