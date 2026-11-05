---
title: Ethics and professional conduct
description: PMI's four values applied, and how to answer ethics scenarios.
minutes: 9
objectives:
  - Name the four values
  - Apply to scenarios
  - Handle gifts and conflicts of interest
---

## Explain it like I'm 10

Ethics means doing what is right. PMI's Code of Ethics has four values: responsibility, respect, fairness and honesty. Some parts are must-do standards, others are ideals to aim for.

Think of playing a board game. Following the rules, being kind, not cheating, and telling the truth keep the game fun for everyone.

Tiny example: a supplier offers you a holiday trip while bidding for a contract. That is a conflict of interest. Fairness means declining and reporting it.

Words to know:
- **Code of Ethics and Professional Conduct**: PMI's rules for members.
- **Responsibility**: owning decisions and their results.
- **Respect**: treating people and resources well.
- **Fairness**: making impartial decisions.
- **Honesty**: telling the truth.
- **Mandatory versus aspirational**: required behaviour versus ideals to strive for.

## Four values

PMI's Code of Ethics rests on **responsibility, respect, fairness, honesty**. In practice: own mistakes, protect confidential data, disclose conflicts of interest, report violations through proper channels, follow laws even abroad, truthfully report status, and do not misstate your experience.

Pattern: a bribe, a falsified report or a hidden defect is never the answer. Refuse, follow policy, and report. Local custom does not override law. Gifts: follow company policy, and do not take anything that compromises judgement.

```js run
const vals = ["responsibility", "respect", "fairness", "honesty"];
console.log(vals.length);
```

## Exercise: value tagging

```js exercise id=eth
const tag = { "report true status": "?", "disclose vendor shares": "?", "own your mistake": "?", "listen to dissent": "?" };
// TODO replace each ? with a value: honesty, fairness, responsibility, respect
for (const k in tag) console.log(tag[k]);
```
```text expect id=eth
honesty
fairness
responsibility
respect
```
```js solution id=eth
const tag = { "report true status": "honesty", "disclose vendor shares": "fairness", "own your mistake": "responsibility", "listen to dissent": "respect" };
for (const k in tag) console.log(tag[k]);
```

## Going deeper: the code's mandatory and aspirational parts

PMI's Code of Ethics and Professional Conduct separates aspirational standards from mandatory ones. Mandatory examples: comply with law, disclose conflicts, do not take bribes, report unethical conduct with facts, and do not retaliate. Respect covers others' IP and culture. Honesty covers truthful reporting, and no deceit by half-truth. Fairness means transparent decisions, and acting without favouritism.

Sequence for scenarios: confirm facts; check law and policy; raise it with the person where safe; escalate through the channel; document. Retaliation against someone who reports in good faith is itself a violation.

## Interview check

**Q: Sponsor asks you to report green when amber?**
> Refuse to misreport, explain the facts, and propose how to frame the recovery.

**Q: Vendor offers a holiday?**
> Decline, and report per policy.

**Q: Your relative bids?**
> Disclose and recuse.

**Q: You find a colleague faked PMP experience?**
> Report it to PMI, with facts.

**Q: Foreign custom of facilitation payments?**
> Comply with law and company policy, and refuse.
