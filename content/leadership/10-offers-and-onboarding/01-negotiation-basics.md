---
title: Negotiation basics
description: Handling the compensation question, anchoring and BATNA, negotiating total compensation, and staying professional throughout.
minutes: 13
objectives:
  - Handle the "expected salary" question without anchoring yourself low
  - Explain BATNA and use competing offers honestly
  - Negotiate across base, equity, bonus, sign-on, level and title
---

## Explain it like I'm 10

When you get a job offer, the first number is usually not the final one. Negotiating politely and with facts is normal and expected.

**Picture it:** swapping cards at school. If you know another friend would give you two cards for yours, you can calmly ask for two here too. That other friend's offer is your backup plan. Whoever says a number first often sets the starting point for the whole swap.

**Tiny example:** offer: 100 base plus 20 bonus. You have another offer worth 130 in total. You say, "I am excited about this role. With my other offer at 130 total, could you get to 130?" They come back at 125 plus a signing bonus.

**Words to know:**
- **Total compensation**: base salary plus bonus, equity and benefits.
- **Anchor**: the first number named, which shapes later numbers.
- **BATNA**: Best Alternative To a Negotiated Agreement, your backup if this fails.
- **Counter offer**: your reply asking for different terms.
- **Signing bonus**: a one-time payment for joining.
- **Equity**: shares or share options in the company.

> This lesson covers general negotiation practice, not financial or legal advice. Compensation norms and pay-transparency laws vary by country and state.

## Before the offer

- **Research the band** for the level and location (levels.fyi, company pay-transparency postings, peers). Many US states (for example California, Colorado, New York, Washington) require salary ranges in job postings, so check the listing first.
- **Level matters more than salary.** A level higher usually means a higher band now and a faster trajectory. Negotiate level with evidence from the loop ("the design round was scoped at staff level") before negotiating numbers.
- **"What are your salary expectations?"** Early in the process, deflect politely: "I'd like to learn more about the role and level first; I'm sure we can find something fair if it's a match. What's the range for this role?" Patrick McKenzie's widely cited essay on salary negotiation makes the case for letting the employer name a number first. Where you must give one, give a researched range whose bottom is a number you would be happy with.

## Key concepts

- **Anchoring:** the first number stated pulls the outcome toward it. That is why you prefer they anchor first, or anchor high with justification.
- **BATNA** (Best Alternative To a Negotiated Agreement, from Fisher and Ury's *Getting to Yes*, 1981): your walk-away alternative (current job, another offer). A strong BATNA is the source of negotiating power. Never bluff about one.
- **Total compensation:** base, annual bonus, equity (RSUs or options, vesting schedule, refreshers), sign-on bonus, relocation, plus level, title, start date, remote policy and learning budget. If base is capped by the band, sign-on and equity often have more room.

## The conversation

1. Express enthusiasm. "I'm excited about the role and team."
2. Ask for time to review the full offer in writing.
3. Counter with a specific, justified ask: "Based on the scope we discussed and a competing offer at X total, I'd be ready to sign at Y."
4. Negotiate one package, not item by item, and let them come back.
5. Once you have agreed, accept and stop negotiating. Reneging burns trust.

Stay professional and collaborative. The recruiter is usually trying to close you and needs justification to take to the compensation team; give them that justification.

```js run
// Compare offers on annualised total comp over 4 years (simplified: ignores tax, equity price changes, refreshers)
function annualised(o) {
  const equityPerYear = o.equityTotal / o.vestYears;
  const signOnPerYear = o.signOn / 4;
  return Math.round(o.base + o.base * o.bonusPct + equityPerYear + signOnPerYear);
}
const offers = [
  { name: "A", base: 190000, bonusPct: 0.1, equityTotal: 200000, vestYears: 4, signOn: 20000 },
  { name: "B", base: 205000, bonusPct: 0.0, equityTotal: 80000, vestYears: 4, signOn: 0 },
];
for (const o of offers) console.log(`${o.name}: ${annualised(o)} per year`);
```

The lower-base offer is worth more per year. Always compare total compensation, and ask about vesting schedule and refresh grants, which this simplification ignores.

## Exercise: counter offer

Write `counter(offer, target)` where both are annual totals. Return:

- `"accept"` if `offer >= target`
- `"counter at <ask>"` if offer is within 15% below target (`offer >= target * 0.85`), with `ask = target` rounded to the nearest 1000
- `"counter at <ask>, consider walking"` otherwise, same `ask`

```js exercise id=counter-offer
function counter(offer, target) {
  // TODO
  return "";
}
console.log(counter(260000, 250000));
console.log(counter(230000, 255400));
console.log(counter(180000, 250000));
```

```text expect id=counter-offer
accept
counter at 255000
counter at 250000, consider walking
```

```js solution id=counter-offer
function counter(offer, target) {
  if (offer >= target) return "accept";
  const ask = Math.round(target / 1000) * 1000;
  return offer >= target * 0.85 ? `counter at ${ask}` : `counter at ${ask}, consider walking`;
}
console.log(counter(260000, 250000));
console.log(counter(230000, 255400));
console.log(counter(180000, 250000));
```

## Interview check

**Q: What do you say when asked for salary expectations in the first call?**
> Defer politely and ask for the range for the role and level. If pressed, give a researched range for total compensation whose lower end you would genuinely accept.

**Q: What is a BATNA?**
> Best Alternative To a Negotiated Agreement: what you will do if this negotiation fails, such as staying in your current role or taking another offer. It determines your leverage and your walk-away point.

**Q: Why negotiate level before salary?**
> Level sets the band, future raises and promotion timeline. A higher level is usually worth more over several years than a few percent of base.

**Q: The base is at the top of the band. What else can you negotiate?**
> Sign-on bonus, equity, start date, title, remote flexibility, relocation, learning budget, or an early compensation review tied to agreed goals.

**Q: Is it acceptable to mention a competing offer?**
> Yes, if it is real. Share it factually and say you prefer this company. Never invent one; recruiters may ask for written proof.
