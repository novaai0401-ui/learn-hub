---
title: Rapid-fire Q&A
description: Thirty short questions across principles and patterns, answered the way a senior candidate should - precise, with the trade-off.
minutes: 15
objectives:
  - Answer core principle and pattern questions in two sentences
  - Distinguish commonly confused patterns
  - Practise identifying a pattern from code
---

## Explain it like I'm 10

This lesson is a fast review: short questions on principles and patterns, each answered in a sentence or two, the way a senior candidate would, with the trade-off included.

**Picture it:** a quick-fire quiz round on a game show. You get "decorator or proxy?" and must answer fast, then add one line of "why". Pairs that sound alike are the trickiest, so you practise telling them apart.

**Tiny example:** "Adapter or facade?" Adapter changes one interface to fit another; facade simplifies a whole subsystem. "Strategy or state?" Strategy is chosen by the caller; state changes itself as events happen. "What principle does adding a new class instead of editing a switch follow?" Open/Closed.

**Words to know:**
- **Rapid-fire**: very short questions and answers.
- **Confusable pair**: two patterns or principles that are easy to mix up.
- **Trade-off**: what a choice costs as well as what it gains.
- **Spot the pattern**: naming the pattern a code snippet uses.
- **Classify the change**: saying which principle a change helps or breaks.

Answer aloud before reading each answer. A good senior answer names the **intent**, a **real
example** and the **cost**.

## Principles

**SRP in one line?** One reason to change: a module answers to one actor.
**OCP?** Add behaviour by adding code behind a stable abstraction, not by editing tested code.
**LSP?** Subtypes must honour the base contract: no stronger preconditions, weaker postconditions or
broken invariants.
**ISP?** Clients should depend only on the methods they use; split fat interfaces by client.
**DIP?** Policy owns the abstraction, details implement it; source dependencies point inward.
**DRY?** One authoritative representation of each piece of knowledge, not "no similar lines".
**YAGNI?** Do not build for speculative needs; keep the design easy to change instead.
**Law of Demeter?** Talk only to direct collaborators; avoid reaching through returned objects.
**Coupling vs cohesion?** Dependence between modules vs relatedness inside one; aim low and high.
**Composition over inheritance?** Assemble behaviour from parts to avoid fragile base classes and
class explosions; inherit only for stable is-a with designed extension points.

## Confusable pairs

| Pair | The difference |
|---|---|
| Strategy vs state | client picks the strategy; states transition themselves |
| Decorator vs proxy | adds behaviour, stackable vs controls access to the subject |
| Adapter vs facade | fits an existing interface vs simplifies a subsystem with a new one |
| Adapter vs bridge | retrofit vs designed up front to vary two axes |
| Factory method vs abstract factory | one product via subclass/function vs a family of matching products |
| Builder vs factory | step-by-step construction with validation vs choosing which type |
| Observer vs pub/sub | direct subscription vs broker-decoupled topics |
| Observer vs mediator | broadcast one-to-many vs central coordination of many-to-many |
| Command vs strategy | a request to execute (queue, undo) vs an algorithm to use |
| Template method vs strategy | inheritance varies steps vs composition swaps the whole algorithm |
| Composite vs decorator | tree of many children vs single wrapped component |
| Entity vs value object | identity vs equality by value and immutability |

## Spot the pattern

```typescript run
// Identify each pattern, then check the printed answers.
const samples: [string, string][] = [
  ["app.use((req, res, next) => { auth(req) ? next() : res.status(401).end(); })", "chain of responsibility"],
  ["const withErrorBoundary = (C) => (props) => <Boundary><C {...props} /></Boundary>", "decorator (HOC)"],
  ["items.sort((a, b) => a.price - b.price)", "strategy"],
  ["store.dispatch({ type: 'todo/added', payload })", "command (action object)"],
  ["el.addEventListener('click', handler, { signal })", "observer"],
  ["new Proxy(target, { get(t, k) { track(k); return t[k]; } })", "proxy"],
  ["function* walk(node) { yield node; for (const c of node.children) yield* walk(c); }", "iterator"],
  ["babel plugin: { visitor: { Identifier(path) { ... } } }", "visitor"],
  ["const api = createApi({ baseQuery: fetchBaseQuery({ baseUrl }) })", "factory (+ builder config)"],
  ["<ThemeProvider theme={dark}><Button/><Dialog/></ThemeProvider>", "abstract factory / DI via context"],
];
samples.forEach(([code, answer], i) => console.log(`${i + 1}. ${answer.padEnd(34)} ${code.slice(0, 60)}`));
```

## Quick ones interviewers love

**Why is singleton an anti-pattern?** Global access hides dependencies and shares mutable state
across tests and requests; inject a single instance instead.
**Is a React custom hook a pattern?** It is the reuse mechanism; specific hooks act as strategy
(injected behaviour) or observer (subscriptions).
**What does "program to an interface" mean?** Depend on the contract (types/behaviour), not a
concrete class, so implementations can be substituted.
**Most over-used pattern?** Singleton, then factories and abstract base classes added "for
flexibility" with one implementation.
**What does the visitor pattern trade?** Easy new operations for hard new element types.
**Why prefer immutable value objects?** Safe sharing, value equality, no defensive copies, usable as
map keys.
**What is a code smell?** A surface symptom that usually indicates a deeper design problem; not a bug
by itself.
**What is technical debt?** Ward Cunningham's metaphor: the extra future cost of choosing an easier
solution now; deliberate debt is fine if repaid.

## Exercise: classify the change

For each symptom, print which SOLID principle the current design violates. Implement
`diagnose(symptom)` using the table, returning `"none"` for unknown symptoms.

```typescript exercise id=classify-change
const table: Record<string, string> = {
  "new payment type requires editing a switch in 6 files": "OCP",
  "Square subclass breaks code that resizes rectangles": "LSP",
  "read-only widget must implement save()": "ISP",
  "domain service imports the Postgres driver": "DIP",
  "report class changes for both CSV format and tax rules": "SRP",
};
function diagnose(kind: string): string {
  return "?"; // TODO
}
for (const k of Object.keys(table)) console.log(diagnose(k));
console.log(diagnose("unknown"));
```

```text expect id=classify-change
OCP
LSP
ISP
DIP
SRP
none
```

```typescript solution id=classify-change
const table: Record<string, string> = {
  "new payment type requires editing a switch in 6 files": "OCP",
  "Square subclass breaks code that resizes rectangles": "LSP",
  "read-only widget must implement save()": "ISP",
  "domain service imports the Postgres driver": "DIP",
  "report class changes for both CSV format and tax rules": "SRP",
};
function diagnose(kind: string): string {
  return table[kind] ?? "none";
}
for (const k of Object.keys(table)) console.log(diagnose(k));
console.log(diagnose("unknown"));
```

## Interview check

**Q: Name the 23 GoF patterns by family.**
> Creational (5): abstract factory, builder, factory method, prototype, singleton. Structural (7):
> adapter, bridge, composite, decorator, facade, flyweight, proxy. Behavioral (11): chain of
> responsibility, command, interpreter, iterator, mediator, memento, observer, state, strategy,
> template method, visitor.

**Q: Which GoF pattern do you use most in front-end work?**
> Observer (events, stores, subscriptions), strategy (functions passed as props or arguments), decorator
> (HOCs, wrappers) and composite (the component tree itself).

**Q: What is the interpreter pattern?**
> Represent a grammar as classes and evaluate sentences by walking the tree; in practice you see it in
> expression evaluators, template engines and query DSLs, usually paired with visitor.

**Q: What is "program to an interface, not an implementation"?**
> The GoF's first principle: declare dependencies as abstract types so any conforming implementation
> can be substituted, enabling DI, testing and OCP.

**Q: What is the GoF's second principle?**
> "Favour object composition over class inheritance."
