---
title: DRY, KISS and YAGNI
description: DRY is about duplicated knowledge, not duplicated text; KISS and YAGNI are the brakes that stop abstraction running ahead of need.
minutes: 12
objectives:
  - Define DRY as in The Pragmatic Programmer
  - Tell coincidental duplication from duplicated knowledge
  - Apply the rule of three and recognise "the wrong abstraction"
---

## Explain it like I'm 10

Three short sayings. DRY: keep each piece of knowledge in one place. KISS: keep it simple. YAGNI: do not build things before you need them.

**Picture it:** if the school's phone number is written on 30 posters and it changes, you must find all 30. Keeping it on one notice that posters point to is DRY. But do not glue two unrelated posters together just because they look similar; if they need to change for different reasons, they are different knowledge.

**Tiny example:** a tax rate of 20 percent typed in five files is real duplication: one fact, five copies. Two functions that happen to look alike but serve different teams are not, and merging them can create the "wrong abstraction", which is worse than duplication.

**Words to know:**
- **DRY**: Don't Repeat Yourself, about knowledge, not identical text.
- **KISS**: Keep It Simple, Stupid; prefer the plainest working design.
- **YAGNI**: You Aren't Gonna Need It; skip speculative features.
- **Single source of truth**: one authoritative place for a fact.
- **Wrong abstraction**: a shared piece forced onto cases that differ, which grows tangled flags.

## DRY: one source of truth for each piece of knowledge

Hunt and Thomas (The Pragmatic Programmer, 1999): "Every piece of knowledge must have a single,
unambiguous, authoritative representation within a system." It is about **knowledge**: a business
rule, a schema, a constant. Two lines that look alike but encode different rules are *not* DRY
violations.

```typescript run
// Real duplication of knowledge: the password rule lives in two places and will drift.
const signupValid = (p: string) => p.length >= 12 && /\d/.test(p);
const resetValid = (p: string) => p.length >= 12 && /\d/.test(p);

// Coincidental similarity: today both are 30, but they change for different reasons.
const SESSION_TIMEOUT_MIN = 30;   // security team owns this
const CART_EXPIRY_MIN = 30;       // product team owns this

// Fix the first one only:
const PASSWORD_RULE = { min: 12, needsDigit: true };
const isValidPassword = (p: string) => p.length >= PASSWORD_RULE.min && (!PASSWORD_RULE.needsDigit || /\d/.test(p));
console.log(isValidPassword("short1"), isValidPassword("longenough123"));
console.log(SESSION_TIMEOUT_MIN === CART_EXPIRY_MIN, "but do NOT merge them");
```

DRY applies beyond code: generate TypeScript types from the OpenAPI or GraphQL schema rather than
hand-writing them; derive the validation schema and type from one source (`z.infer<typeof schema>`).

## The wrong abstraction

Sandi Metz: "duplication is far cheaper than the wrong abstraction". The failure mode: two similar
blocks are merged into a helper; new callers need slight differences; flags and parameters are added
until the helper is a maze of conditionals.

```typescript run
// The helper after a year of "DRY" changes
function formatPrice(n: number, opts: { currency?: boolean; compact?: boolean; forInvoice?: boolean; legacyRounding?: boolean } = {}) {
  let v = opts.legacyRounding ? Math.floor(n) : Math.round(n * 100) / 100;
  let s = opts.compact && v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(opts.forInvoice ? 2 : 0);
  return opts.currency ? `$${s}` : s;
}
console.log(formatPrice(1234.567, { currency: true, compact: true }), formatPrice(9.99, { legacyRounding: true }));
// Metz's advice: inline the helper back into callers, then re-extract what is truly shared.
```

**Rule of three** (Don Roberts, via Fowler): tolerate the first duplication, notice the second, refactor
on the third. By then you know what actually varies.

## KISS and YAGNI

- **KISS** (keep it simple): the simplest design that meets today's requirements. Simple is not easy;
  it means few concepts, little indirection, obvious control flow.
- **YAGNI** (You Aren't Gonna Need It, from Extreme Programming): do not build capability for a
  speculated future. Fowler lists its costs: cost of build, cost of delay, cost of carry (complexity
  everyone pays to read around) and cost of repair when the guess was wrong.

YAGNI is not an excuse to skip **design for changeability** (tests, clear seams, small modules): those
make the future feature cheap whenever it really arrives.

## Exercise: remove the knowledge duplication

Tax rate appears in three functions. Introduce a single `TAX` constant and a `withTax(amount)`
helper (rounded to 2 decimals) and use it everywhere. Change `TAX` to 0.2 at the end and show that
all three outputs follow.

```typescript exercise id=dry-tax
let TAX = 0.18; // TODO: make this the only place the rate lives

const lineTotal = (price: number, qty: number) => Math.round(price * qty * 1.18 * 100) / 100;
const shippingTotal = (fee: number) => Math.round(fee * 1.18 * 100) / 100;
const invoiceTotal = (net: number) => Math.round(net * 1.18 * 100) / 100;

console.log(lineTotal(10, 2), shippingTotal(5), invoiceTotal(100));
TAX = 0.2;
console.log(lineTotal(10, 2), shippingTotal(5), invoiceTotal(100));
```

```text expect id=dry-tax
23.6 5.9 118
24 6 120
```

```typescript solution id=dry-tax
let TAX = 0.18;
const withTax = (amount: number) => Math.round(amount * (1 + TAX) * 100) / 100;

const lineTotal = (price: number, qty: number) => withTax(price * qty);
const shippingTotal = (fee: number) => withTax(fee);
const invoiceTotal = (net: number) => withTax(net);

console.log(lineTotal(10, 2), shippingTotal(5), invoiceTotal(100));
TAX = 0.2;
console.log(lineTotal(10, 2), shippingTotal(5), invoiceTotal(100));
```

## Interview check

**Q: Is any copy-pasted code a DRY violation?**
> No. DRY concerns duplicated knowledge. Code that looks the same but represents rules owned by
> different stakeholders should stay separate, or a change for one will break the other.

**Q: What is "the wrong abstraction" and how do you get out of it?**
> A shared helper that accumulated flags and conditionals to serve diverging callers. Inline it back
> into the callers, delete unused paths, then extract only what is genuinely common.

**Q: What is the rule of three?**
> Refactor duplication on the third occurrence; with three examples you can see what actually
> varies, so the abstraction is less likely to be wrong.

**Q: How do you argue YAGNI with a product manager who wants "flexibility"?**
> Name the costs: build time now, delay of features that matter, the carrying cost of complexity, and
> the risk the guess is wrong. Offer to keep the design easy to extend (seams, tests) instead.

**Q: Where does DRY show up at senior level beyond functions?**
> Single sources of truth for schemas and contracts: types generated from OpenAPI/GraphQL, a design
> token file feeding CSS and native apps, one validation schema shared by client and server.
