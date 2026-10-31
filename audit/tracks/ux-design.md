# UX design track audit (2026-10-31)

## Final scores

| Area | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 28 | 28 | 0 | 0 | 100% |
| Senior | 18 | 18 | 0 | 0 | 100% |
| Top 20 | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 18 | 18 | 0 | 0 | 100% |

| Round | Core | Senior | Top 20 | Hands-on |
|---|---|---|---|---|
| 1 (after additions) | 22/28, 78.6% (4 partial, 2 missing) | 7/18, 38.9% (6 partial, 5 missing) | 0/20 (20 partial: one-line answers in 15/01) | 10/18, 55.6% (1 partial, 7 missing) |
| 2 | 28/28 | 18/18 | 20/20 | 18/18 |

Verify: `49 lessons, 60 exercises, 60 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Per-item grades

All lessons were read in full. Grades below list the final location; "R1" notes the Round 1 grade where it was not Covered.

| Item | Evidence | R1 |
|---|---|---|
| Core 1-11 | 01/01 to 04/03, body and Interview check | Covered |
| Core 12 Gestalt | 05/01 conflicts, semantics, tokens | Partial |
| Core 13-23 | 05/02 to 09/02 | Covered |
| Core 24 WCAG | 10/01 table with exceptions, law; 10/02-04 | Partial |
| Core 25 CWV | 11/01 thresholds, details list | Partial |
| Core 26 content design | 08/04 | Missing |
| Core 27 i18n | 09/03 (logical properties only, in 06/04, before) | Partial |
| Core 28 inclusive | 10/05 | Missing |
| Senior 1, 3, 6, 7, 8, 10, 12 | 07/01, 07/03, 13/01-03, 14/01, 15/04-05 | Covered |
| Senior 2 tokens | 07/02 DTCG status, accessibility section | Partial |
| Senior 4 perceived performance | 11/02 full rewrite | Partial |
| Senior 5 ethics | 12/01 full rewrite | Partial |
| Senior 9 pitfalls | 13/04 sequential paragraph | Partial |
| Senior 11 critique | 14/02 Lerman corrected | Partial |
| Senior 13 AI | 12/02 | Missing |
| Senior 14 law | 12/01 India, EU, US sections | Partial |
| Senior 15 research ops | 02/02 | Missing |
| Senior 16 token accessibility | 07/02 | Missing |
| Senior 17 sequential | 13/04 | Partial |
| Senior 18 maturity | 14/02 | Missing |
| Top 20 Q1-Q20 | 15/01 full answers plus follow-up, each linked to its deep lesson | Partial |
| Hands-on 1-10 | Exercises in 10/02, 05/02, 05/03, 13/01, 13/03, 06/02, 07/02, 09/02, 11/01, 13/04 | Covered |
| Hands-on 11 | Re-scoped to checked exercises, since html, css and tsx stay static | Partial |
| Hands-on 12-18 | `flesch`, `expand`, `spacing`, `gate`, `ccpa`, `groups`, `wait`/`spinner` | Missing |

## Fact corrections

1. 05/02: claimed doubling distance adds less than doubling width removes. False: doubling D always costs slightly more. Rewritten.
2. 11/02: 20% noticing rule credited to Weber-Fechner alone; now attributed to Seow as a heuristic. 170 KB attributed and dated.
3. 12/01: click-to-cancel status updated: vacated 8 Jul 2025 on procedure, text reverted 12 Feb 2026, ANPRM March 2026, comments closed 13 Apr 2026. ROSCA and the Amazon settlement added.
4. 12/01: "EU's DSA bans deceptive interfaces" narrowed: Art 25 binds platforms, and 25(2) carves out UCPD and GDPR.
5. 14/02: Liz Lerman process misdescribed; corrected.
6. 14/01: "Figma CSS is absolute" corrected.
7. 10/02: 0.03928 note corrected to W3C's May 2021 change. Exemptions widened to logos, incidental text.
8. 10/01: 3.2.6, 3.3.7, 3.3.8 wording aligned to the normative text; 3.3.8 mechanism and exceptions, December 2024 edition, ISO/IEC 40500:2025, ADA Title II date.
9. 10/04: `<dialog>` behaviour stated accurately.
10. 11/01: needs-improvement band, CrUX 28 days, CLS exclusion wording (discrete input only).
11. 07/02: DTCG is a stable Community Group report (2025.10), not a W3C Standard.
12. 05/03: an alphabetical list is not unordered; wording fixed.
13. 01/01 and others: claims of a live preview and "edit this block" removed, as these blocks are static fences.

Confirmed unchanged: nine new WCAG criteria and levels, removal of 4.1.1, LCP/INP/CLS thresholds, p75, INP March 2024, heuristic names.

## Hand-checked exercises

moe, five, hick, fitts, fitts-width, mix, snap, clamp, contrast, cwv, cls, sus, geo, ab, size, srm, power, rice, top3, slot, flesch, wait, spinner, groups, ccpa, spacing, expand, gate. No wrong expect found.

Example cells: all 50 js run cells were executed and compared with prose. Fixed: 06/01 float noise in output.

## Source limits

The Gazette text of India's guidelines could not be fetched (consumeraffairs.nic.in refused the connection, and the official PDF was not found). The 13 names are confirmed by law-firm reproductions only. RBI and IRDAI items are secondary and labelled "reported". EU Digital Fairness Act timing is secondary. No FTC action after April 2026 was found. Ratings for hiring trends rest on job postings and prep sites, not authoritative lists.
