---
title: State and memento
description: State makes behaviour depend on an explicit state object or transition table; memento captures and restores snapshots without breaking encapsulation.
minutes: 15
objectives:
  - Implement the state pattern and a transition-table state machine
  - Explain strategy versus state
  - Implement undo with mementos and bound their memory
---

## Explain it like I'm 10

State makes an object behave differently depending on which situation it is in, using an explicit list of states and allowed moves. Memento saves a snapshot so you can go back to it later.

**Picture it:** a traffic light is red, green or yellow, and from each colour only certain changes are allowed. Using five yes/no switches like "isRed", "isGreen" would allow nonsense, like red and green at once. Memento is a save point in a video game: you can return to it without the game showing you its internal workings.

**Tiny example:** a table: on TIMER, red goes to green, green to yellow, yellow to red. A FAULT sends any light to flashing, and only RESET gets it out. Anything else leaves the light as it is. A text editor stores a memento of the text before each change, so "undo" restores it.

**Words to know:**
- **State machine**: a set of states and the allowed transitions between them.
- **Transition table**: a lookup of state plus event to next state.
- **Boolean soup**: many true/false flags that allow impossible combinations.
- **State pattern**: each state is an object holding its own behaviour.
- **Memento**: a saved snapshot of an object's state.
- **Originator / caretaker**: the object saved / the one keeping snapshots.

## The problem: boolean soup

```typescript
// isLoading, isError, hasData... 2^3 = 8 combinations, most of them impossible but representable
const [isLoading, setLoading] = useState(false);
const [isError, setError] = useState(false);
const [data, setData] = useState(null);
```

Model **explicit states and allowed transitions** instead. In TypeScript the lightest form is a
discriminated union plus a transition function; the GoF form puts behaviour on state objects.

## Transition table

```typescript run
type State = "idle" | "loading" | "success" | "error";
type Event = "FETCH" | "RESOLVE" | "REJECT" | "RETRY" | "RESET";

const transitions: Record<State, Partial<Record<Event, State>>> = {
  idle: { FETCH: "loading" },
  loading: { RESOLVE: "success", REJECT: "error" },
  success: { RESET: "idle", FETCH: "loading" },
  error: { RETRY: "loading", RESET: "idle" },
};

function next(s: State, e: Event): State {
  const to = transitions[s][e];
  if (!to) { console.log(`  ignored ${e} in ${s}`); return s; }   // illegal transitions are explicit
  return to;
}

let s: State = "idle";
for (const e of ["RESOLVE", "FETCH", "REJECT", "RETRY", "RESOLVE"] as Event[]) {
  s = next(s, e);
  console.log(e, "->", s);
}
```

## GoF state: behaviour lives on the state

```typescript run
interface DocState { name: string; publish(d: Document): string; edit(d: Document): string }

class Document { state: DocState = Draft; role = "author"; }

const Draft: DocState = {
  name: "draft",
  publish: (d) => { d.state = Moderation; return "sent to moderation"; },
  edit: () => "edited",
};
const Moderation: DocState = {
  name: "moderation",
  publish: (d) => (d.role === "admin" ? ((d.state = Published), "published") : "needs admin"),
  edit: (d) => { d.state = Draft; return "back to draft"; },
};
const Published: DocState = {
  name: "published",
  publish: () => "already published",
  edit: () => "cannot edit published doc",
};

const doc = new Document();
console.log(doc.state.publish(doc), "|", doc.state.publish(doc));
doc.role = "admin";
console.log(doc.state.publish(doc), "|", doc.state.edit(doc), "|", doc.state.name);
```

**Strategy vs state**: same structure (context delegates to an interchangeable object), different
intent. A strategy is **chosen by the client** and the strategies do not know each other. States
**transition themselves** (or a table drives transitions), and they know their successors. Libraries:
XState implements statecharts (hierarchical, parallel states, guards); `useReducer` with a
discriminated union is the everyday version.

## Memento

Intent: capture an object's internal state so it can be restored later, **without exposing** that
state. Roles: originator (creates and restores mementos), memento (opaque snapshot), caretaker
(stores them, never inspects).

```typescript run
class Editor {
  #text = ""; #cursor = 0;
  type(s: string) { this.#text = this.#text.slice(0, this.#cursor) + s + this.#text.slice(this.#cursor); this.#cursor += s.length; }
  save() { return Object.freeze({ text: this.#text, cursor: this.#cursor }); }   // opaque to the caretaker
  restore(m: { text: string; cursor: number }) { this.#text = m.text; this.#cursor = m.cursor; }
  toString() { return `${this.#text}|${this.#cursor}`; }
}

class History {                         // caretaker with a bounded stack
  private stack: ReturnType<Editor["save"]>[] = [];
  constructor(private limit: number) {}
  push(m: ReturnType<Editor["save"]>) { this.stack.push(m); if (this.stack.length > this.limit) this.stack.shift(); }
  pop() { return this.stack.pop(); }
  get size() { return this.stack.length; }
}

const ed = new Editor(), h = new History(2);
for (const w of ["a", "b", "c", "d"]) { h.push(ed.save()); ed.type(w); }
console.log(ed.toString(), "history size", h.size);
ed.restore(h.pop()!); console.log(ed.toString());
ed.restore(h.pop()!); console.log(ed.toString());
console.log(h.pop() === undefined ? "no more undo (bounded)" : "more");
```

Command-based undo stores **inverse operations** (small, but every command needs a correct `undo`);
memento-based undo stores **snapshots** (simple, but memory-heavy; immutable state with structural
sharing makes snapshots cheap, which is how Redux undo libraries work).

## Exercise: traffic light state machine

Implement `next(state, event)` with states `red`, `green`, `yellow`, `flashing`. `TIMER` cycles
red→green→yellow→red; `FAULT` from any state goes to `flashing`; only `RESET` leaves `flashing` (to
`red`). Other events leave the state unchanged.

```typescript exercise id=traffic-light
type Light = "red" | "green" | "yellow" | "flashing";
type Ev = "TIMER" | "FAULT" | "RESET";

function next(s: Light, e: Ev): Light {
  return s; // TODO
}

let s: Light = "red";
const trace: string[] = [s];
for (const e of ["TIMER", "TIMER", "FAULT", "TIMER", "RESET", "TIMER", "RESET"] as Ev[]) { s = next(s, e); trace.push(s); }
console.log(trace.join(" > "));
```

```text expect id=traffic-light
red > green > yellow > flashing > flashing > red > green > green
```

```typescript solution id=traffic-light
type Light = "red" | "green" | "yellow" | "flashing";
type Ev = "TIMER" | "FAULT" | "RESET";

const table: Record<Light, Partial<Record<Ev, Light>>> = {
  red: { TIMER: "green", FAULT: "flashing" },
  green: { TIMER: "yellow", FAULT: "flashing" },
  yellow: { TIMER: "red", FAULT: "flashing" },
  flashing: { RESET: "red" },
};
function next(s: Light, e: Ev): Light {
  return table[s][e] ?? s;
}

let s: Light = "red";
const trace: string[] = [s];
for (const e of ["TIMER", "TIMER", "FAULT", "TIMER", "RESET", "TIMER", "RESET"] as Ev[]) { s = next(s, e); trace.push(s); }
console.log(trace.join(" > "));
```

## Interview check

**Q: Strategy vs state?**
> Same shape, different intent. Strategies are selected by the client and are independent; states
> represent the object's lifecycle and drive transitions to each other, so behaviour changes as the
> object moves through states.

**Q: Why prefer an explicit state machine over booleans like `isLoading` and `isError`?**
> Booleans allow impossible combinations (loading and error at once). A union or table makes only valid
> states representable and makes illegal transitions explicit and testable.

**Q: What are statecharts and when do you use XState?**
> Harel statecharts extend state machines with hierarchy, parallel regions, guards and actions. Use
> them for complex flows (checkout wizards, media players, auth) where a reducer becomes tangled.

**Q: How does memento preserve encapsulation?**
> Only the originator creates and reads the snapshot; the caretaker stores it as an opaque value and
> cannot inspect or modify the originator's internals.

**Q: Command-based undo vs memento-based undo?**
> Command undo stores inverse operations (low memory, but each undo must be correct); memento stores
> snapshots (simple and robust, but memory-heavy unless state is immutable with structural sharing).
> Bound the history in both.
