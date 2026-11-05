---
title: State transition testing
description: Modelling behaviour as states and events, covering valid and invalid transitions.
minutes: 10
objectives:
  - Draw a state model as a table
  - Test invalid transitions
  - Use coverage levels for transitions
---

## Explain it like I'm 10

Some programs behave differently depending on what happened before. State transition testing draws the program as states, like boxes, and events that move it between them, like arrows. Then you test each allowed move, and check that forbidden moves are refused.

It is like a traffic light. It goes green, then amber, then red, then green again. It must never jump from green straight to red without amber. You test each proper change, and you test that a wrong one is blocked.

Tiny example: an order can be new, paid, shipped or cancelled. "Pay" moves new to paid. "Ship" moves paid to shipped. "Ship" from new must be rejected. Covering every arrow once gives transition coverage.

Words to know:
- State: a situation the system can be in.
- Event: something that happens and may change the state.
- Transition: a move from one state to another.
- Invalid transition: a move that must not be allowed.
- State machine: a model of states and transitions.
- Transition coverage: the share of arrows your tests have exercised.
- Model-based testing: generating tests from such a model.

## Behaviour that depends on history

The same event gives different results depending on the past: a second "pay" on an order must not charge twice. Inputs alone do not determine output, so model the **states**, **events** and **transitions**.

| State | pay | ship | cancel |
|---|---|---|---|
| new | paid | invalid | cancelled |
| paid | invalid | shipped | cancelled |
| shipped | invalid | invalid | invalid |
| cancelled | invalid | invalid | invalid |

Coverage levels: every state; every valid transition (0-switch); every pair of consecutive transitions (1-switch); and every invalid cell. The invalid cells are where security and money bugs hide.

```typescript run
type S = "new" | "paid" | "shipped" | "cancelled";
const T: Record<S, Record<string, S | undefined>> = {
  new: { pay: "paid", cancel: "cancelled" },
  paid: { ship: "shipped", cancel: "cancelled" },
  shipped: {}, cancelled: {},
};
const events = ["pay", "ship", "cancel"];
let valid = 0, invalid = 0;
for (const s of Object.keys(T) as S[]) for (const e of events) (T[s][e] ? valid++ : invalid++);
console.log(`valid=${valid} invalid=${invalid} cells=${valid + invalid}`);
```

Four valid transitions, eight invalid cells: most of the table is negative testing that teams routinely skip.

## Model-based testing

Generate walks through the model, then compare the real system to it. This is stateful property testing, covered next lesson (fast-check `commands`, Hypothesis `RuleBasedStateMachine`). XState v5 exposes path generation at `xstate/graph` (`getShortestPaths`, `getSimplePaths`); the older `@xstate/test` package was folded into the graph package.

## Exercise: transition coverage

Given a test path, print which valid transitions it never exercised.

```typescript exercise id=trans
const T: Record<string, Record<string, string>> = {
  new: { pay: "paid", cancel: "cancelled" },
  paid: { ship: "shipped", cancel: "cancelled" },
};
function missed(paths: string[][]): string[] {
  return []; // TODO: walk from "new", record "state.event", return unvisited in table order
}
console.log(missed([["pay", "ship"], ["cancel"]]).join(","));
```

```text expect id=trans
paid.cancel
```

```typescript solution id=trans
const T: Record<string, Record<string, string>> = {
  new: { pay: "paid", cancel: "cancelled" },
  paid: { ship: "shipped", cancel: "cancelled" },
};
function missed(paths: string[][]): string[] {
  const seen = new Set<string>();
  for (const p of paths) {
    let s = "new";
    for (const e of p) { seen.add(`${s}.${e}`); s = T[s][e]; }
  }
  const all = Object.keys(T).flatMap((s) => Object.keys(T[s]).map((e) => `${s}.${e}`));
  return all.filter((x) => !seen.has(x));
}
console.log(missed([["pay", "ship"], ["cancel"]]).join(","));
```

## Interview check

**Q: When do you use state transition testing?**
> When behaviour depends on history: orders, workflows, auth sessions, connections.

**Q: What is 0-switch versus 1-switch coverage?**
> 0-switch covers each transition; 1-switch covers each sequence of two.

**Q: How do you test invalid transitions?**
> Fire each event in each state where it is not allowed and assert rejection with state unchanged.

**Q: How does this find a double-charge bug?**
> The `paid + pay` cell is an explicit test case, with idempotency asserted.

**Q: What if the state space explodes?**
> Model only the risky parts, use guards, or generate random walks with property testing.
