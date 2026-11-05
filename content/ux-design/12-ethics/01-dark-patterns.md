---
title: Dark patterns and ethics
description: The taxonomy, India's thirteen specified patterns, EU and US law as it stands, and how a lead says no.
minutes: 20
objectives:
  - Identify common deceptive patterns and name India's 13 specified patterns
  - State the current legal position in India, the EU and the US accurately
  - Tell persuasion from manipulation with a test you can defend
  - Push back with evidence, an alternative and guardrails
---

## Explain it like I'm 10

Dark patterns are design tricks that push people into things they did not mean to do, like hidden charges or a cancel button that is hard to find. They harm users and are increasingly against the law. A design lead should spot them and refuse to build them.

It is like a shop where the exit is hidden behind the sweets, the price tag leaves out a fee, and leaving the loyalty club needs a letter by post. You might buy more, but you will not trust that shop.

Tiny example: a checkout adds a "protection plan" with a box already ticked. That is a sneak-into-basket pattern. India's consumer authority has guidelines listing thirteen such patterns, and the EU and US have rules too. A lead suggests an honest alternative: an unticked box with a clear price.

Words to know:
- Dark pattern: a design trick that misleads users.
- Confirmshaming: guilt-tripping text, like "No, I hate saving money".
- Drip pricing: revealing extra fees late.
- Roach motel: easy to get into, hard to get out of, like a subscription.
- False urgency: fake time pressure, like a fake countdown.
- CCPA guidelines: rules from India's Central Consumer Protection Authority.
- Ethics: deciding what is right and fair.

> This lesson teaches a lead to spot legal risk, and is not legal advice. Status checked in October 2026; these rules move, so confirm before quoting.

## Taxonomy

Harry Brignull coined the term in 2010 (his site is now deceptive.design, and the field increasingly says "deceptive patterns").

| Pattern | Example |
|---|---|
| Roach motel, hard to cancel | One click to join, phone call to leave |
| Confirmshaming | "No, I don't like saving money" |
| Forced continuity | Silent charge after trial |
| Sneak into basket, drip pricing | Fees at last step |
| Fake urgency or scarcity | Countdown that resets |
| Trick questions | Double negatives on consent |
| Disguised ads | Ad posing as content |
| Preselection | Opt-in ticked by default |
| Nagging | Repeated prompts |

## India: the CCPA guidelines

Do not confuse this CCPA, India's **Central Consumer Protection Authority**, with California's Consumer Privacy Act.

It issued the **Guidelines for Prevention and Regulation of Dark Patterns, 2023** on 30 November 2023 under section 18 of the Consumer
Protection Act, 2019. They apply to platforms systematically offering goods or services in India, advertisers and sellers. Annexure 1
specifies 13 patterns, and the Authority can add more.

| # | Specified pattern | Plain meaning |
|---|---|---|
| 1 | False urgency | Invented scarcity or deadline |
| 2 | Basket sneaking | Adding items or charges without consent |
| 3 | Confirm shaming | Guilt in the decline option |
| 4 | Forced action | Must buy, sign up or share data to get what was sought |
| 5 | Subscription trap | Cancelling is hard, hidden or convoluted |
| 6 | Interface interference | Design that highlights one choice and hides another |
| 7 | Bait and switch | Advertise one thing, deliver another |
| 8 | Drip pricing | Price revealed in stages |
| 9 | Disguised advertisement | Ads dressed as content |
| 10 | Nagging | Repeated requests after a refusal |
| 11 | Trick question | Confusing wording steering a choice |
| 12 | SaaS billing | Recurring charges exploited, such as a trial converting silently |
| 13 | Rogue malwares | Scareware or ransomware-style deception |

The three added after the draft were trick question, SaaS billing and rogue malwares. The Annexure says its illustrations are guidance,
while Guideline 5 treats listed conduct as a dark pattern; lawyers have flagged that tension. On **5 June 2025** the Authority advised
e-commerce platforms to self-audit within three months, and in November 2025 the government reported 26 platforms had declared compliance.
Enforcement of that advisory is debated, yet sector regulators are now following (reported: IRDAI for insurers in 2026, and RBI for regulated
financial products from January 2027). Say "India names these, and a lead should run an audit" rather than quoting penalties from memory.

## EU

**DSA Article 25(1)** says online platform providers shall not design interfaces in a way that "deceives or manipulates" recipients or otherwise
materially impairs free and informed decisions. The nuance interviewers rarely expect: **Article 25(2)** excludes practices already covered by
the Unfair Commercial Practices Directive or the GDPR, so those regimes usually apply first, and Article 25 binds platforms, not every trader.
Under GDPR, consent must be freely given and unambiguous, and the CJEU's *Planet49* (2019) held a pre-ticked box is not valid consent. The
proposed **Digital Fairness Act** targets dark patterns and subscriptions; at this check it was expected in late 2026 and was not yet published.

## US

Get this timeline right, because many articles are stale.

| Date | Event |
|---|---|
| 2010 | ROSCA requires clear disclosure, express informed consent, and simple cancellation for online negative options |
| Oct 2024 | FTC finalises the amended Negative Option Rule, called "click to cancel" |
| 8 Jul 2025 | Eighth Circuit vacates it on **procedure**: the FTC skipped a required preliminary regulatory analysis. Merits were not decided |
| Sep 2025 | Amazon pays $2.5 billion ($1B penalty, $1.5B redress) on Prime claims under the FTC Act and ROSCA |
| 12 Feb 2026 | FTC formally reverts the rule text to its earlier form |
| Mar 2026 | FTC seeks comment by advance notice of proposed rulemaking; comments closed 13 April. No later rule was found at this check |

So: **there is no federal click-to-cancel rule in force, and hard cancellation is still a serious federal risk**, because ROSCA and FTC Act
section 5 remain, as do state auto-renewal laws. California's CPRA also says agreement obtained through dark patterns is not consent.

## The test

Would a user, knowing what you did and why, feel fine? Persuasion aligns with their goal; manipulation works against it. Four sharper questions:

1. **Symmetry**: is leaving as easy as joining, and declining as easy as accepting?
2. **Truth**: is every urgency, price and scarcity claim true?
3. **Consent**: did they actively choose this?
4. **Sunlight**: would you defend this screen in a press article or to a regulator?

```js run
const consent = { reject: { clicks: 3 }, accept: { clicks: 1 } };
console.log(consent.reject.clicks > consent.accept.clicks ? "asymmetric: dark pattern" : "balanced");
```

Short-term conversion often hides longer-term churn, refunds and chargebacks, and A/B tests reward deception unless guardrails exist. Add the
guardrails to the test plan first; that is more persuasive than a moral argument raised late.

## Saying no as a lead

1. Ask what the goal is: a retention number usually.
2. Name the specific risk, with the pattern's name.
3. Offer an honest alternative: pause, downgrade, a real offer inside an easy flow, or better reminders.
4. Propose measuring it with guardrails over a full billing cycle.
5. Escalate through legal or product leadership if it stays. Record the decision.

Ethics also covers inclusion, attention (infinite scroll, streaks), algorithmic bias, privacy by default, and AI interfaces that overstate confidence; see the next lesson.

## Exercises

```js exercise id=dark
// Flag a checkout: preticked add-on, hidden fee, or fake timer each add one flag.
function flags(c) {
  return [];
}
console.log(flags({ preticked: true, fees: 40, shownFees: 0, timerResets: true }).join(", "));
```

```text expect id=dark
preselection, drip-pricing, fake-urgency
```

```js solution id=dark
function flags(c) {
  const out = [];
  if (c.preticked) out.push("preselection");
  if (c.fees > c.shownFees) out.push("drip-pricing");
  if (c.timerResets) out.push("fake-urgency");
  return out;
}
console.log(flags({ preticked: true, fees: 40, shownFees: 0, timerResets: true }).join(", "));
```

```js exercise id=ccpa
// Map audit findings to CCPA names, in the order of the rules below.
// addedItem: basket-sneaking; shameCopy: confirm-shaming; repeatAsks > 1 after refusal: nagging;
// cancelSteps > joinSteps: subscription-trap; silentTrialCharge: saas-billing.
function audit(f) {
  return [];
}
console.log(audit({ addedItem: true, repeatAsks: 3, cancelSteps: 6, joinSteps: 2 }).join(", "));
console.log(audit({ shameCopy: true, silentTrialCharge: true, repeatAsks: 1, cancelSteps: 2, joinSteps: 2 }).join(", "));
```

```text expect id=ccpa
basket-sneaking, nagging, subscription-trap
confirm-shaming, saas-billing
```

```js solution id=ccpa
function audit(f) {
  const out = [];
  if (f.addedItem) out.push("basket-sneaking");
  if (f.shameCopy) out.push("confirm-shaming");
  if (f.repeatAsks > 1) out.push("nagging");
  if (f.cancelSteps > f.joinSteps) out.push("subscription-trap");
  if (f.silentTrialCharge) out.push("saas-billing");
  return out;
}
console.log(audit({ addedItem: true, repeatAsks: 3, cancelSteps: 6, joinSteps: 2 }).join(", "));
console.log(audit({ shameCopy: true, silentTrialCharge: true, repeatAsks: 1, cancelSteps: 2, joinSteps: 2 }).join(", "));
```

## Interview check

**Q: PM asks you to make cancel harder. What do you do?**

> Ask what retention goal sits behind it. Name it as a subscription trap, a specified pattern in India and a ROSCA risk in the US; Amazon's $2.5 billion settlement is the example. Offer pause, downgrade or an honest save offer inside an easy flow, and measure it over a billing cycle with chargebacks and complaints as guardrails. Escalate if it persists.

**Q: Is click-to-cancel law in the US?**

> The FTC's 2024 rule is not: the Eighth Circuit vacated it on procedural grounds in July 2025, and the FTC restored the old text in February 2026, then opened a new notice in March 2026. ROSCA, FTC Act section 5 and state auto-renewal laws still apply, so hard cancellation stays risky.

**Q: What do India's guidelines cover?**

> The CCPA's 2023 guidelines specify 13 patterns, including false urgency, drip pricing, basket sneaking, subscription trap and SaaS billing, for platforms, advertisers and sellers. In June 2025 it told e-commerce platforms to self-audit.

**Q: Does the DSA ban all dark patterns?**

> No. Article 25 binds online platforms, and Article 25(2) excludes practices already covered by the UCPD or GDPR. Those regimes reach many cases instead, so the combined effect is broad, while the article alone is narrower than people claim.

**Q: Why do A/B tests reinforce dark patterns, and is any urgency allowed?**

> Optimising one conversion metric rewards deception unless refunds, complaints and churn act as guardrails. Truthful urgency is fine: a real deadline or real stock shown honestly. The offence is the invented one.
