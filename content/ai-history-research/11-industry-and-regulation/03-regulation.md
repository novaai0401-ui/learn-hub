---
title: "Regulation: the EU AI Act and other regimes (as of November 2026)"
description: The EU AI Act's risk tiers and dated obligations after the 2026 Digital Omnibus, US federal and state rules, China, the UK and others, with a deadline calculator.
minutes: 16
objectives:
  - Name the EU AI Act's risk tiers and the dates each applies
  - Summarise the US, China and UK approaches
  - Work out which obligations apply on a given date
---

## Explain it like I'm 10

Governments are writing rules for AI, like rules for cars: seatbelts, speed limits, driving tests. The European Union's
**AI Act** sorts AI uses by how risky they are, like sorting toys by age. Some uses are **banned** (for example, scoring
people's social behaviour to punish them). **High-risk** uses (AI that helps decide who gets a job or a loan) must be
tested and documented carefully. Chatbots must tell you that you are talking to a machine. Ordinary uses, like spam
filters, have almost no rules.

The rules switch on at different dates, step by step, a bit like a game that unlocks new levels over several years.

**Example:** a company selling AI to screen job applicants in Europe has until December 2027 to meet the high-risk rules.

This lesson is not legal advice; it summarises public sources so you can discuss the landscape.

Now the full adult version, **as of 5 November 2026**.

## EU AI Act (Regulation (EU) 2024/1689)

Entered into force 1 August 2024. It is risk-based:

| Tier | Examples | Duty |
|---|---|---|
| Prohibited (Art. 5) | Social scoring, manipulative techniques, untargeted scraping of facial images, emotion recognition at work and school (with exceptions), most real-time remote biometric ID by police in public | Banned |
| High-risk (Annex III and Annex I) | Hiring, credit scoring, education, critical infrastructure, medical devices and other regulated products | Risk management, data governance, documentation, human oversight, accuracy and robustness, conformity assessment, registration |
| Transparency (Art. 50) | Chatbots, deepfakes, AI-generated content | Disclose AI interaction; mark synthetic content |
| General-purpose AI models | Foundation models | Technical documentation, copyright policy, training-data summary; extra duties for models with systemic risk (presumed above 10^25 training FLOPs) |
| Minimal | Spam filters, games | None beyond voluntary codes |

Fines reach up to 35 million euros or 7% of global annual turnover for prohibited practices.

### The timeline, after the Digital Omnibus

The Commission proposed the "Digital Omnibus" on 19 November 2025 to delay high-risk obligations. Parliament and Council
reached a provisional agreement in spring 2026, the Council gave final approval on 29 June 2026, and the amendment was
published in the Official Journal on 24 July 2026 as **Regulation (EU) 2026/1744**, entering into force on 27 July 2026
(Mondaq, National Law Review and secureprivacy.ai summaries, July to August 2026; the regulation number and dates are from
these secondary sources, which agree with each other; **not checked against EUR-Lex by this track**). Because it entered
into force before 2 August 2026, the old 2 August 2026 high-risk date never bit. The resulting dates:

| Date | What applies |
|---|---|
| 2 Feb 2025 | Prohibitions and AI-literacy duty |
| 2 Aug 2025 | GPAI model obligations; governance (AI Office, national authorities); penalties regime. The voluntary GPAI Code of Practice was published July 2025 |
| 2 Aug 2026 | Transparency duties (Art. 50) and the AI Office's enforcement powers over GPAI providers (not delayed) |
| 2 Aug 2027 | GPAI models placed on the market before 2 Aug 2025 must comply |
| 2 Dec 2027 | High-risk systems in Annex III (moved from 2 Aug 2026 by the Omnibus) |
| 2 Aug 2028 | High-risk systems embedded in Annex I regulated products (moved from 2 Aug 2027) |

**Check before relying on this**: sources agreed on the new dates but differed on exact approval dates. Primary source:
EUR-Lex and the Commission's AI Act pages.

```python run
from datetime import date
milestones = [
    (date(2025, 2, 2), "prohibitions + AI literacy"),
    (date(2025, 8, 2), "GPAI model obligations, governance, penalties"),
    (date(2026, 8, 2), "transparency (Art. 50), AI Office GPAI enforcement"),
    (date(2027, 8, 2), "legacy GPAI models must comply"),
    (date(2027, 12, 2), "high-risk Annex III"),
    (date(2028, 8, 2), "high-risk Annex I (products)"),
]
today = date(2026, 11, 5)
for d, what in milestones:
    status = "in force" if d <= today else f"in {(d - today).days} days"
    print(f"{d}  {status:14} {what}")
```

## Other jurisdictions

| Where | State of play (as of November 2026) |
|---|---|
| US federal | No comprehensive AI statute. Executive Order 14110 (Oct 2023) was revoked in January 2025; the July 2025 AI Action Plan favours deregulation; a December 2025 executive order set up a DOJ task force to challenge state AI laws seen as inconsistent with federal policy. Congress has not enacted preemption (law-firm summaries, mid 2026) |
| California | SB 53, the Transparency in Frontier AI Act, signed September 2025, in force 1 January 2026: large frontier developers must publish safety frameworks and report critical incidents, with whistleblower protections |
| Colorado | The original Colorado AI Act (SB 24-205, 2024) was first delayed to 30 June 2026 (August 2025 special session). After xAI sued in April 2026, a federal court paused state enforcement in late April 2026 (the US DOJ intervened against the law). On 14 May 2026 Governor Polis signed SB 26-189, which repealed and re-enacted the law in a narrower, notice-and-transparency form with a compliance date of 1 January 2027; reports say mandatory impact assessments were dropped. The court stay and the Attorney General's rulemaking (hearing reported for 26 October 2026) leave enforcement uncertain (Baker McKenzie, Mondaq, secureprivacy.ai, April to October 2026). **Unconfirmed against the court docket or the legislature's site**: check before relying on it |
| China | Interim Measures for generative AI services (August 2023), algorithm and deep-synthesis rules, and mandatory labelling of AI-generated content (effective 1 September 2025) |
| UK | No AI Act; sector regulators apply principles; the AI Safety Institute was renamed AI Security Institute (February 2025) and tests frontier models |
| South Korea | AI Basic Act, effective January 2026 |
| International | Council of Europe Framework Convention on AI (opened for signature September 2024); OECD AI principles; G7 Hiroshima process; International AI Safety Report (February 2026) |

## Exercise: which rules apply?

Write `applicable(on)` that returns the list of milestone descriptions in force on a given date (`d <= on`). Print the
count and the last item for 1 Jan 2026, 5 Nov 2026 and 1 Jan 2028.

```python exercise id=applicable
from datetime import date
milestones = [
    (date(2025, 2, 2), "prohibitions + AI literacy"),
    (date(2025, 8, 2), "GPAI model obligations, governance, penalties"),
    (date(2026, 8, 2), "transparency (Art. 50), AI Office GPAI enforcement"),
    (date(2027, 8, 2), "legacy GPAI models must comply"),
    (date(2027, 12, 2), "high-risk Annex III"),
    (date(2028, 8, 2), "high-risk Annex I (products)"),
]
def applicable(on):
    return []  # TODO
for on in [date(2026, 1, 1), date(2026, 11, 5), date(2028, 1, 1)]:
    a = applicable(on)
    print(on, len(a), a[-1] if a else None)
```

```python solution id=applicable
from datetime import date
milestones = [
    (date(2025, 2, 2), "prohibitions + AI literacy"),
    (date(2025, 8, 2), "GPAI model obligations, governance, penalties"),
    (date(2026, 8, 2), "transparency (Art. 50), AI Office GPAI enforcement"),
    (date(2027, 8, 2), "legacy GPAI models must comply"),
    (date(2027, 12, 2), "high-risk Annex III"),
    (date(2028, 8, 2), "high-risk Annex I (products)"),
]
def applicable(on):
    return [what for d, what in milestones if d <= on]
for on in [date(2026, 1, 1), date(2026, 11, 5), date(2028, 1, 1)]:
    a = applicable(on)
    print(on, len(a), a[-1] if a else None)
```

```text expect id=applicable
2026-01-01 2 GPAI model obligations, governance, penalties
2026-11-05 3 transparency (Art. 50), AI Office GPAI enforcement
2028-01-01 5 high-risk Annex III
```

## Interview check

**Q: Summarise the EU AI Act.**
> A risk-based regulation in force since August 2024: banned practices from February 2025, general-purpose model duties from August 2025, transparency duties from August 2026, and high-risk obligations from December 2027 (Annex III) and August 2028 (Annex I products) after the 2026 Digital Omnibus delay. Fines up to 7% of global turnover.

**Q: What counts as a GPAI model with systemic risk?**
> A general-purpose model with high-impact capabilities, presumed when training compute exceeds 10^25 FLOPs, or designated by the Commission. It adds evaluation, adversarial testing, incident reporting and cybersecurity duties.

**Q: How does the US approach differ?**
> No comprehensive federal law; federal policy since 2025 is deregulatory and has moved against state laws, while states legislate, notably California's SB 53 on frontier transparency, in force January 2026. Colorado repealed and replaced its broader law with a narrower one (SB 26-189, May 2026, compliance from 1 January 2027), and enforcement remains tied up in a federal court stay.

**Q: As an engineer, what does the Act change day to day?**
> For high-risk uses: documentation, logging, data governance, human oversight and evaluation evidence. For chatbots and generated media: disclosure and labelling. For everyone: knowing which tier your use case falls in, and AI literacy for staff.

**Q: How do you keep up with regulation?**
> Track primary sources (EUR-Lex, the Commission's AI Office, state legislatures), a couple of reliable law-firm trackers, and date every statement, because timelines have already moved once.
