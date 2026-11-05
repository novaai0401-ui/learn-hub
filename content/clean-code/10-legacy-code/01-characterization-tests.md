---
title: Characterization tests
description: Pinning what code does today, including bugs, and approval testing.
minutes: 11
objectives:
  - Write characterization tests
  - Generate combination coverage
  - Decide what to do with bugs found
---

## Explain it like I'm 10

Legacy code is old code, often with no tests, that you are scared to change. A characterization test records what the code does right now, right or wrong, so you can tell when your changes alter anything.

Think of taking a photo of a messy bookshelf before you tidy it. You are not saying the arrangement is good; you just want to be able to check later that you did not lose any books.

Tiny example: a pricing function gives 12.5 for input A, and, oddly, -3 for input B. You write tests expecting exactly 12.5 and -3. Later, if you decide -3 is a bug, you fix it on purpose, not by accident.

Words to know:
- **Legacy code**: code without tests that is risky to change.
- **Characterization test**: a test that pins current behaviour, not intended behaviour.
- **Golden master**: saved output from many inputs, compared against after each change.
- **Approval test**: a tool-supported version of a golden master.
- **Harness**: the setup code that runs the old code with sample inputs.

## The problem

Feathers defines legacy code as code without tests. To change it safely you need tests; to add tests you often must change it. A **characterization test** breaks the loop: it does not say what the code **should** do. It records what the code **does**.

Recipe: call the code, assert something obviously wrong, read the failure, paste the actual value into the assertion. Repeat until the paths you are about to touch are covered.

**Approval (snapshot or golden master) testing** scales it: record output across many inputs into a file, and diff future runs. Emily Bache's Gilded Rose kata is the standard practice ground.

```typescript run
// An inherited function nobody understands
function shippingLegacy(weight: number, express: boolean, country: string) {
  let c = weight * 2;
  if (express) c = c * 2 + 5;
  if (country !== "IN" && weight > 10) c += 20;
  if (country === "IN" && express && weight <= 1) c = 0; // why? nobody knows
  return c;
}

// Combination coverage: a golden master
const golden: string[] = [];
for (const w of [1, 11]) for (const e of [false, true]) for (const c of ["IN", "US"])
  golden.push(`${w},${e},${c}=${shippingLegacy(w, e, c)}`);
console.log(golden.join("\n"));
```

That `c = 0` line might be a free-shipping promo or a bug. **Do not fix it during the refactor.** Pin it, ticket it, ask, and change it as a separate commit with a deliberate test change.

## Exercise: golden master harness

Refactor `shippingLegacy` to clean code, then prove equivalence. The output must stay `0 mismatches of 8`, with real logic in `shipping`.

```typescript exercise id=golden2
function shippingLegacy(weight: number, express: boolean, country: string) {
  let c = weight * 2;
  if (express) c = c * 2 + 5;
  if (country !== "IN" && weight > 10) c += 20;
  if (country === "IN" && express && weight <= 1) c = 0;
  return c;
}
function shipping(weight: number, express: boolean, country: string) {
  return shippingLegacy(weight, express, country); // TODO: rewrite without calling legacy
}
let bad = 0, n = 0;
for (const w of [1, 11]) for (const e of [false, true]) for (const c of ["IN", "US"]) {
  n++; if (shipping(w, e, c) !== shippingLegacy(w, e, c)) bad++;
}
console.log(`${bad} mismatches of ${n}`, shipping.toString().includes("shippingLegacy"));
```

```text expect id=golden2
0 mismatches of 8 false
```

```typescript solution id=golden2
function shippingLegacy(weight: number, express: boolean, country: string) {
  let c = weight * 2;
  if (express) c = c * 2 + 5;
  if (country !== "IN" && weight > 10) c += 20;
  if (country === "IN" && express && weight <= 1) c = 0;
  return c;
}
const HEAVY_KG = 10, LIGHT_KG = 1, HEAVY_ABROAD_FEE = 20;
function shipping(weight: number, express: boolean, country: string) {
  const domestic = country === "IN";
  if (domestic && express && weight <= LIGHT_KG) return 0; // pinned: see ticket
  const base = weight * 2;
  const speed = express ? base * 2 + 5 : base;
  return !domestic && weight > HEAVY_KG ? speed + HEAVY_ABROAD_FEE : speed;
}
let bad = 0, n = 0;
for (const w of [1, 11]) for (const e of [false, true]) for (const c of ["IN", "US"]) {
  n++; if (shipping(w, e, c) !== shippingLegacy(w, e, c)) bad++;
}
console.log(`${bad} mismatches of ${n}`, shipping.toString().includes("shippingLegacy"));
```

## Interview check

**Q: What is a characterization test?**
> A test pinning current behaviour, right or wrong, to allow safe change.

**Q: You find a bug while pinning. What now?**
> Pin it, raise it, and fix separately. Callers may rely on it.

**Q: Risk of snapshot tests?**
> People approve diffs without reading. Keep them small, and do not snapshot volatile values.

**Q: How do you handle non-determinism?**
> Inject or freeze clock and randomness, or scrub those fields.

**Q: How much coverage before refactoring?**
> Enough for the code you will touch. Use mutation checks: break the code and see the tests fail.
