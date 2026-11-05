---
title: Eligibility, fees, retakes and renewal
description: The four education and experience paths, 35 training hours, what the fees are believed to be, and the PDU rules.
minutes: 12
objectives:
  - Pick the right eligibility path
  - Count non-overlapping months correctly
  - Validate a PDU plan
---

## Explain it like I'm 10

Before you can sit the PMP you must show enough experience leading projects and 35 hours of project management training. After passing, you keep the certificate by earning learning credits every three years. Fees and retake rules matter for planning too.

Think of a driving licence. You need practice hours with an instructor before the test, and then you renew it now and then to show you are still up to date.

Tiny example: with a bachelor's degree you need 36 months leading projects. If one project ran January to March and another February to May, that counts as 5 months, not 7, because overlapping months count once.

Words to know:
- **Eligibility**: the requirements to be allowed to take the exam.
- **Contact hours**: the 35 hours of project management training required.
- **CAPM**: a junior PMI certificate that can replace the 35 training hours.
- **Audit**: PMI checking that your application is true.
- **PDU**: Professional Development Unit, a credit for learning; 60 are needed every 3 years.
- **Renewal cycle**: the 3-year period for earning PDUs.

## Eligibility (PMI outline, July 2026)

All experience must be **leading projects, non-overlapping, within the last 10 years**.

| Education | Months leading projects |
|---|---|
| Secondary school (EQF 4 / ISCED 3-4) | 60 |
| Associate-level or short-cycle tertiary (EQF 5 / ISCED 5) | 48 (a tier many older guides omit) |
| Bachelor's or higher, or formally mapped equivalent (EQF 6 / ISCED 6) | 36 |
| Degree from a GAC-accredited programme | 24 |

Plus **35 hours of project management training** aligned to the outline. Books and practice exams alone do not count. An active CAPM waives the 35 hours. The application can be audited.

**Overlaps count once.** PMI's own example: one project January to March and another February to May give 5 months, not 7. Months are counted on the calendar, not per project.

```js run
// Merge overlapping month ranges, month numbers inclusive.
const merged = r => r.slice().sort((a, b) => a[0] - b[0]).reduce((m, [s, e]) => {
  const l = m[m.length - 1];
  if (l && s <= l[1] + 1) l[1] = Math.max(l[1], e); else m.push([s, e]);
  return m;
}, []);
const m = merged([[1, 3], [2, 5]]);
console.log(m.reduce((t, [s, e]) => t + e - s + 1, 0) + " months");
```

## Fees: treat as approximate

PMI's outline gives no fees, and PMI's fee pages could not be read automatically (HTTP 403 on 2026-10-31). **Every figure below is unconfirmed**, taken from secondary sources.

| Fee | Figure reported | Confidence |
|---|---|---|
| Non-member exam | US$675 since 6 Aug 2026, previously $555 | Unconfirmed; recent sources mostly agree, some September 2026 pages still show $555 |
| Member exam | US$445 since 6 Aug 2026, previously $405 | Unconfirmed; one source says $425, some still say $405 |
| Retake | $275 member, $375 non-member | Unconfirmed; secondary sources agree |
| Renewal | $60 member, $150 non-member | Unconfirmed for 2026; older sources |

Confirm on pmi.org before you budget, since prices also vary by country.

## Retakes

Up to **three attempts in the 1-year eligibility period**. After three failures, wait a year from the last attempt before reapplying. If the year lapses with attempts left, you reapply with no waiting period.

## Renewal

**60 PDUs every 3 years** plus the fee. From the April 2026 CCR Handbook: at least 35 Education PDUs including at least 8 each in Ways of Working, Power Skills and Business Acumen; at most 25 Giving Back PDUs, of which at most 8 can be for working as a practitioner. One hour earns one PDU, reported in 0.25 steps.

## Exercise: validate a PDU plan

```js exercise id=pdu
const plan = { ways: 12, power: 8, business: 7, otherEdu: 10, giveBack: 23, practitioner: 10 };
function check(p) {
  // TODO return a list of problems, in this order:
  // "business under 8" (same for ways, power), "education under 35",
  // "giving back over 25", "practitioner over 8", "total under 60"
  // giveBack includes practitioner.
  return [];
}
console.log(check(plan).join("; ") || "valid");
```
```text expect id=pdu
business under 8; practitioner over 8
```
```js solution id=pdu
const plan = { ways: 12, power: 8, business: 7, otherEdu: 10, giveBack: 23, practitioner: 10 };
function check(p) {
  const out = [];
  for (const k of ["ways", "power", "business"]) if (p[k] < 8) out.push(`${k} under 8`);
  const edu = p.ways + p.power + p.business + p.otherEdu;
  if (edu < 35) out.push("education under 35");
  if (p.giveBack > 25) out.push("giving back over 25");
  if (p.practitioner > 8) out.push("practitioner over 8");
  if (edu + Math.min(p.giveBack, 25) < 60) out.push("total under 60");
  return out;
}
console.log(check(plan).join("; ") || "valid");
```

## Interview check

**Q: Two projects overlap for three months. How is it counted?**
> Calendar months once. Experience is tenure, not a sum per project.

**Q: Does running a home renovation count?**
> No. PMI excludes personal events, home improvement and school projects. It need not be paid, but must be a professional setting.

**Q: Can 60 PDUs all come from volunteering?**
> No. Giving Back caps at 25, and 35 Education is the floor.

**Q: What happens after three failed attempts?**
> A one-year wait from the last attempt before reapplying.

**Q: Why was the fee table hedged?**
> Secondary sources disagree and PMI's fee page could not be read here, so every figure stays unconfirmed. An honest number with its confidence beats a confident wrong one.
